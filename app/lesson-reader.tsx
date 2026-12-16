'use client';
import React,{useEffect,useMemo,useState} from 'react';

export interface LessonAttachment {
 id:string;
 name:string;
 url:string;
 kind?:'pdf'|'image'|'video'|'file';
 sizeLabel?:string;
}

export interface LessonOutlineItem {
 id:string;
 dayLabel:string;
 title:string;
 done?:boolean;
}

export interface LessonReaderProps {
 lang:number;
 lesson:{
  id:string;
  dayLabel?:string;
  title:string;
  subtitle?:string;
  summary?:string;
  traineeTask?:string;
  trainerGuide?:string;
  resources?:string;
  evidence?:string;
  callout?:string;
  originalRef?:string;
  sections?:Array<{heading:string;bullets:string[]}>;
  attachments?:LessonAttachment[];
 };
 outline?:LessonOutlineItem[];
 completed?:boolean;
 note?:string;
 savingNote?:boolean;
 canUploadMaterial?:boolean;
 onSelectLesson?:(id:string)=>void;
 onToggleComplete?:(done:boolean)=>void;
 onSaveNote?:(noteText:string)=>void;
 onOpenJournal?:()=>void;
 onUploadMaterial?:(file:File)=>void;
}

export function LessonReader({
 lang,
 lesson,
 outline=[],
 completed=false,
 note='',
 savingNote=false,
 canUploadMaterial=false,
 onSelectLesson,
 onToggleComplete,
 onSaveNote,
 onOpenJournal,
 onUploadMaterial,
}:LessonReaderProps){
 const t=(v:string,c:string,e:string)=>[v,c,e][lang]||v;
 const [fontSize,setFontSize]=useState(15);
 const [focusMode,setFocusMode]=useState(false);
 const [rightTab,setRightTab]=useState<'tasks'|'notes'>('tasks');
 const [noteText,setNoteText]=useState(note);
 const [activeAttachIdx,setActiveAttachIdx]=useState(0);
 const [zoom,setZoom]=useState(100);
 const [dark,setDark]=useState(false);
 const [checks,setChecks]=useState<Record<number,boolean>>({});

 useEffect(()=>{setNoteText(note||'')},[note,lesson.id]);
 useEffect(()=>{setActiveAttachIdx(0);setZoom(100);setChecks({})},[lesson.id]);
 useEffect(()=>{
  if(typeof document==='undefined')return;
  const cur=document.documentElement.getAttribute('data-theme')==='dark';
  setDark(cur);
 },[]);

 function toggleTheme(){
  const next=!dark;
  setDark(next);
  if(typeof document!=='undefined'){
   if(next)document.documentElement.setAttribute('data-theme','dark');
   else document.documentElement.removeAttribute('data-theme');
  }
  try{localStorage.setItem('oppo_softui_theme',next?'dark':'light')}catch{}
 }

 const attachments=lesson.attachments||[];
 const activeAttachment=attachments[activeAttachIdx]||null;

 const progressPct=useMemo(()=>{
  if(!outline.length)return completed?100:0;
  const doneCount=outline.filter(x=>x.done||(x.id===lesson.id&&completed)).length;
  return Math.round((doneCount/outline.length)*100);
 },[outline,lesson.id,completed]);

 const taskItems=useMemo(()=>{
  const items:string[]=[];
  if(lesson.traineeTask)items.push(lesson.traineeTask);
  if(lesson.evidence)items.push(lesson.evidence);
  if(lesson.resources)items.push(lesson.resources);
  return items;
 },[lesson.traineeTask,lesson.evidence,lesson.resources]);

 const doneChecks=taskItems.filter((_,i)=>checks[i]).length;

 return <div className="soft-reader-root">
  {/* Soft UI Top Reading Toolbar */}
  <div className="reader-toolbar">
   <div className="reader-toolbar-group">
    {lesson.dayLabel&&<span className="badge" style={{background:'var(--selected)',color:'var(--accent)',padding:'5px 10px',borderRadius:999,fontWeight:700,fontSize:12}}>{lesson.dayLabel}</span>}
    <strong style={{fontSize:14}}>{lesson.title}</strong>
   </div>
   <div className="reader-toolbar-group">
    <button type="button" className="secondary small btn-soft" onClick={()=>setFontSize(s=>Math.max(13,s-1))} title="Giảm cỡ chữ">A−</button>
    <button type="button" className="secondary small btn-soft" onClick={()=>setFontSize(s=>Math.min(20,s+1))} title="Tăng cỡ chữ">A+</button>
    <button type="button" className="secondary small btn-soft" aria-pressed={focusMode} onClick={()=>setFocusMode(f=>!f)}>
     {focusMode?t('Thoát tập trung','退出专注','Exit focus'):t('Tập trung','专注模式','Focus')}
    </button>
    <button type="button" className="secondary small btn-soft" onClick={toggleTheme} title={t('Đổi giao diện Sáng / Tối','切换明暗主题','Toggle light/dark')}>
     {dark?t('Sáng','浅色','Light'):t('Tối','深色','Dark')}
    </button>
    {onToggleComplete&&<button type="button" className="small" onClick={()=>onToggleComplete(!completed)}>
     {completed?t('✓ Đã hoàn thành bài đọc','✓ 已完成阅读','✓ Completed'):t('Hoàn thành bài đọc','完成阅读','Mark complete')}
    </button>}
   </div>
  </div>

  <div className={`reader-shell${focusMode?' focus-mode':''}`}>
   {/* Left Sidebar: Outline + Attached Files */}
   <aside className="card reader-sidebar" style={{padding:18}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
     <h4 style={{margin:0,fontSize:14}}>{t('Mục lục bài học','课程目录','Lesson outline')}</h4>
     <span className="meta" style={{fontSize:12,fontWeight:600}}>{progressPct}%</span>
    </div>
    <div className="reader-progress-track" style={{marginBottom:14}}>
     <div className="reader-progress-fill" style={{width:`${progressPct}%`}}/>
    </div>
    {outline.length>0?<div style={{display:'flex',flexDirection:'column',gap:4,marginBottom:18}}>
     {outline.map(item=><button key={item.id} type="button" className={`reader-nav-item soft-nav-item${item.id===lesson.id?' active':''}`} onClick={()=>onSelectLesson?.(item.id)}>
      <span style={{fontSize:13}}>{item.done?'✓':'•'}</span>
      <span style={{flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{item.dayLabel?`${item.dayLabel}: `:''}{item.title}</span>
     </button>)}
    </div>:<p className="meta" style={{fontSize:12.5,marginBottom:16}}>{lesson.dayLabel||'Bài đang học'}</p>}

    <div style={{borderTop:'1px solid var(--line)',paddingTop:14}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
      <h4 style={{margin:0,fontSize:14}}>{t('Tài liệu đính kèm','课程附件','Attachments')}</h4>
      {canUploadMaterial&&onUploadMaterial&&<label className="secondary small btn-soft" style={{padding:'4px 8px',fontSize:12,cursor:'pointer',borderRadius:8}}>
       + {t('Tải lên','上传','Upload')}
       <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.mp4" style={{display:'none'}} onChange={e=>{const f=e.target.files?.[0];if(f)onUploadMaterial(f)}}/>
      </label>}
     </div>
     {attachments.length===0
      ?<p className="meta" style={{fontSize:12.5,margin:'6px 0 0'}}>{t('Chưa gắn file PDF/Slide. VPC hoặc ADMIN có thể tải học liệu lên kho R2 tại đây.','暂无PDF/课件附件。VPC或ADMIN可在此上传。','No PDF/Slide attached yet. VPC or ADMIN can upload materials here.')}</p>
      :attachments.map((att,idx)=><div key={att.id} className="reader-attach-item" style={idx===activeAttachIdx?{outline:'2px solid var(--accent)'}:undefined}>
       <button type="button" className="btn-ghost" style={{flex:1,textAlign:'left',background:'transparent',border:0,color:'var(--ink)',padding:0,cursor:'pointer',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}} onClick={()=>setActiveAttachIdx(idx)}>
        {att.kind==='image'?'🖼 ':att.kind==='video'?'🎬 ':'📄 '}{att.name}
       </button>
       <a href={att.url} target="_blank" rel="noreferrer" style={{fontSize:12,color:'var(--accent)',fontWeight:600,textDecoration:'none'}}>↓</a>
      </div>)}
    </div>
   </aside>

   {/* Center Reading Canvas */}
   <article className="card reader-canvas" style={{fontSize}}>
    <header style={{marginBottom:16}}>
     <h2 style={{margin:'0 0 6px',fontSize:Math.round(fontSize*1.5),lineHeight:1.3}}>{lesson.title}</h2>
     {lesson.subtitle&&<p className="meta" style={{margin:0,fontSize:13}}>{lesson.subtitle}</p>}
    </header>

    {/* Embedded Document / Slide / Image Viewer */}
    {activeAttachment&&<div className="reader-embed-frame">
     <div className="reader-embed-bar">
      <strong style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{activeAttachment.name}</strong>
      <div style={{display:'flex',alignItems:'center',gap:6}}>
       {activeAttachment.kind==='image'&&<>
        <button type="button" className="secondary small btn-soft" onClick={()=>setZoom(z=>Math.max(60,z-15))}>−</button>
        <span className="meta" style={{fontSize:12}}>{zoom}%</span>
        <button type="button" className="secondary small btn-soft" onClick={()=>setZoom(z=>Math.min(180,z+15))}>+</button>
       </>}
       <a className="secondary small btn-soft" style={{padding:'5px 10px',borderRadius:9,textDecoration:'none',fontSize:12}} href={activeAttachment.url} target="_blank" rel="noreferrer">{t('Mở toàn màn hình','全屏打开','Fullscreen')} ↗</a>
      </div>
     </div>
     {activeAttachment.kind==='image'
      ?<div style={{padding:16,textAlign:'center',overflow:'auto',maxHeight:520}}><img src={activeAttachment.url} alt={activeAttachment.name} style={{maxWidth:`${zoom}%`,borderRadius:10}}/></div>
      :activeAttachment.kind==='video'
      ?<video controls style={{width:'100%',maxHeight:480,display:'block'}} src={activeAttachment.url}/>
      :<iframe title={activeAttachment.name} src={activeAttachment.url} style={{width:'100%',height:520,border:0,display:'block',background:'#fff'}}/>}
    </div>}

    {lesson.summary&&<p style={{marginTop:0}}>{lesson.summary}</p>}

    {lesson.sections&&lesson.sections.map((sec,si)=><section key={si} style={{marginTop:18}}>
     <h3 style={{margin:'0 0 8px',fontSize:Math.round(fontSize*1.12)}}>{si+1}. {sec.heading}</h3>
     <ul style={{margin:'0 0 8px 20px',padding:0}}>
      {sec.bullets.map((b,bi)=><li key={bi} style={{marginBottom:6}}>{b}</li>)}
     </ul>
    </section>)}

    {lesson.trainerGuide&&<section style={{marginTop:18}}>
     <h3 style={{margin:'0 0 6px',fontSize:Math.round(fontSize*1.08)}}>{t('Hướng dẫn & kiểm tra của Trainer / Leader','Trainer / Leader 指导与考核','Trainer / Leader guidance')}</h3>
     <p style={{margin:0}}>{lesson.trainerGuide}</p>
    </section>}

    <div className="reader-callout">
     <strong>{t('Lưu ý kỹ thuật:','技术提示：','Technical note:')}</strong>{' '}
     {lesson.callout||t('Luôn đối chiếu đúng model máy, IMEI/SN trên hệ thống GKM và tuân thủ quy trình bảo mật ESD trước khi thao tác thực hành.','实操前请核对机型、GKM系统中的IMEI/SN并严格遵守ESD防静电规范。','Always verify model & IMEI/SN in GKM and follow ESD safety guidelines before hands-on practice.')}
    </div>

    {lesson.originalRef&&<details style={{marginTop:14}}>
     <summary style={{cursor:'pointer',fontWeight:600,fontSize:13.5}}>{t('Nguồn tham chiếu gốc (tiếng Trung)','原始参考资料（中文）','Original reference (CN)')}</summary>
     <p className="meta" style={{marginTop:8,whiteSpace:'pre-wrap',fontSize:13.5}}>{lesson.originalRef}</p>
    </details>}

    {onOpenJournal&&<div style={{marginTop:22,display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:10}}>
     <button type="button" className="secondary btn-soft" onClick={onOpenJournal}>{t('Nhật ký & minh chứng →','日志与实操证明 →','Journal & evidence →')}</button>
     {onToggleComplete&&<button type="button" onClick={()=>onToggleComplete(!completed)}>
      {completed?t('✓ Đã hoàn thành bài đọc','✓ 已完成阅读','✓ Reading completed'):t('Đánh dấu đã đọc xong','标记已读完','Mark as read')}
     </button>}
    </div>}
   </article>

   {/* Right Panel: Tasks Checklist & Personal Notes */}
   <aside className="card reader-aside" style={{padding:18}}>
    <div className="reader-tabs" role="tablist">
     <button type="button" role="tab" aria-selected={rightTab==='tasks'} className={`reader-tab tab-btn${rightTab==='tasks'?' active':''}`} onClick={()=>setRightTab('tasks')}>{t('Nhiệm vụ','任务清单','Tasks')}</button>
     <button type="button" role="tab" aria-selected={rightTab==='notes'} className={`reader-tab tab-btn${rightTab==='notes'?' active':''}`} onClick={()=>setRightTab('notes')}>{t('Ghi chú cá nhân','个人笔记','Notes')}</button>
    </div>

    {rightTab==='tasks'?<div>
     {taskItems.length>0?<>
      <div style={{display:'flex',flexDirection:'column',gap:10,marginBottom:12}}>
       {taskItems.map((item,i)=><label key={i} style={{display:'flex',alignItems:'flex-start',gap:10,fontSize:13.5,cursor:'pointer',lineHeight:1.45}}>
        <input type="checkbox" checked={!!checks[i]} onChange={e=>setChecks(prev=>({...prev,[i]:e.target.checked}))} style={{marginTop:3}}/>
        <span style={checks[i]?{textDecoration:'line-through',color:'var(--muted)'}:undefined}>{item}</span>
       </label>)}
      </div>
      <div style={{fontSize:12,color:'var(--muted)',marginBottom:6}}>{t(`Hoàn thành ${doneChecks}/${taskItems.length}`,`已完成 ${doneChecks}/${taskItems.length}`,`Completed ${doneChecks}/${taskItems.length}`)}</div>
      <div className="reader-progress-track">
       <div className="reader-progress-fill" style={{width:`${Math.round((doneChecks/taskItems.length)*100)}%`}}/>
      </div>
     </>:<p className="meta" style={{fontSize:13}}>{t('Chưa có danh sách nhiệm vụ cho bài này.','本课暂无任务项。','No tasks listed for this lesson.')}</p>}
    </div>:<div>
     <p className="meta" style={{fontSize:12.5,margin:'0 0 8px'}}>{t('Chỉ mình bạn xem được ghi chú này. Nhấn lưu trước khi rời trang.','仅您本人可见，离开前请点击保存。','Only visible to you. Save before leaving.')}</p>
     <textarea className="fieldinput" rows={6} style={{width:'100%',padding:12,fontSize:13.5,marginBottom:10}} value={noteText} onChange={e=>setNoteText(e.target.value)} placeholder={t('Ghi lại lưu ý kỹ thuật hoặc câu hỏi cho Trainer/Leader…','记录技术要点或待问问题…','Write technical notes or questions…')}/>
     <button type="button" style={{width:'100%',padding:'10px 14px'}} disabled={savingNote} onClick={()=>onSaveNote?.(noteText)}>
      {savingNote?t('Đang lưu…','正在保存…','Saving…'):t('Lưu ghi chú','保存笔记','Save note')}
     </button>
    </div>}
   </aside>
  </div>
 </div>;
}
