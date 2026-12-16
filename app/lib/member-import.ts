import {db,fail,now} from './server';
import {roles,roleStages} from './policy.mjs';
import {normalizeRole} from './excel-import';
import {isValidAccountId,normalizeAccountId} from './account-id';
import {storesForSupervisor} from './store-directory';

const TRAINER_ELIGIBLE_ROLES = new Set(['trainer', 'leader']);

function defaultRightsFor(role:string,name:string,stores:string[]){
 const stages=roleStages[role];
 if(!stages)return null;
 if(role==='vpc'){
  return {stages,createCourse:true,note:'Auto-granted by role on bulk import',scope:{mode:'all',stores:[],trainees:[]}};
 }
 if(role==='regional_supervisor'){
  const managed=storesForSupervisor(name);
  const byRegion=managed.length?managed:stores.flatMap(s=>storesForSupervisor(s));
  const finalStores=Array.from(new Set(byRegion.length?byRegion:stores));
  return {stages,createCourse:false,note:'Auto-granted Supervisor stores from directory',scope:{mode:'assigned',stores:finalStores,trainees:[]}};
 }
 if(['leader','store_manager'].includes(role)){
  return {stages,createCourse:false,note:'Auto-granted by role on bulk import',scope:{mode:'assigned',stores:Array.from(new Set(stores)),trainees:[]}};
 }
 return {stages,createCourse:false,note:'Auto-granted by role on bulk import'};
}

export async function importMembers(actor:any,list:any){
 if(actor.role!=='admin')fail('ADMIN_REQUIRED',403);
 if(!Array.isArray(list)||!list.length||list.length>50)fail('IMPORT_LIMIT');
 const existing=(await db().prepare('SELECT id,email,role,active FROM members').all()).results as any[];
 const grouped=new Map<string,{
  id:string;
  name:string;
  email:string;
  role:string;
  stores:string[];
  hire:string;
  trainerEmail:string;
  trainer:string|null;
  rawPassword:string;
  hash:string|null;
 }>();

 for(let i=0;i<list.length;i++){
  const r=list[i];
  if(!r||typeof r!=='object'||Array.isArray(r))fail('IMPORT_INVALID_ROW_'+(i+2));
  const email=normalizeAccountId(r.email);
  const name=String(r.name||'').trim();
  const rawRole=String(r.role||'').trim();
  const role=roles.includes(rawRole)?rawRole:normalizeRole(rawRole);
  const store=String(r.store||'').trim();
  const hire=String(r.hire||'').trim();
  const trainerEmail=r.trainer_email?normalizeAccountId(r.trainer_email):'';
  const rawPassword=r.password===undefined||r.password===null?'':String(r.password);

  if(!name||name.length>100||email.length>150||!isValidAccountId(email)||!roles.includes(role)||store.length>100||!/^$|^\d{4}-\d{2}-\d{2}$/.test(hire)||(hire&&!Number.isFinite(Date.parse(hire))))fail('IMPORT_INVALID_ROW_'+(i+2));
  if(existing.some(m=>String(m.email||'').toLowerCase()===email))fail('IMPORT_EMAIL_EXISTS_ROW_'+(i+2));
  if(trainerEmail&&role!=='trainee')fail('IMPORT_TRAINER_ROW_'+(i+2));

  const prev=grouped.get(email);
  if(prev){
   if(prev.role!==role)fail('IMPORT_INVALID_ROW_'+(i+2));
   if(store&&!prev.stores.includes(store))prev.stores.push(store);
   if(!prev.trainerEmail&&trainerEmail)prev.trainerEmail=trainerEmail;
   if(!prev.rawPassword&&rawPassword)prev.rawPassword=rawPassword;
   continue;
  }

  grouped.set(email,{
   id:crypto.randomUUID(),
   name,
   email,
   role,
   stores:store?[store]:[],
   hire,
   trainerEmail,
   trainer:null,
   rawPassword,
   hash:null
  });
 }

 const clean=Array.from(grouped.values());
 if(clean.some(r=>r.rawPassword)){
  const {passwordHash,validPassword}=await import('./password-auth');
  for(let i=0;i<clean.length;i++){
   const r=clean[i];
   if(!r.rawPassword)continue;
   if(!validPassword(r.rawPassword))fail('IMPORT_PASSWORD_ROW_'+(i+2));
   r.hash=await passwordHash(r.rawPassword);
  }
 }

 for(let i=0;i<clean.length;i++){
  const r=clean[i];
  if(r.trainerEmail){
   const trainer=[...existing,...clean].find(m=>
    String(m.email||'').toLowerCase()===r.trainerEmail&&
    TRAINER_ELIGIBLE_ROLES.has(String(m.role||''))&&
    m.active!==0
   );
   if(!trainer)fail('IMPORT_TRAINER_ROW_'+(i+2));
   r.trainer=trainer.id;
  }
 }

 const at=now(),statements:any[]=[];
 for(let i=0;i<clean.length;i+=12){
  const part=clean.slice(i,i+12);
  statements.push(db().prepare('INSERT INTO members(id,email,name,role,store,trainer,hire,active) VALUES '+part.map(()=>'(?,?,?,?,?,?,?,1)').join(',')).bind(...part.flatMap(r=>[r.id,r.email,r.name,r.role,r.stores.join(', ').slice(0,100),r.trainer,r.hire])));
 }
 const withCreds=clean.filter(r=>r.hash);
 for(let i=0;i<withCreds.length;i+=20){
  const part=withCreds.slice(i,i+20);
  statements.push(db().prepare('INSERT INTO academy_credentials(member_id,password_hash,version,updated) VALUES '+part.map(()=>'(?,?,1,?)').join(',')).bind(...part.flatMap(r=>[r.id,r.hash,at])));
 }
 const withRights=clean.filter(r=>r.hash).map(r=>({r,rights:defaultRightsFor(r.role,r.name,r.stores)})).filter(x=>x.rights);
 for(let i=0;i<withRights.length;i+=14){
  const part=withRights.slice(i,i+14);
  statements.push(db().prepare("INSERT INTO documents(id,kind,owner,data,revision,updated) VALUES "+part.map(()=>"(?,'rights',?,?,1,?)").join(',')).bind(...part.flatMap(x=>['rights:'+x.r.id,x.r.id,JSON.stringify(x.rights),at])));
 }
 for(let i=0;i<clean.length;i+=16){
  const part=clean.slice(i,i+16);
  statements.push(db().prepare('INSERT INTO events(id,actor,subject,action,data,at) VALUES '+part.map(()=>'(?,?,?,?,?,?)').join(',')).bind(...part.flatMap(r=>[crypto.randomUUID(),actor.id,r.id,'memberImport',JSON.stringify({email:r.email,role:r.role,store:r.stores.join(', '),trainer:r.trainer,hasPassword:!!r.hash}),at])));
 }
 await db().batch(statements);
 return {created:clean.length,withPassword:withCreds.length,members:clean.map(({id,name,email,role,hash})=>({id,name,email,role,hasPassword:!!hash}))};
}
