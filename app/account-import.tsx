'use client';
import React,{useEffect,useMemo,useState} from 'react';
import {parseMembersCSV,importHeaders} from './lib/csv';
import {parseMembersExcel,downloadExcelTemplate} from './lib/excel-import';
import {downloadCSV} from './team-view';
import {roleNames,roles} from './lib/policy.mjs';
import {ALL_STORES,SUPERVISOR_DIRECTORY} from './lib/store-directory';

const roleLabels=(role:string,lang:number)=>{
 const custom:Record<string,string[]>={
  trainee:['Kĩ thuật viên mới','新入职技术员','New Technician'],
  leader:['Leader','Leader','Leader'],
  regional_supervisor:['Supervisor','Supervisor','Supervisor'],
  vpc:['VPC','VPC','VPC'],
  admin:['ADMIN','ADMIN','ADMIN'],
 };
 return custom[role]?.[lang]||roleNames[role]?.[lang]||role;
};

const rolePermissionSummary=(role:string,lang:number)=>{
 const t=(v:string,c:string,e:string)=>[v,c,e][lang];
 return ({
  trainee:t('Học tập, nhật ký, làm bài kiểm tra','学习、日志、测试','Learning, journal, quizzes'),
  leader:t('Theo dõi nhóm + chấm 8 mốc đánh giá','跟踪小组 + 评分8节点','Team tracking + 8 stages'),
  regional_supervisor:t('Giám sát khu vực + chấm Tháng 1, KPI 30/45','区域监督 + 第1月/KPI 30/45','Regional oversight + M1/KPI 30/45'),
  vpc:t('Toàn hệ thống + tạo khóa học + chấm 8 mốc','全系统 + 创建课程 + 评分8节点','System-wide + courses + 8 stages'),
  admin:t('Toàn quyền quản trị hệ thống','唯一系统管理权限','Exclusive system admin'),
 } as Record<string,string>)[role]||'';
};

export function AccountImport({lang,mutate,busy,members:propMembers}:any){
 const t=(v:string,c:string,e:string)=>[v,c,e][lang];
 const [entries,setEntries]=useState<any[]>([]),[error,setError]=useState(''),[confirmed,setConfirmed]=useState(false),[created,setCreated]=useState<any[]>([]),[skipped,setSkipped]=useState(0),[source,setSource]=useState(''),[links,setLinks]=useState<any[]>([]),[current,setCurrent]=useState(''),[working,setWorking]=useState(false),[expires,setExpires]=useState(0),[progress,setProgress]=useState(''),[fetchedMembers,setFetchedMembers]=useState<any[]>([]),[bulkTrainer,setBulkTrainer]=useState(''),[bulkStore,setBulkStore]=useState('');

 useEffect(()=>{
  if(Array.isArray(propMembers)&&propMembers.length>0)return;
  let active=true;
  fetch('/api/training',{credentials:'same-origin'})
   .then(r=>r.ok?r.json():null)
   .then((d:any)=>{
    if(!active)return;
    const list=d?.members||d?.data?.members;
    if(Array.isArray(list))setFetchedMembers(list);
   })
   .catch(()=>{});
  return ()=>{active=false};
 },[propMembers]);

 const allMembers=Array.isArray(propMembers)&&propMembers.length>0?propMembers:fetchedMembers;

 const storeOptions=useMemo(()=>{
  const set=new Set<string>(ALL_STORES);
  for(const m of allMembers){
   const raw=String(m?.store||'').trim();
   if(!raw)continue;
   for(const part of raw.split(',')){
    const s=part.trim();
    if(s&&s!=='HQ'&&s!=='Admin')set.add(s);
   }
  }
  return Array.from(set);
 },[allMembers]);

 const regionOptions=useMemo(()=>SUPERVISOR_DIRECTORY.map(g=>g.region),[]);

 const trainerOptions=useMemo(()=>{
  const eligible=allMembers.filter((m:any)=>m&&m.active!==0&&(m.role==='trainer'||m.role==='leader'));
  const seen=new Set<string>();
  const out:any[]=[];
  for(const m of eligible){
   const key=String(m.email||'').trim().toLowerCase();
   if(!key||seen.has(key))continue;
   seen.add(key);
   out.push({...m,emailKey:key});
  }
  return out.sort((a,b)=>{
   if(a.role!==b.role)return a.role==='leader'?-1:1;
   return String(a.name||'').localeCompare(String(b.name||''),'vi');
  });
 },[allMembers]);

 const hasTrainees=entries.some(r=>r.role==='trainee');

 function setRowTrainer(idx:number,trainerEmail:string){
  setEntries(prev=>prev.map((row,i)=>i===idx?{...row,trainer_email:trainerEmail}:row));
 }

 function setRowStore(idx:number,store:string){
  setEntries(prev=>prev.map((row,i)=>i===idx?{...row,store}:row));
 }

 function applyBulkTrainer(trainerEmail:string){
  setBulkTrainer(trainerEmail);
  setEntries(prev=>prev.map(row=>row.role==='trainee'?{...row,trainer_email:trainerEmail}:row));
 }

 function applyBulkStore(store:string){
  setBulkStore(store);
  if(!store)return;
  setEntries(prev=>prev.map(row=>({...row,store})));
 }

 function autoMatchTrainersByStore(){
  setEntries(prev=>prev.map(row=>{
   if(row.role!=='trainee'||!row.store)return row;
   const targetStore=String(row.store).trim().toLowerCase();
   const matched=trainerOptions.find(m=>
    String(m.store||'').toLowerCase().split(',').some((s:string)=>s.trim()===targetStore)
   );
   return matched?{...row,trainer_email:matched.emailKey}:row;
  }));
 }

 function parseCsv(text:string){setError('');setCreated([]);setSkipped(0);setLinks([]);setEntries([]);setConfirmed(false);setBulkTrainer('');setBulkStore('');try{setEntries(parseMembersCSV(text))}catch(e:any){setError(e.message)}}

 async function read(f?:File){
  if(!f)return;
  setError('');setCreated([]);setSkipped(0);setLinks([]);setEntries([]);setConfirmed(false);setBulkTrainer('');setBulkStore('');
  const lower=f.name.toLowerCase();
  if(lower.endsWith('.xlsx')){
   if(f.size>2_000_000){setError('EXCEL_TOO_LARGE');return}
   try{setEntries(await parseMembersExcel(await f.arrayBuffer()))}catch(e:any){setError(e.message)}
   return;
  }
  if(f.size>100_000){setError('CSV_TOO_LARGE');return}
  const text=await f.text();setSource(text);parseCsv(text);
 }

 function testBatch(){const batch=crypto.randomUUID().slice(0,8),trainer=`test.trainer.${batch}@academy.example.test`;const rows=roles.map((role:string)=>({name:`TEST ${role} ${batch}`,email:`test.${role}.${batch}@academy.example.test`,role,store:'TEST-'+batch,trainer_email:role==='trainee'?trainer:'',hire:new Date(Date.now()+7*3600000).toISOString().slice(0,10)}));setEntries(rows);setCreated([]);setSkipped(0);setLinks([]);setError('');setConfirmed(false);setSource('');setBulkTrainer('');setBulkStore('')}

 async function create(){
  setError('');setSkipped(0);
  const hasPasswords=entries.some(r=>r.password);
  if(!hasPasswords){
   const r=await mutate('memberImport',{data:{members:entries}});
   if(r?.error){setError(r.error);return}
   if(!r||!Array.isArray(r.members)){setError('IMPORT_FAILED');return}
   setCreated(r.members);setEntries([]);setConfirmed(false);return;
  }
  const groups:any[][]=[];
  const idxMap=new Map<string,number>();
  for(const row of entries){
   const key=String(row.email||'').trim().toLowerCase();
   if(idxMap.has(key)){groups[idxMap.get(key)!].push(row)}
   else{idxMap.set(key,groups.length);groups.push([row])}
  }
  setWorking(true);
  const done:any[]=[];
  let skipCount=0;
  try{
   for(let i=0;i<groups.length;i++){
    const batch=groups[i];
    setProgress(t(`Đang tạo ${i+1}/${groups.length}: ${batch[0].name}…`,`正在创建 ${i+1}/${groups.length}: ${batch[0].name}…`,`Creating ${i+1}/${groups.length}: ${batch[0].name}…`));
    let ok=false,lastErr='IMPORT_FAILED';
    for(let attempt=0;attempt<5;attempt++){
     if(attempt>0){
      setProgress(t(`Đang thử lại (${attempt}/4) ${i+1}/${groups.length}: ${batch[0].name}…`,`正在重试 (${attempt}/4) ${i+1}/${groups.length}: ${batch[0].name}…`,`Retrying (${attempt}/4) ${i+1}/${groups.length}: ${batch[0].name}…`));
      await new Promise(r=>setTimeout(r,1500*attempt));
     }
     try{
      const resp=await fetch('/api/training',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({action:'memberImport',data:{members:batch}})});
      let d:any=null;try{d=await resp.json()}catch{}
      if(resp.ok&&!d?.error){if(Array.isArray(d?.members))done.push(...d.members);ok=true;break}
      const code=String(d?.error||'HTTP_'+resp.status);
      if(code.startsWith('IMPORT_EMAIL_EXISTS')){skipCount++;ok=true;break}
      lastErr=`${code} (${batch[0].email})`;
      if(![429,500,502,503,504].includes(resp.status))break;
     }catch(netErr:any){
      lastErr=`NETWORK_ERROR (${batch[0].email})`;
     }
    }
    if(!ok)throw Error(lastErr);
    if(i<groups.length-1)await new Promise(r=>setTimeout(r,600));
   }
   setCreated(done);setSkipped(skipCount);setEntries([]);setConfirmed(false);
  }catch(e:any){
   if(done.length)setCreated(done);
   if(skipCount)setSkipped(skipCount);
   setError(e.message||'IMPORT_FAILED');
  }finally{
   setWorking(false);setProgress('');
  }
 }

 async function makeLinks(e:React.FormEvent){e.preventDefault();setWorking(true);setError('');setLinks([]);try{const r=await fetch('/api/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'resetLinks',memberIds:created.map(m=>m.id),currentPassword:current})});const d:any=await r.json();if(!r.ok)throw Error(d.error);setLinks(d.links);setExpires(d.expires);setCurrent('')}catch(e:any){setError(e.message)}finally{setWorking(false)}}

 function errorText(code:string){
  const base=code.split(' ')[0];
  const row=base.split('_').at(-1);
  if(base.startsWith('IMPORT_EMAIL_EXISTS_ROW_'))return t(`Tài khoản trùng hoặc đã tồn tại trên hệ thống (${code}).`,`账号已存在 (${code})。`,`Account already exists (${code}).`);
  if(base.startsWith('IMPORT_PASSWORD_ROW_'))return t(`Mật khẩu ở dòng ${row} cần tối thiểu 8 ký tự (tối đa 128 ký tự).`,`第${row}行密码至少8个字符。`,`Password on row ${row} must be 8–128 characters.`);
  if(base.startsWith('IMPORT_ROLE_ROW_'))return t(`Chức vụ ở dòng ${row} chưa hợp lệ. Dùng: Kĩ thuật viên mới, Leader, Supervisor, VPC, ADMIN.`,`第${row}行岗位无效。`,`Invalid role on row ${row}.`);
  if(base.startsWith('IMPORT_TRAINER_ROW_'))return t(`Trainer ở dòng ${row} phải là tài khoản Trainer hoặc Leader đang hoạt động.`,`第${row}行导师必须为启用的 Trainer 或 Leader。`,`The trainer on row ${row} must be an active Trainer or Leader.`);
  if(base.startsWith('IMPORT_INVALID_ROW_'))return t(`Thông tin dòng ${row} chưa hợp lệ. Kiểm tra Tên, Tài khoản (Email / SĐT / Mã NV), Mật khẩu và Chức vụ.`,`第${row}行资料无效，请检查姓名、账号、密码和岗位。`,`Invalid row ${row}. Check name, account, password, and role.`);
  return ({
   CURRENT_PASSWORD_REQUIRED:t('Mật khẩu Admin hiện tại chưa đúng.','当前Admin密码不正确。','Current Admin password is incorrect.'),
   EXCEL_HEADERS:t('File Excel cần đủ 4 cột: Tên, Tài khoản, Mật khẩu, Chức vụ.','Excel需要4个必填列：姓名、账号、密码、岗位。','Excel file must include: Name, Account, Password, Role.'),
   EXCEL_EMPTY:t('File Excel chưa có dòng tài khoản nào.','Excel文件中尚无账号数据。','No account rows found in Excel file.'),
   EXCEL_INVALID:t('Không đọc được file Excel. Vui lòng lưu định dạng .xlsx chuẩn.','无法读取Excel，请保存为标准.xlsx格式。','Could not read Excel file. Save as standard .xlsx.'),
   EXCEL_TOO_LARGE:t('File Excel vượt quá 2 MB.','Excel文件超过2 MB。','Excel file exceeds 2 MB.'),
   CSV_HEADERS:t('Giữ nguyên 6 tiêu đề cột trong mẫu CSV.','请保留模板中的6个列标题。','Keep the six column headers from the CSV template.'),
   CSV_EMPTY:t('Chưa có dòng tài khoản nào trong file.','文件中尚无账号。','No account rows found.'),
   CSV_TOO_LARGE:t('File vượt quá 100 KB.','文件超过100 KB。','File exceeds 100 KB.'),
   IMPORT_LIMIT:t('Nhập từ 1 đến 50 tài khoản mỗi lần.','每次导入1至50个账号。','Import 1–50 accounts at a time.'),
   TOO_MANY_ATTEMPTS:t('Thử quá nhiều lần. Đợi 15 phút rồi thử lại.','尝试过多，请15分钟后重试。','Too many attempts. Try again in 15 minutes.'),
   INVALID_MEMBERS:t('Danh sách có tài khoản đã khóa hoặc không còn tồn tại.','列表包含已停用或不存在的账号。','An account is disabled or no longer exists.'),
  } as Record<string,string>)[base]||t('Chưa xử lý được. Kiểm tra dữ liệu và thử lại.','暂时无法处理，请检查资料后重试。','Could not complete the action. Check your data and try again.');
 }

 const createdWithoutPassword=created.filter(m=>!m.hasPassword);

 return <section className="card account-import">
  <h3>{t('Tạo tài khoản hàng loạt bằng Excel','通过Excel批量创建账号','Bulk create accounts via Excel')}</h3>
  <p className="muted">{t('Chỉ ADMIN có quyền tạo tài khoản hàng loạt. Tải file Excel (.xlsx) gồm 4 cột bắt buộc: Tên, Tài khoản (Email / SĐT / Mã NV), Mật khẩu (≥ 8 ký tự), Chức vụ (cột Cửa hàng & Trainer không bắt buộc; Trainer có thể là Trainer hoặc Leader).','仅ADMIN可批量创建账号。上传含4列（姓名、账号、密码≥8位、岗位）的Excel(.xlsx)，可选门店与Trainer（可选择Trainer或Leader）。','ADMIN only. Upload an Excel (.xlsx) file with Name, Account (Email / Phone / ID), Password (≥ 8 chars), and Role (optional Store & Trainer; Trainers can be Trainers or Leaders).')}</p>
  <div className="actions">
   <button className="secondary small" disabled={busy||working} onClick={()=>downloadExcelTemplate()}>{t('Tải mẫu Excel (.xlsx)','下载Excel模板(.xlsx)','Download Excel template (.xlsx)')} ↓</button>
   <button className="secondary small" disabled={busy||working} onClick={()=>downloadCSV('OPPO_account_template.csv',[importHeaders,['Nguyễn Văn A','trainee@company.example','trainee','SC HCM','','2026-11-03']])}>{t('Tải mẫu CSV','下载CSV模板','Download CSV')} ↓</button>
   <button className="secondary small" disabled={busy||working} onClick={testBatch}>{t('Chuẩn bị 7 tài khoản thử','准备7个测试账号','Prepare 7 test accounts')}</button>
  </div>
  <label className="field"><span>{t('Chọn file Excel (.xlsx) hoặc CSV đã điền','选择已填写的Excel(.xlsx)或CSV文件','Select completed Excel (.xlsx) or CSV')}</span><input disabled={busy||working} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={e=>read(e.target.files?.[0])}/></label>
  <details style={{marginTop:12}}><summary>{t('Danh sách 5 chức vụ & quyền tự động cấp','5类岗位及自动授权说明','5 Roles & auto-granted permissions')}</summary>
   <div className="role-code-list">
    {(['trainee','leader','regional_supervisor','vpc','admin']).map(code=><span key={code}><strong>{roleLabels(code,lang)}</strong> — {rolePermissionSummary(code,lang)}</span>)}
   </div>
  </details>
  <details style={{marginTop:12}}><summary>{t(`Danh sách ${storeOptions.length} Trung tâm / Cửa hàng đang có`,`现有 ${storeOptions.length} 家中心/门店列表`,`${storeOptions.length} Existing Centers / Stores`)}</summary>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:10,marginTop:8,fontSize:13}}>
    {SUPERVISOR_DIRECTORY.map(g=><div key={g.region} style={{padding:'8px 10px',border:'1px solid #e5e7eb',borderRadius:8}}>
     <strong>{g.region}</strong> <span className="meta">({g.supervisor})</span>
     <ul style={{margin:'4px 0 0 16px',padding:0}}>
      {g.stores.map(s=><li key={s}>{s}</li>)}
     </ul>
    </div>)}
   </div>
  </details>
  <details style={{marginTop:12}}><summary>{t('Hoặc dán nội dung CSV','或粘贴CSV内容','Or paste CSV text')}</summary><label className="field"><span>{t('Nội dung gồm dòng tiêu đề','内容包含标题行','Include the header row')}</span><textarea className="fieldinput" rows={5} maxLength={100000} value={source} onChange={e=>setSource(e.target.value)} placeholder={importHeaders.join(',')}/></label><button className="secondary small" disabled={busy||working} onClick={()=>parseCsv(source)}>{t('Đọc danh sách','读取列表','Read list')}</button></details>
  {progress&&<p className="meta" role="status" style={{fontWeight:600,color:'#176743'}}>{progress}</p>}
  {error&&<p className="error" role="alert">{errorText(error)} <span className="meta">({error})</span></p>}
  {entries.length>0&&<>
   <h3>{t(`Kiểm tra ${entries.length} dòng sẽ nhập`,`核对${entries.length}行待导入数据`,`Review ${entries.length} rows`)}</h3>
   <div className="actions" style={{marginBottom:12,alignItems:'center',flexWrap:'wrap',gap:8}}>
    <label style={{display:'flex',alignItems:'center',gap:8,fontSize:13,fontWeight:600}}>
     <span>{t('Áp dụng Trung tâm / Cửa hàng:','统一选择中心/门店：','Apply Center / Store:')}</span>
     <select className="fieldinput" style={{width:'auto',minWidth:260}} disabled={busy||working} value={bulkStore} onChange={e=>applyBulkStore(e.target.value)}>
      <option value="">{t('— Giữ theo từng dòng —','— 保留各行原值 —','— Keep per row —')}</option>
      <optgroup label={t('Trung tâm / Cửa hàng (46)','中心 / 门店 (46)','Centers / Stores (46)')}>
       {storeOptions.map(s=><option key={s} value={s}>{s}</option>)}
      </optgroup>
      <optgroup label={t('Khu vực (Supervisor)','区域 (Supervisor)','Regions (Supervisor)')}>
       {regionOptions.map(rg=><option key={rg} value={rg}>{rg}</option>)}
      </optgroup>
     </select>
    </label>
    {hasTrainees&&<>
     <label style={{display:'flex',alignItems:'center',gap:8,fontSize:13,fontWeight:600}}>
      <span>{t('Chọn Trainer (Trainer / Leader):','选择 Trainer（导师 / Leader）：','Assign Trainer (Trainer / Leader):')}</span>
      <select className="fieldinput" style={{width:'auto',minWidth:260}} disabled={busy||working} value={bulkTrainer} onChange={e=>applyBulkTrainer(e.target.value)}>
       <option value="">{t('— Giữ theo file / Chưa chọn —','— 按文件/未指定 —','— Keep from file / None —')}</option>
       {trainerOptions.map((m:any)=><option key={m.emailKey} value={m.emailKey}>{m.name} ({m.emailKey}) · {roleLabels(m.role,lang)}{m.store?` · ${m.store}`:''}</option>)}
      </select>
     </label>
     {trainerOptions.length>0&&<button type="button" className="secondary small" disabled={busy||working} onClick={autoMatchTrainersByStore}>{t('Tự gán Leader theo cửa hàng','按门店自动匹配 Leader','Auto-match Leader by store')}</button>}
    </>}
   </div>
   <div className="tablewrap"><table><thead><tr>{[t('Tên','姓名','Name'),t('Tài khoản','账号','Account'),t('Mật khẩu','密码','Password'),t('Chức vụ','岗位','Role'),t('Trung tâm / Cửa hàng','中心 / 门店','Center / Store'),t('Trainer (Trainer / Leader)','Trainer（导师 / Leader）','Trainer (Trainer / Leader)')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{entries.map((r,i)=><tr key={i}><td>{r.name}</td><td>{r.email}</td><td>{r.password?'••••••••':t('(Cấp link sau)','（稍后发链接）','(Setup link)')}</td><td>{roleLabels(r.role,lang)}</td><td><select className="fieldinput" style={{minWidth:230,padding:'4px 8px',fontSize:13}} disabled={busy||working} value={r.store||''} onChange={e=>setRowStore(i,e.target.value)}>
    <option value="">{t('— Chưa chọn —','— 未选择 —','— None —')}</option>
    {r.store&&!storeOptions.includes(r.store)&&!regionOptions.includes(r.store)&&<option value={r.store}>{r.store}</option>}
    <optgroup label={t('Trung tâm / Cửa hàng','中心 / 门店','Centers / Stores')}>
     {storeOptions.map(s=><option key={s} value={s}>{s}</option>)}
    </optgroup>
    <optgroup label={t('Khu vực (Supervisor)','区域 (Supervisor)','Regions (Supervisor)')}>
     {regionOptions.map(rg=><option key={rg} value={rg}>{rg}</option>)}
    </optgroup>
   </select></td><td>{r.role==='trainee'?<select className="fieldinput" style={{minWidth:210,padding:'4px 8px',fontSize:13}} disabled={busy||working} value={r.trainer_email||''} onChange={e=>setRowTrainer(i,e.target.value)}>
    <option value="">{t('— Không chọn —','— 不指定 —','— None —')}</option>
    {r.trainer_email&&!trainerOptions.some((m:any)=>m.emailKey===String(r.trainer_email).toLowerCase())&&<option value={r.trainer_email}>{r.trainer_email}</option>}
    {trainerOptions.map((m:any)=><option key={m.emailKey} value={m.emailKey}>{m.name} ({m.emailKey}) · {roleLabels(m.role,lang)}</option>)}
   </select>:'—'}</td></tr>)}</tbody></table></div>
   <label className="confirm-row"><input disabled={busy||working} type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t('Đã kiểm tra tên, tài khoản, mật khẩu và chức vụ của từng người (đặc biệt các tài khoản có quyền ADMIN).','已核对每个账号的姓名、邮箱、密码和岗位（尤其是ADMIN权限）。','I reviewed every name, account, password, and role (including any ADMIN accounts).')}</label>
   <button disabled={busy||working||!confirmed} onClick={create}>{working?(progress||t('Đang tạo…','正在创建…','Creating…')):busy?t('Đang tạo…','正在创建…','Creating…'):t(`Tạo tài khoản (${entries.length} dòng)`,`创建账号（${entries.length}行）`,`Create accounts (${entries.length} rows)`)}</button>
  </>}
  {(created.length>0||skipped>0)&&<div className="account-guide" style={{marginTop:20}}>
   <h3>{t(`Hoàn tất: tạo mới ${created.length} tài khoản${skipped?` (bỏ qua ${skipped} tài khoản đã có)`:''}`,`完成：新建 ${created.length} 个账号${skipped?`（跳过 ${skipped} 个已有账号）`:''}`,`Done: created ${created.length} accounts${skipped?` (skipped ${skipped} existing)`:''}`)}</h3>
   {createdWithoutPassword.length===0
    ?<><p className="success" role="status">{t('Tất cả tài khoản đã được lưu mật khẩu (băm scrypt) và cấp quyền mặc định theo chức vụ — người dùng có thể đăng nhập ngay tại /login.','所有账号均已保存加密密码并按岗位完成自动授权，现在即可在 /login 登录。','All accounts have hashed passwords and default role permissions — users can sign in immediately at /login.')}</p><button className="secondary small" onClick={()=>window.location.reload()}>{t('Tải lại danh sách tài khoản','刷新账号列表','Refresh account list')}</button></>
    :<>
     <p>{t('Các tài khoản nhập từ CSV chưa có mật khẩu — bạn có thể cấp liên kết đặt mật khẩu bên dưới.','通过CSV导入的账号尚未设置密码，可在下方生成密码设置链接。','Accounts imported without a password can receive setup links below.')}</p>
     <form onSubmit={makeLinks}><label className="field"><span>{t('Mật khẩu hiện tại của Admin','Admin当前密码','Current Admin password')}</span><input className="fieldinput" type="password" required autoComplete="current-password" maxLength={128} value={current} onChange={e=>setCurrent(e.target.value)}/></label><button disabled={busy||working}>{working?t('Đang tạo liên kết…','正在生成链接…','Generating links…'):t('Cấp liên kết đặt mật khẩu cho danh sách','为列表生成密码链接','Generate setup links for this list')}</button></form>
     {links.length>0&&<><p className="success" role="status">{t(`Đã cấp ${links.length} liên kết dùng một lần.`,`已生成${links.length}个一次性链接。`,`Generated ${links.length} one-use links.`)} {t('Hết hạn:','到期：','Expires:')} {new Date(expires*1000).toLocaleString(['vi-VN','zh-CN','en-GB'][lang],{timeZone:'Asia/Ho_Chi_Minh'})}</p><button className="secondary" onClick={()=>downloadCSV('OPPO_password_setup_links.csv',[['name','email','role','password_setup_url','expires_at'],...links.map(m=>[m.name,m.email,m.role,m.url,new Date(expires*1000).toISOString()])])}>{t('Tải danh sách liên kết CSV','下载链接CSV','Download setup links CSV')} ↓</button></>}
    </>
   }
  </div>}
 </section>;
}
