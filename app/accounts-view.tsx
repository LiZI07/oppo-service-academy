'use client';
import React,{useMemo,useRef,useState} from 'react';
import {roles,roleNames} from './lib/policy.mjs';
import {PasswordSettings} from './password-settings';
import {AccountProfile} from './session-panel';
import {AdminRights} from './workflows';
import {AccountImport} from './account-import';
import {ALL_STORES,SUPERVISOR_DIRECTORY} from './lib/store-directory';

export function AccountsCenter({data,lang,mutate,busy,readOnly}:any){
 const t=(v:string,c:string,e:string)=>[v,c,e][lang],admin=data.me.role==='admin';
 const [tab,setTab]=useState(admin?'people':'self');
 const tabs=admin?[
  ['people',t('Danh sách tài khoản','账号列表','Accounts'),t('Tạo, chỉnh sửa và quản lý đăng nhập','创建、编辑及管理登录','Create, edit and manage sign-in')],
  ['import',t('Tạo nhiều tài khoản','批量创建账号','Create multiple accounts'),t('Nhập Excel (.xlsx), CSV hoặc chuẩn bị nhóm tài khoản thử','导入Excel(.xlsx)、CSV或准备测试账号','Import Excel (.xlsx), CSV or prepare test accounts')],
  ['permissions',t('Phân quyền','权限分配','Permissions'),t('Ai quản lý ai, ai được chấm bài','管理范围与评价权限','Who manages and assesses whom')],
  ['self',t('Tài khoản của tôi','我的账号','My account'),t('Thông tin cá nhân và đổi mật khẩu','个人信息与修改密码','Your profile and password')]
 ]:[['self',t('Tài khoản của tôi','我的账号','My account'),t('Thông tin cá nhân và đổi mật khẩu','个人信息与修改密码','Your profile and password')]];
 return <><div className="eyebrow">PEOPLE & ACCESS</div><h1>{admin?t('Quản lý tài khoản','账号管理','Account management'):t('Tài khoản của tôi','我的账号','My account')}</h1><p className="muted">{admin?t('Tìm đúng người, cấp đúng quyền. Mọi thiết lập tài khoản ở cùng một nơi.','找到对应人员，配置适当权限，集中管理账号设置。','Find the right person and assign the right access. All account settings in one place.'):t('Kiểm tra thông tin, quyền được cấp và thay đổi mật khẩu của bạn.','查看个人信息、已分配权限并修改密码。','Review your profile, assigned access and password.')}</p>
 <div className="account-sections" aria-label={t('Các mục quản lý tài khoản','账号管理栏目','Account sections')}>{tabs.map(([id,title,description])=><button key={id} className={tab===id?'selected':''} aria-pressed={tab===id} onClick={()=>setTab(id)}><strong>{title}</strong><span>{description}</span></button>)}</div>
 {tab==='people'&&admin&&<><People readOnly={readOnly} data={data} lang={lang} mutate={mutate} busy={busy} onPermissions={()=>setTab('permissions')}/></>}
 {tab==='import'&&admin&&<AccountImport lang={lang} mutate={mutate} busy={busy} members={data.members}/>}
 {tab==='permissions'&&admin&&<><div className="account-guide"><b>{t('Phân quyền theo 2 bước','两步配置权限','Assign access in two steps')}</b><p>{t('1. Chọn tài khoản và phạm vi trainee/store được quản lý. 2. Cấp quyền khóa học hoặc phân công kỳ thi cần chấm. Chỉ người được phân công mới được chấm kỳ thi.','1. 选择账号及可管理的学员/门店。2. 配置课程权限或指定考核；只有被指定的考核人才能评分。','1. Choose the account and its trainee/store scope. 2. Assign course rights or specific exams. Only the assigned assessor can grade an exam.')}</p></div><AdminRights data={data} lang={lang} mutate={mutate} busy={busy}/></>}
 {tab==='self'&&<AccountProfile data={data} lang={lang} readOnly={readOnly} onManage={()=>setTab('people')}/>}</>
}

function People({data,lang,mutate,busy,readOnly,onPermissions}:any){
 const t=(v:string,c:string,e:string)=>[v,c,e][lang];
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[status,setStatus]=useState('all'),[editing,setEditing]=useState<any>(null),[show,setShow]=useState(false),[mode,setMode]=useState('details');
 const formRef=useRef<HTMLDivElement>(null);
 const [form,setForm]=useState<any>({name:'',email:'',role:'trainee',store:'',hire:'',trainer:'',active:true});
 const label=(r:string)=>roleNames[r]?.[lang]||r;
 const descriptions:any={
  trainee:t('Học khóa được giao, làm bài thi và theo dõi tiến độ của bản thân.','学习指定课程、参加考试、跟进个人进度。','Learn assigned courses, take exams and track personal progress.'),
  trainer:t('Hướng dẫn và theo dõi trainee được giao; duyệt bài theo quyền.','指导与跟进分配的学员，按授权审核作业。','Coach assigned trainees and review work within granted access.'),
  store_manager:t('Theo dõi trainee trong cửa hàng được giao; đánh giá khi được phân công.','跟进所负责门店的学员，按分工评价。','Follow trainees in assigned stores and assess when assigned.'),
  regional_supervisor:t('Theo dõi các cửa hàng trong khu vực được giao; đánh giá khi được phân công.','跟进授权区域内门店，按分工评价。','Follow assigned regional stores and assess when assigned.'),
  leader:t('Theo dõi đội ngũ và kết quả trong phạm vi được cấp.','跟进授权范围内的团队与考核结果。','Follow the team and results within assigned scope.'),
  vpc:t('Quản lý nội dung và đánh giá các khóa được cấp quyền riêng.','管理获授权课程的内容与评价。','Manage content and assessments for specifically authorized courses.'),
  admin:t('Quản lý toàn bộ tài khoản, nội dung và phân quyền. Kỳ thi vẫn cần phân công người chấm.','管理全部账号、内容及权限；考核仍须指定考核人。','Manage all accounts, content and permissions. Exams still require an assigned assessor.')
 };

 const storeOptions=useMemo(()=>{
  const set=new Set<string>(ALL_STORES);
  for(const m of data.members||[]){
   const raw=String(m?.store||'').trim();
   if(!raw)continue;
   for(const part of raw.split(',')){
    const s=part.trim();
    if(s&&s!=='HQ'&&s!=='Admin'&&!SUPERVISOR_DIRECTORY.some(g=>g.region===s))set.add(s);
   }
  }
  return Array.from(set);
 },[data.members]);

 const regionOptions=useMemo(()=>SUPERVISOR_DIRECTORY.map(g=>g.region),[]);

 const trainerOptions=useMemo(()=>{
  const eligible=(data.members||[]).filter((m:any)=>m&&m.active&&(m.role==='trainer'||m.role==='leader'));
  const targetStore=String(form.store||'').trim().toLowerCase();
  return [...eligible].sort((a:any,b:any)=>{
   const aMatch=targetStore&&String(a.store||'').toLowerCase().includes(targetStore)?1:0;
   const bMatch=targetStore&&String(b.store||'').toLowerCase().includes(targetStore)?1:0;
   if(aMatch!==bMatch)return bMatch-aMatch;
   if(a.role!==b.role)return a.role==='leader'?-1:1;
   return String(a.name||'').localeCompare(String(b.name||''),'vi');
  });
 },[data.members,form.store]);

 const update=(key:string,value:any)=>setForm({...form,[key]:value});
 function edit(m?:any,nextMode='details'){setEditing(m||null);setForm(m?{...m,active:!!m.active}:{name:'',email:'',role:'trainee',store:'',hire:'',trainer:'',active:true});setMode(nextMode);setShow(true);setTimeout(()=>formRef.current?.scrollIntoView({behavior:'smooth',block:'start'}),0)}
 async function submit(e:React.FormEvent){e.preventDefault();const result=await mutate('member',{data:{...form,id:editing?.id,trainer:form.role==='trainee'?form.trainer||null:null}});if(result)setShow(false)}
 const list=data.members.filter((m:any)=>(filter==='all'||m.role===filter)&&(status==='all'||(status==='active'?!!m.active:!m.active))&&[m.name,m.email,m.store].join(' ').toLowerCase().includes(query.toLowerCase()));
 const customStore=form.store&&!storeOptions.includes(form.store)&&!regionOptions.includes(form.store)&&!['HQ','Admin'].includes(form.store);

 return <><div className="account-summary">{[[data.members.length,t('Tổng tài khoản','账号总数','Total accounts')],[data.members.filter((m:any)=>m.active).length,t('Đang hoạt động','已启用','Active')],[data.members.filter((m:any)=>!m.active).length,t('Đã khóa','已停用','Disabled')],[data.members.filter((m:any)=>m.role==='trainee'&&m.active).length,t('Trainee đang học','在训学员','Active trainees')]].map(([count,title])=><div key={title}><strong>{count}</strong><span>{title}</span></div>)}</div>
 <div className="card account-list"><div className="sectiontitle"><div><h2>{t('Danh sách tài khoản','账号列表','Accounts')}</h2><p className="meta">{t('Chọn “Thông tin” để sửa hồ sơ hoặc “Mật khẩu” để tạo liên kết đặt mật khẩu.','选择“资料”编辑档案，或选择“密码”生成密码设置链接。','Choose Profile to edit details, or Password to create a password setup link.')}</p></div><button disabled={busy} onClick={()=>edit()}>{t('+ Tạo tài khoản mới','+ 创建新账号','+ Create account')}</button></div>
 <div className="account-filters"><input type="search" aria-label={t('Tìm tài khoản','搜索账号','Search accounts')} placeholder={t('Tìm theo tên, tài khoản hoặc cửa hàng…','按姓名、账号或门店搜索…','Search name, account or store…')} value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label={t('Lọc vai trò','筛选角色','Filter role')} value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">{t('Tất cả vai trò','全部角色','All roles')}</option>{roles.map((r:string)=><option key={r} value={r}>{label(r)}</option>)}</select><select aria-label={t('Lọc trạng thái','筛选状态','Filter status')} value={status} onChange={e=>setStatus(e.target.value)}><option value="all">{t('Tất cả trạng thái','全部状态','All statuses')}</option><option value="active">{t('Đang hoạt động','已启用','Active')}</option><option value="inactive">{t('Đã khóa','已停用','Disabled')}</option></select></div>
 <p className="meta" role="status">{t(`Hiển thị ${list.length}/${data.members.length} tài khoản`, `显示 ${list.length}/${data.members.length} 个账号`, `Showing ${list.length} of ${data.members.length} accounts`)}</p>
 <div className="tablewrap"><table className="account-table"><thead><tr>{[t('Nhân viên','员工','Employee'),t('Vai trò','角色','Role'),t('Cửa hàng / nhóm','门店/团队','Store / team'),t('Trạng thái','状态','Status'),t('Thao tác','操作','Actions')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{list.map((m:any)=><tr key={m.id}><td><b>{m.name}</b>{m.id===data.me.id&&<span className="badge account-you">{t('Bạn','您','You')}</span>}<div className="meta">{m.email}</div></td><td><span className="badge">{label(m.role)}</span></td><td>{m.store||t('Chưa gán','未分配','Unassigned')}</td><td><span className={'badge '+(!m.active?'warn':'')}>{m.active?t('Đang hoạt động','已启用','Active'):t('Đã khóa','已停用','Disabled')}</span><div className="meta">{m.hasPassword?t('Đã có mật khẩu đăng nhập','已设置登录密码','Password is set'):t('Cần đặt mật khẩu','需设置密码','Password setup needed')}</div></td><td><div className="account-row-actions"><button className="secondary small" onClick={()=>edit(m)}>{t('Thông tin','资料','Profile')}</button><button className="secondary small" disabled={!m.active} title={!m.active?t('Mở khóa tài khoản trước khi đặt mật khẩu','先启用账号再设置密码','Enable the account before setting a password'):undefined} onClick={()=>edit(m,'password')}>{t('Mật khẩu','密码','Password')}</button></div></td></tr>)}</tbody></table></div>
 {!list.length&&<div className="empty">{t('Không tìm thấy tài khoản. Thử đổi từ khóa hoặc bộ lọc.','未找到账号，请调整关键词或筛选条件。','No accounts found. Try another search or filter.')}<p><button className="secondary small" onClick={()=>{setQuery('');setFilter('all');setStatus('all')}}>{t('Xóa bộ lọc','清除筛选','Clear filters')}</button></p></div>}</div>
 {show&&<div ref={formRef} className="card account-form" style={{marginTop:18}}><div className="sectiontitle"><div><div className="eyebrow">{editing?editing.name:t('THÊM NHÂN VIÊN','添加员工','ADD EMPLOYEE')}</div><h2>{mode==='password'?t('Đặt mật khẩu cho nhân viên','为员工设置密码','Employee password setup'):editing?t('Chỉnh sửa thông tin','编辑资料','Edit profile'):t('Tạo tài khoản mới','创建新账号','Create account')}</h2></div><button className="secondary small" onClick={()=>setShow(false)}>{t('Đóng','关闭','Close')} ×</button></div>
 {mode==='password'&&editing?<><p className="muted">{editing.email}</p><PasswordSettings key={editing.id} memberId={editing.id} lang={lang} readOnly={readOnly}/><button className="secondary small" onClick={()=>setMode('details')}>{t('← Về thông tin nhân viên','← 返回员工资料','← Back to employee profile')}</button></>:<form onSubmit={submit}><fieldset disabled={busy} style={{border:0,padding:0}}>
 {!editing&&<div className="account-guide"><b>{t('Tạo tài khoản trong 3 bước','创建账号的3个步骤','Create an account in 3 steps')}</b><p>{t('1. Điền thông tin và lưu. 2. Cấp quyền và phạm vi quản lý. 3. Bấm “Mật khẩu” ở danh sách để tạo liên kết cho nhân viên tự đặt mật khẩu.','1. 填写并保存资料。2. 分配权限与管理范围。3. 在列表选择“密码”，让员工通过链接自行设置密码。','1. Save employee details. 2. Assign permissions and scope. 3. Choose Password in the list to create their setup link.')}</p></div>}
 <h3>{t('Thông tin nhân viên','员工资料','Employee details')}</h3>
 <div className="split">
  <label className="field"><span>{t('Họ và tên *','姓名 *','Full name *')}</span><input className="fieldinput" type="text" required maxLength={100} value={form.name||''} onChange={e=>update('name',e.target.value)}/></label>
  <label className="field"><span>{t('Tài khoản (Email / SĐT / Mã NV) *','登录账号（邮箱 / 手机号 / 工号）*','Sign-in account (Email / Phone / ID) *')}</span><input className="fieldinput" type="text" placeholder={t('Email, SĐT hoặc mã nhân viên','邮箱、手机号或工号','Email, phone, or ID')} required maxLength={150} disabled={!!editing?.linked} value={form.email||''} onChange={e=>update('email',e.target.value)}/>{editing?.linked&&<small className="meta">{t('Tài khoản đã đăng nhập được giữ cố định.','已登录的账号不可修改。','An account that has signed in cannot be changed.')}</small>}</label>
  <label className="field"><span>{t('Trung tâm / Cửa hàng','中心 / 门店','Center / Store')}</span>
   <select className="fieldinput" value={form.store||''} onChange={e=>update('store',e.target.value)}>
    <option value="">{t('— Chọn Trung tâm / Cửa hàng —','— 选择中心/门店 —','— Select Center / Store —')}</option>
    {customStore&&<option value={form.store}>{form.store}</option>}
    <optgroup label={t(`Trung tâm / Cửa hàng (${storeOptions.length})`,`中心 / 门店 (${storeOptions.length})`,`Centers / Stores (${storeOptions.length})`)}>
     {storeOptions.map((s:string)=><option key={s} value={s}>{s}</option>)}
    </optgroup>
    <optgroup label={t('Khu vực (Supervisor)','区域 (Supervisor)','Regions (Supervisor)')}>
     {regionOptions.map((rg:string)=><option key={rg} value={rg}>{rg}</option>)}
    </optgroup>
    <optgroup label={t('Văn phòng / Khác','总部 / 其他','Office / Other')}>
     <option value="HQ">HQ</option>
     <option value="Admin">Admin</option>
    </optgroup>
   </select>
  </label>
  <label className="field"><span>{t('Ngày nhận việc','入职日期','Hire date')}</span><input className="fieldinput" type="date" value={form.hire||''} onChange={e=>update('hire',e.target.value)}/></label>
 </div>
 <h3>{t('Vai trò & người hướng dẫn','角色与导师','Role & trainer')}</h3>
 <div className="split">
  <label className="field"><span>{t('Loại tài khoản','账号类型','Account type')}</span><select className="fieldinput" value={form.role} onChange={e=>update('role',e.target.value)}>{roles.map((r:string)=><option key={r} value={r}>{label(r)}</option>)}</select><small className="meta">{descriptions[form.role]}</small></label>
  {form.role==='trainee'&&<label className="field"><span>{t('Trainer phụ trách (Trainer / Leader)','负责导师（Trainer / Leader）','Assigned trainer (Trainer / Leader)')}</span>
   <select className="fieldinput" value={form.trainer||''} onChange={e=>update('trainer',e.target.value)}>
    <option value="">{t('— Chọn Trainer hoặc Leader —','— 选择 Trainer 或 Leader —','— Choose Trainer or Leader —')}</option>
    {trainerOptions.map((m:any)=><option key={m.id} value={m.id}>{m.name} ({m.email}) · {label(m.role)}{m.store?` · ${m.store}`:''}</option>)}
   </select>
  </label>}
 </div>
 <label className="confirm-row"><input type="checkbox" checked={form.active} disabled={editing?.id===data.me.id} onChange={e=>update('active',e.target.checked)}/>{t('Cho phép tài khoản hoạt động','启用此账号','Enable this account')}</label><p className="meta">{t('Bỏ chọn để khóa quyền truy cập. Dữ liệu học tập vẫn được giữ lại.','取消勾选将停用访问，保留学习数据。','Uncheck to disable access while preserving learning records.')}</p>
 <div className="actions"><button disabled={busy}>{busy?t('Đang lưu…','正在保存…','Saving…'):t('Lưu tài khoản','保存账号','Save account')}</button><button type="button" className="secondary" onClick={()=>setShow(false)}>{t('Hủy','取消','Cancel')}</button></div>
 </fieldset></form>}
 {editing&&mode==='details'&&<div className="account-next-actions"><span>{t('Thiết lập tiếp cho nhân viên này:','继续配置此员工：','Next steps for this employee:')}</span><button className="secondary small" disabled={!editing.active} onClick={()=>setMode('password')}>{t('Đặt / khôi phục mật khẩu','设置/重置密码','Set / reset password')}</button><button className="secondary small" onClick={onPermissions}>{t('Mở mục phân quyền','打开权限配置','Open permissions')}</button></div>}</div>}</>
}
