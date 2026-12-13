'use client';
import React,{useState} from 'react';
import {SUPERVISOR_DIRECTORY,ALL_STORES} from './lib/store-directory';

export function RolesGuide({lang}:{lang:number}){
 const t=(v:string,c:string,e:string)=>[v,c,e][lang];
 const [query,setQuery]=useState('');
 const q=query.trim().toLowerCase();

 const filteredSupervisors=SUPERVISOR_DIRECTORY.map(g=>{
  if(!q)return g;
  const hitHeader=g.supervisor.toLowerCase().includes(q)||g.region.toLowerCase().includes(q);
  const stores=hitHeader?g.stores:g.stores.filter(s=>s.toLowerCase().includes(q));
  return stores.length?{...g,stores}:null;
 }).filter(Boolean) as typeof SUPERVISOR_DIRECTORY;

 const items=[
  {
   code:'trainee',
   title:t('Kĩ thuật viên mới','新入职技术员','New Technician (Trainee)'),
   badge:t('Học tập & Thực hành','学习与实操','Learning & Practice'),
   scope:t('Chỉ xem hồ sơ và tiến độ của chính mình (tải lên thủ công theo cửa hàng)','仅查看本人档案与进度（按门店手动上传）','Own profile and progress only (uploaded manually by store)'),
   can:[
    t('Học theo lộ trình 90 ngày và xem các khóa học được giao','按90天路线学习并查看已分配课程','Follow the 90-day roadmap and assigned courses'),
    t('Ghi nhật ký thực hành, làm bài kiểm tra kiến thức và theo dõi KPI cá nhân','填写实操日志、参加知识测试并查看个人KPI','Log practice journal, take quizzes, and view personal KPIs'),
    t('Xem kết quả đánh giá của bản thân và đổi mật khẩu tài khoản cá nhân','查看个人评估结果并修改本人密码','View own assessment results and update own password'),
   ],
   cannot:t('Không xem dữ liệu nhân sự khác, không chấm đánh giá, không chỉnh sửa học liệu và không quản trị hệ thống.','不可查看他人数据、不可评分、不可编辑课程，无系统管理权限。','Cannot view others, score assessments, edit courses, or administer the system.'),
  },
  {
   code:'leader',
   title:'Leader',
   badge:t('Quản lý & Chấm kỹ thuật','技术管理与评分','Technical Lead & Scoring'),
   scope:t('Các Kĩ thuật viên mới thuộc cửa hàng được phân công (tải lên thủ công theo cửa hàng)','所负责门店的新技术员（按门店手动上传）','Assigned store trainees (uploaded manually by store)'),
   can:[
    t('Theo dõi tiến độ học tập, nhật ký thực hành và kết quả của nhóm Kĩ thuật viên mới phụ trách','跟踪所负责新技术员的学习进度、实操日志与结果','Track assigned trainees progress, practice logs, and results'),
    t('Chấm đầy đủ 8 mốc đánh giá: Tuần 1, Tháng 1, LV1, Thực hành, KPI 30/45/90 ngày và Theo dõi sau 90 ngày','评分全部8个节点：第1周、第1月、LV1、实操、30/45/90天KPI及90天跟进','Score all 8 stages: Week 1, Month 1, LV1, Practical, KPI 30/45/90, Follow-up 90'),
    t('Xem báo cáo kết quả và chỉ tiêu KPI của cửa hàng phụ trách','查看所属门店结果报告与KPI指标','View store KPI and result reports'),
   ],
   cannot:t('Không tạo/sửa khóa học, không xem ngoài cửa hàng được giao và không có quyền quản trị hệ thống.','不可创建或修改课程，不可跨门店查看，无系统管理权限。','Cannot create/edit courses, view outside assigned store, or administer the system.'),
  },
  {
   code:'regional_supervisor',
   title:t('Supervisor (Giám sát khu vực)','Supervisor（大区主管）','Supervisor (Regional Supervisor)'),
   badge:t('Giám sát khu vực & KPI','大区监督与KPI','Regional Oversight & KPI'),
   scope:t('Toàn bộ cửa hàng thuộc khu vực phụ trách (tự động ánh xạ theo danh sách bên dưới)','所管辖大区全部门店（按下方列表自动匹配）','All stores in assigned region (auto-mapped from directory below)'),
   can:[
    t('Theo dõi tổng quan đội ngũ, tiến độ học tập và kế hoạch đào tạo bổ sung của toàn bộ cửa hàng trong khu vực','监督大区内所有门店的团队总览、学习进度与补训计划','Oversee team progress and remedial training across all regional stores'),
    t('Chấm các mốc đánh giá cấp quản lý khu vực: Tháng 1, KPI 30 ngày và KPI 45 ngày','负责区域管理评估节点：第1月、30天KPI与45天KPI','Score regional milestones: Month 1, KPI 30, and KPI 45'),
    t('Xem nhật ký thực hành và báo cáo tổng hợp của các cửa hàng mình quản lý','查看所管辖门店的实操日志与汇总报告','Review practice journals and summary reports for managed stores'),
   ],
   cannot:t('Không tạo/sửa học liệu, không chấm ngoài mốc khu vực và không có quyền quản trị hệ thống.','不可编辑课程、不可跨节点评分，无系统管理权限。','Cannot edit courses, score non-regional stages, or administer the system.'),
  },
  {
   code:'vpc',
   title:'VPC',
   badge:t('Chuyên môn & Học liệu toàn hệ thống','全系统培训与课程','System-wide Training & Content'),
   scope:t('Toàn bộ Kĩ thuật viên mới trên hệ thống (phạm vi toàn quốc)','全系统所有新技术员（全国范围）','All trainees system-wide'),
   can:[
    t('Tạo mới và quản lý học liệu, khóa học, ngân hàng câu hỏi kiểm tra','创建并管理课程资料与考核题库','Create and manage courses, training content, and question banks'),
    t('Chấm đầy đủ 8 mốc đánh giá và theo dõi KPI, báo cáo kết quả trên toàn hệ thống','评分全部8个节点并查看全系统KPI与结果报告','Score all 8 stages and view system-wide KPIs and reports'),
    t('Quản lý các khóa học mình phụ trách và đào tạo bổ sung','管理负责课程及补训流程','Manage assigned courses and remedial programs'),
   ],
   cannot:t('Không có quyền quản trị hệ thống: không tạo/khóa tài khoản, không nhập Excel hàng loạt, không phân quyền và không xem lịch sử kiểm toán hệ thống.','无系统管理权限：不可创建/停用账号、不可批量导入、不可分配权限或查看审计日志。','No system admin rights: cannot create/disable accounts, bulk import, assign permissions, or view system audit logs.'),
  },
  {
   code:'admin',
   title:t('ADMIN (Quản trị hệ thống)','ADMIN（系统管理员）','ADMIN (System Administrator)'),
   badge:t('Toàn quyền quản trị hệ thống','唯一系统管理权限','Exclusive System Administration'),
   scope:t('Toàn hệ thống — duy nhất có quyền quản trị','全系统——唯一拥有系统管理权限','Full system — exclusive administration rights'),
   can:[
    t('Tạo mới, chỉnh sửa, vô hiệu hóa tài khoản và nhập tài khoản hàng loạt bằng file Excel','创建、编辑、停用账号并通过Excel批量导入账号','Create, edit, disable accounts and bulk import via Excel'),
    t('Cấp/thu hồi phân quyền theo chức vụ, cửa hàng, khóa học và cấp liên kết đặt lại mật khẩu','分配或收回角色、门店、课程权限并生成密码重置链接','Grant/revoke role, store, and course permissions and issue password reset links'),
    t('Quản lý học liệu, ngân hàng câu hỏi, xem lịch sử thay đổi (Audit log) và triển khai đội ngũ','管理课程、题库、查看系统操作审计日志与团队上线','Manage content, question bank, audit logs, and team rollout'),
   ],
   cannot:t('Không tự hạ quyền hoặc tự khóa tài khoản của chính mình để đảm bảo hệ thống luôn có quản trị viên.','不可自行降权或停用本人账号，以确保系统始终存在管理员。','Cannot demote or disable own account to ensure continuous admin access.'),
  },
 ];

 const matrix=[
  [t('Kĩ thuật viên mới','新入职技术员','New Technician'),'✓','—','—','—',t('Cá nhân','仅本人','Self'),'—'],
  ['Leader','—','✓',t('8 mốc (Tuần 1 → 90 ngày)','全部8节点','All 8 stages'),'—',t('Cửa hàng được giao','指定门店','Assigned store'),'—'],
  ['Supervisor','—','✓',t('Tháng 1, KPI 30, KPI 45','第1月、KPI 30/45','Month 1, KPI 30/45'),'—',t('Tất cả cửa hàng trong khu vực','大区全部门店','All regional stores'),'—'],
  ['VPC','—','✓',t('8 mốc (toàn hệ thống)','全部8节点','All 8 stages'),'✓',t('Toàn hệ thống','全系统','System-wide'),'—'],
  ['ADMIN','—','✓',t('Toàn quyền','全部权限','Full'),'✓',t('Toàn hệ thống','全系统','System-wide'),'✓'],
 ];

 return <>
  <div className="head"><span className="tag">ROLE PERMISSIONS</span><h1>{t('Phạm vi quyền theo chức vụ & Danh sách Giám sát','各岗位权限范围与大区主管门店列表','Role Permissions & Regional Supervisors')}</h1><p>{t('Mô tả chi tiết trách nhiệm, giới hạn truy cập của 5 chức vụ và danh sách 7 Giám sát khu vực phụ trách 46 cửa hàng trên toàn quốc. Chỉ có ADMIN mới có quyền quản trị hệ thống.','详细说明5类岗位的职责边界，以及7位大区主管负责的全国46家门店。仅ADMIN拥有系统管理权限。','Detailed access boundaries for all 5 roles plus the 7 Regional Supervisors managing 46 stores nationwide. Only ADMIN has system administration rights.')}</p></div>

  <div className="card" style={{marginBottom:18,borderLeft:'4px solid #176743'}}>
   <strong>{t('Nguyên tắc phân quyền:','权限原则：','Access rule:')}</strong>{' '}
   {t('Chỉ ADMIN mới có quyền quản trị hệ thống. Khi nhập Supervisor bằng file Excel (đúng tên Giám sát hoặc tên Khu vực), hệ thống tự động gán toàn bộ danh sách cửa hàng Giám sát đó quản lý. Leader cửa hàng và Kĩ thuật viên mới được Admin tải lên thủ công theo từng cửa hàng.','仅ADMIN拥有系统管理权限。通过Excel导入Supervisor（匹配姓名或大区）时系统自动分配其管辖的全部门店；门店Leader与新技术员由Admin按门店手动上传。','Only ADMIN can administer the system. Importing a Supervisor via Excel automatically maps all stores they manage; store Leaders and New Technicians are uploaded manually by store.')}
  </div>

  <div className="card tablewrap" style={{marginBottom:20}}>
   <h3>{t('Bảng tổng hợp phạm vi quyền','权限范围总览表','Permission Matrix')}</h3>
   <table>
    <thead><tr>{[t('Chức vụ','岗位','Role'),t('Học & làm bài','学习与测试','Learn & Quiz'),t('Theo dõi KTV mới','跟踪新技术员','Track Trainees'),t('Mốc chấm đánh giá','评估评分节点','Assessment Stages'),t('Quản lý học liệu','课程与题库','Course & Quiz Mgmt'),t('Phạm vi dữ liệu','数据范围','Data Scope'),t('Quản trị hệ thống','系统管理','System Admin')].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{matrix.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{j===0?<strong>{cell}</strong>:cell}</td>)}</tr>)}</tbody>
   </table>
  </div>

  <div style={{display:'grid',gap:16,gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',marginBottom:24}}>
   {items.map(r=><section className="card" key={r.code}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap',marginBottom:8}}>
     <h3 style={{margin:0}}>{r.title}</h3>
     <span className="pill">{r.badge}</span>
    </div>
    <p className="meta" style={{marginTop:0}}><strong>{t('Phạm vi:','范围：','Scope:')}</strong> {r.scope}</p>
    <ul style={{paddingLeft:18,margin:'10px 0'}}>
     {r.can.map((c,idx)=><li key={idx} style={{marginBottom:6}}>{c}</li>)}
    </ul>
    <p className="meta" style={{marginBottom:0}}><strong>{t('Giới hạn:','限制：','Restrictions:')}</strong> {r.cannot}</p>
   </section>)}
  </div>

  <section className="card">
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',marginBottom:12}}>
    <div>
     <h2 style={{margin:'0 0 4px'}}>{t('Giám sát khu vực & Cửa hàng quản lý','大区主管与管辖门店','Regional Supervisors & Managed Stores')}</h2>
     <p className="meta" style={{margin:0}}>{t(`${SUPERVISOR_DIRECTORY.length} Giám sát khu vực · ${ALL_STORES.length} cửa hàng (Leader & Kĩ thuật viên mới tải lên thủ công theo từng cửa hàng)`,`${SUPERVISOR_DIRECTORY.length}位大区主管 · ${ALL_STORES.length}家门店（Leader与新技术员按门店手动上传）`,`${SUPERVISOR_DIRECTORY.length} Regional Supervisors · ${ALL_STORES.length} stores (Leaders & New Technicians uploaded manually by store)`)}</p>
    </div>
    <input className="fieldinput" style={{maxWidth:320}} type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Tìm theo tên giám sát, khu vực, cửa hàng…','搜索主管姓名、大区或门店…','Search supervisor, region, or store…')}/>
   </div>
   <div style={{display:'grid',gap:14,gridTemplateColumns:'repeat(auto-fit,minmax(320px,1fr))'}}>
    {filteredSupervisors.map(g=><div key={g.region+'-'+g.supervisor} style={{border:'1px solid #dce5d9',borderRadius:12,padding:14,background:'#fbfcf9'}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap',marginBottom:8}}>
      <div>
       <div style={{fontSize:11,fontWeight:600,letterSpacing:1,color:'#3f704c'}}>{g.region}</div>
       <strong style={{fontSize:15}}>{g.supervisor}</strong>
      </div>
      <span className="pill">{g.stores.length} {t('cửa hàng','家门店','stores')}</span>
     </div>
     <ul style={{paddingLeft:18,margin:'8px 0 0',fontSize:13}}>
      {g.stores.map(s=><li key={s} style={{marginBottom:4}}>{s}</li>)}
     </ul>
    </div>)}
   </div>
  </section>
 </>;
}
