'use client';
import React,{useEffect,useMemo,useState} from 'react';

export interface LessonAttachment {
 id:string;
 name:string;
 url:string;
 downloadUrl?:string;
 kind?:'pdf'|'image'|'video'|'audio'|'file';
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
 viewerId?:string;
 learnerName?:string;
 canEditNote?:boolean;
 noteUpdated?:string;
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

function addParam(url:string,param:string){
 return url+(url.includes('?')?'&':'?')+param;
}

export function LessonReader({
 lang,
 viewerId='self',
 learnerName='',
 canEditNote=true,
 noteUpdated='',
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
 const [rightTab,setRightTab]=useState<'notes'|'tasks'>('notes');
 const [noteText,setNoteText]=useState(note);
 const [activeAttachIdx,setActiveAttachIdx]=useState(0);
 const [zoom,setZoom]=useState(100);
 const [dark,setDark]=useState(false);
 const [checks,setChecks]=useState<Record<number,boolean>>({});
 const [readMap,setReadMap]=useState<Record<string,boolean>>({});
 const [pdfBlobUrl,setPdfBlobUrl]=useState('');
 const [pdfLoading,setPdfLoading]=useState(false);
 const [pdfError,setPdfError]=useState('');
 const [justSaved,setJustSaved]=useState(false);

 const storageKey=`oppo_read_files_v1:${viewerId}:${lesson.id}`;
 const attachments=lesson.attachments||[];
 const activeAttachment=attachments[activeAttachIdx]||null;

 useEffect(()=>{
  setNoteText(note||'');
  setJustSaved(false);
 },[note,lesson.id]);

 useEffect(()=>{
  setActiveAttachIdx(0);
  setZoom(100);
  setChecks({});
  try{
   const raw=localStorage.getItem(storageKey);
   setReadMap(raw?JSON.parse(raw):{});
  }catch{
   setReadMap({});
  }
 },[lesson.id,storageKey]);

 useEffect(()=>{
  if(typeof document==='undefined')return;
  setDark(document.documentElement.getAttribute('data-theme')==='dark');
 },[]);

 // Load internal PDF via Blob URL so it always renders inline even with strict frame/disposition headers
 useEffect(()=>{
  let cancelled=false;
  let objectUrl='';
  setPdfError('');
  setPdfBlobUrl('');
  if(!activeAttachment||activeAttachment.kind!=='pdf'){
   setPdfLoading(false);
   return;
  }
  const isInternal=activeAttachment.url.startsWith('/');
  if(!isInternal){
   setPdfLoading(false);
   setPdfBlobUrl(activeAttachment.url);
   return;
  }
  setPdfLoading(true);
  const inlineUrl=addParam(activeAttachment.url,'inline=1');
  fetch(inlineUrl,{credentials:'include'})
   .then(async res=>{
    if(!res.ok)throw new Error('HTTP_'+res.status);
    const buf=await res.arrayBuffer();
    if(cancelled)return;
    const blob=new Blob([buf],{type:'application/pdf'});
    objectUrl=URL.createObjectURL(blob);
    setPdfBlobUrl(objectUrl);
   })
   .catch(()=>{
    if(!cancelled)setPdfError(t('Không thể hiển thị trực tiếp PDF trên trình duyệt này. Bạn có thể bấm "Mở tab mới" ở góc trên để xem ngay.','无法在当前浏览器内直接预览PDF，请点击右上角"新标签页打开"。','Could not render PDF inline in this browser. Click "Open in new tab" above to view.'));
   })
   .finally(()=>{
    if(!cancelled)setPdfLoading(false);
   });
  return ()=>{
   cancelled=true;
   if(objectUrl)URL.revokeObjectURL(objectUrl);
  };
 },[activeAttachment?.id,activeAttachment?.url,activeAttachment?.kind]);

 function toggleTheme(){
  const next=!dark;
  setDark(next);
  if(typeof document!=='undefined'){
   if(next)document.documentElement.setAttribute('data-theme','dark');
   else document.documentElement.removeAttribute('data-theme');
  }
  try{localStorage.setItem('oppo_softui_theme',next?'dark':'light')}catch{}
 }

 function toggleFileRead(fileId:string,force?:boolean){
  setReadMap(prev=>{
   const next={...prev,[fileId]:force!==undefined?force:!prev[fileId]};
   try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{}
   return next;
  });
 }

 const readFilesCount=useMemo(()=>{
  if(!attachments.length)return 0;
  return attachments.filter(a=>completed||readMap[a.id]).length;
 },[attachments,readMap,completed]);

 const fileProgressPct=attachments.length?Math.round((readFilesCount/attachments.length)*100):completed?100:0;
 const allFilesRead=attachments.length>0&&readFilesCount===attachments.length;

 const courseProgressPct=useMemo(()=>{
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
 const noteDirty=noteText!==(note||'');

 function insertPrompt(prefix:string){
  setNoteText(prev=>{
   const base=prev.trimEnd();
   return (base?base+'\n':'')+prefix+' ';
  });
  setJustSaved(false);
 }

 async function handleSaveNote(){
  if(!onSaveNote)return;
  await onSaveNote(noteText);
  setJustSaved(true);
 }

 const activeInlineUrl=activeAttachment
  ?(activeAttachment.url.startsWith('/')?addParam(activeAttachment.url,'inline=1'):activeAttachment.url)
  :'';
 const activeDownloadUrl=activeAttachment
  ?(activeAttachment.downloadUrl||(activeAttachment.url.startsWith('/')?addParam(activeAttachment.url,'download=1'):activeAttachment.url))
  :'';
 const activeIsRead=activeAttachment?(completed||!!readMap[activeAttachment.id]):false;

 return <div className="soft-reader-root">
  {/* Top Reading Toolbar */}
  <div className="reader-toolbar">
   <div className="reader-toolbar-group">
    {lesson.dayLabel&&<span className="badge" style={{background:'var(--selected)',color:'var(--accent)',padding:'5px 10px',borderRadius:999,fontWeight:700,fontSize:12}}>{lesson.dayLabel}</span>}
    <strong style={{fontSize:14}}>{lesson.title}</strong>
    {attachments.length>0&&<span className="badge" style={{background:allFilesRead?'var(--success-bg)':'var(--hover)',color:allFilesRead?'var(--success-ink)':'var(--muted)',padding:'4px 9px',borderRadius:999,fontSize:12,fontWeight:600}}>
     {t(`Tài liệu: ${readFilesCount}/${attachments.length} file`,`资料进度：${readFilesCount}/${attachments.length}`,`Files: ${readFilesCount}/${attachments.length}`)}
    </span>}
   </div>
   <div className="reader-toolbar-group">
    <button type="button" className="secondary small btn-soft" onClick={()=>setFontSize(s=>Math.max(13,s-1))} title="Giảm cỡ chữ">A−</button>
    <button type="button" className="secondary small btn-soft" onClick={()=>setFontSize(s=>Math.min(20,s+1))} title="Tăng cỡ chữ">A+</button>
    <button type="button" className="secondary small btn-soft" aria-pressed={focusMode} onClick={()=>setFocusMode(f=>!f)}>
     {focusMode?t('Hiện 3 cột','显示三栏','Show 3 columns'):t('Tập trung','专注模式','Focus')}
    </button>
    <button type="button" className="secondary small btn-soft" onClick={toggleTheme} title={t('Đổi giao diện Sáng / Tối','切换明暗主题','Toggle light/dark')}>
     {dark?t('Sáng','浅色','Light'):t('Tối','深色','Dark')}
    </button>
    {onToggleComplete&&<button type="button" className="small" onClick={()=>onToggleComplete(!completed)}>
     {completed?t('✓ Đã hoàn thành bài học','✓ 已完成课程','✓ Completed'):t('Hoàn thành bài học','完成课程','Mark complete')}
    </button>}
   </div>
  </div>

  <div className={`reader-shell${focusMode?' focus-mode':''}`}>
   {/* Left Sidebar: Course Files Progress + Course Outline */}
   <div className="card reader-sidebar" style={{padding:16,minWidth:0}}>
    {/* Per-file reading progress */}
    <div style={{marginBottom:16}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
      <h4 style={{margin:0,fontSize:13.5}}>{t('Tài liệu cần đọc','本课需读文件','Required files')}</h4>
      <span className="meta" style={{fontSize:12,fontWeight:700,color:allFilesRead?'var(--accent)':'var(--muted)'}}>
       {attachments.length?`${readFilesCount}/${attachments.length} (${fileProgressPct}%)`:'0'}
      </span>
     </div>
     {attachments.length>0&&<div className="reader-progress-track" style={{marginBottom:10}}>
      <div className="reader-progress-fill" style={{width:`${fileProgressPct}%`}}/>
     </div>}
     {canUploadMaterial&&onUploadMaterial&&<div style={{marginBottom:8}}>
      <label className="secondary small btn-soft" style={{display:'inline-block',padding:'4px 9px',fontSize:12,cursor:'pointer',borderRadius:8}}>
       + {t('Tải lên tài liệu','上传资料','Upload file')}
       <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.mp4" style={{display:'none'}} onChange={e=>{const f=e.target.files?.[0];if(f)onUploadMaterial(f)}}/>
      </label>
     </div>}
     {attachments.length===0
      ?<p className="meta" style={{fontSize:12.5,margin:'6px 0 0'}}>{t('Chưa gắn file PDF/Slide cho bài này.','本课暂无PDF/课件附件。','No PDF/Slide attached yet.')}</p>
      :<div style={{display:'flex',flexDirection:'column',gap:6}}>
       {attachments.map((att,idx)=>{
        const isDone=completed||!!readMap[att.id];
        const isActive=idx===activeAttachIdx;
        return <div key={att.id} className="reader-attach-item" style={{marginTop:0,padding:'8px 10px',borderColor:isActive?'var(--accent)':'var(--line)',background:isActive?'var(--selected)':'var(--lr-subtle)'}}>
         <input type="checkbox" checked={isDone} onChange={()=>toggleFileRead(att.id)} title={t('Đánh dấu đã đọc file này','标记已读','Mark file as read')} style={{margin:0,cursor:'pointer',flexShrink:0}}/>
         <button type="button" className="btn-ghost" style={{flex:1,minWidth:0,textAlign:'left',background:'transparent',border:0,color:isActive?'var(--accent)':'var(--ink)',fontWeight:isActive?600:400,padding:0,cursor:'pointer',fontSize:12.5,lineHeight:1.35}} onClick={()=>setActiveAttachIdx(idx)}>
          <div style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{idx+1}. {att.name}</div>
          <div style={{fontSize:11,color:'var(--muted)',marginTop:2}}>
           {att.sizeLabel?`${att.sizeLabel} · `:''}{isDone?t('✓ Đã đọc','✓ 已读','✓ Read'):t('Chưa đọc','未读','Unread')}
          </div>
         </button>
         <a href={att.downloadUrl||(att.url.startsWith('/')?addParam(att.url,'download=1'):att.url)} target="_blank" rel="noreferrer" title={t('Tải xuống','下载','Download')} style={{fontSize:12,color:'var(--accent)',fontWeight:700,textDecoration:'none',flexShrink:0}}>↓</a>
        </div>;
       })}
      </div>}
    </div>

    {/* Course Outline */}
    <div style={{borderTop:'1px solid var(--line)',paddingTop:14}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
      <h4 style={{margin:0,fontSize:13.5}}>{t('Lộ trình các bài','课程目录','Course outline')}</h4>
      <span className="meta" style={{fontSize:12,fontWeight:600}}>{courseProgressPct}%</span>
     </div>
     <div className="reader-progress-track" style={{marginBottom:10}}>
      <div className="reader-progress-fill" style={{width:`${courseProgressPct}%`}}/>
     </div>
     {outline.length>0?<div style={{display:'flex',flexDirection:'column',gap:3,maxHeight:360,overflowY:'auto'}}>
      {outline.map(item=><button key={item.id} type="button" className={`reader-nav-item soft-nav-item${item.id===lesson.id?' active':''}`} onClick={()=>onSelectLesson?.(item.id)}>
       <span style={{fontSize:12}}>{item.done?'✓':'•'}</span>
       <span style={{flex:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{item.dayLabel?`${item.dayLabel}: `:''}{item.title}</span>
      </button>)}
     </div>:<p className="meta" style={{fontSize:12.5,margin:0}}>{lesson.dayLabel||'Bài đang học'}</p>}
    </div>
   </div>

   {/* Center Reading Canvas */}
   <div className="card reader-canvas" style={{fontSize,minWidth:0}}>
    <div style={{marginBottom:14}}>
     <h2 style={{margin:'0 0 6px',fontSize:Math.round(fontSize*1.45),lineHeight:1.3}}>{lesson.title}</h2>
     {lesson.subtitle&&<p className="meta" style={{margin:0,fontSize:13}}>{lesson.subtitle}</p>}
    </div>

    {/* Multi-file progress strip right above viewer when course has multiple files */}
    {attachments.length>1&&<div style={{padding:'12px 14px',borderRadius:10,border:'1px solid var(--line)',background:'var(--lr-subtle)',marginBottom:14}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,marginBottom:8,flexWrap:'wrap'}}>
      <strong style={{fontSize:13}}>{t(`Tiến độ đọc trong bài: ${readFilesCount}/${attachments.length} file (${fileProgressPct}%)`,`本课阅读进度：${readFilesCount}/${attachments.length} 份文件 (${fileProgressPct}%)`,`File reading progress: ${readFilesCount}/${attachments.length} files (${fileProgressPct}%)`)}</strong>
      {allFilesRead&&<span style={{fontSize:12,fontWeight:600,color:'var(--accent)'}}>{t('✓ Đã đọc đủ tất cả file','✓ 已读完所有文件','✓ All files read')}</span>}
     </div>
     <div className="reader-progress-track" style={{marginBottom:10}}>
      <div className="reader-progress-fill" style={{width:`${fileProgressPct}%`}}/>
     </div>
     <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
      {attachments.map((att,idx)=>{
       const isDone=completed||!!readMap[att.id];
       const isActive=idx===activeAttachIdx;
       return <button key={att.id} type="button" className="secondary small" onClick={()=>setActiveAttachIdx(idx)} style={{padding:'5px 10px',fontSize:12,borderRadius:8,borderColor:isActive?'var(--accent)':'var(--line)',background:isActive?'var(--selected)':isDone?'var(--success-bg)':'var(--lr-surface)',color:isActive||isDone?'var(--accent)':'var(--ink)',fontWeight:isActive?700:500}}>
        {isDone?'✓ ':''}{idx+1}. {att.name.length>28?att.name.slice(0,26)+'…':att.name}
       </button>;
      })}
     </div>
    </div>}

    {/* Embedded Document / PDF / Slide / Image / Video Viewer */}
    {activeAttachment&&<div className="reader-embed-frame">
     <div className="reader-embed-bar" style={{flexWrap:'wrap'}}>
      <div style={{display:'flex',alignItems:'center',gap:8,minWidth:0,flex:1}}>
       {attachments.length>1&&<span style={{fontSize:11.5,fontWeight:700,padding:'2px 7px',borderRadius:999,background:'var(--selected)',color:'var(--accent)',flexShrink:0}}>{activeAttachIdx+1}/{attachments.length}</span>}
       <strong style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{activeAttachment.name}</strong>
       {activeAttachment.sizeLabel&&<span className="meta" style={{fontSize:12,flexShrink:0}}>({activeAttachment.sizeLabel})</span>}
      </div>
      <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
       <button type="button" className={activeIsRead?'secondary small':'small'} onClick={()=>toggleFileRead(activeAttachment.id)} style={{padding:'5px 10px',fontSize:12}}>
        {activeIsRead?t('✓ Đã đọc xong file này','✓ 已读完此文件','✓ File read'):t('Đánh dấu đã đọc file này','标记已读此文件','Mark file read')}
       </button>
       {activeAttachIdx<attachments.length-1&&<button type="button" className="secondary small" onClick={()=>{toggleFileRead(activeAttachment.id,true);setActiveAttachIdx(i=>Math.min(attachments.length-1,i+1))}} style={{padding:'5px 10px',fontSize:12}}>
        {t('File tiếp theo →','下一份 →','Next file →')}
       </button>}
       {activeAttachment.kind==='image'&&<>
        <button type="button" className="secondary small" onClick={()=>setZoom(z=>Math.max(60,z-15))}>−</button>
        <span className="meta" style={{fontSize:12}}>{zoom}%</span>
        <button type="button" className="secondary small" onClick={()=>setZoom(z=>Math.min(180,z+15))}>+</button>
       </>}
       <a className="secondary small" style={{padding:'5px 9px',borderRadius:8,textDecoration:'none',fontSize:12,border:'1px solid var(--line)',color:'var(--ink)'}} href={activeInlineUrl} target="_blank" rel="noreferrer">{t('Mở tab mới','新标签打开','New tab')} ↗</a>
       <a className="secondary small" style={{padding:'5px 9px',borderRadius:8,textDecoration:'none',fontSize:12,border:'1px solid var(--line)',color:'var(--ink)'}} href={activeDownloadUrl} target="_blank" rel="noreferrer">{t('Tải về','下载','Download')} ↓</a>
      </div>
     </div>

     {activeAttachment.kind==='pdf'?(
      pdfLoading
       ?<div style={{height:420,display:'flex',alignItems:'center',justifyContent:'center',color:'var(--muted)',fontSize:14}}>{t('Đang tải nội dung PDF…','正在加载PDF内容…','Loading PDF document…')}</div>
       :pdfError
       ?<div style={{padding:28,textAlign:'center'}}>
        <p style={{margin:'0 0 12px',color:'var(--muted)',fontSize:14}}>{pdfError}</p>
        <a href={activeInlineUrl} target="_blank" rel="noreferrer" style={{display:'inline-block',padding:'8px 14px',borderRadius:8,background:'var(--accent)',color:'#fff',textDecoration:'none',fontWeight:600,fontSize:13}}>{t('Mở PDF trong tab mới ↗','在新标签页打开PDF ↗','Open PDF in new tab ↗')}</a>
       </div>
       :pdfBlobUrl
       ?<iframe title={activeAttachment.name} src={`${pdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`} style={{width:'100%',height:680,border:0,display:'block',background:'#525659'}}/>
       :<div style={{height:240,display:'flex',alignItems:'center',justifyContent:'center',color:'var(--muted)',fontSize:13.5}}>{t('Không có nội dung PDF để hiển thị.','暂无PDF内容。','No PDF content to display.')}</div>
     ):activeAttachment.kind==='image'?(
      <div style={{padding:16,textAlign:'center',overflow:'auto',maxHeight:600}}><img src={activeInlineUrl} alt={activeAttachment.name} style={{maxWidth:`${zoom}%`,borderRadius:8}}/></div>
     ):activeAttachment.kind==='video'?(
      <video controls style={{width:'100%',maxHeight:520,display:'block',background:'#000'}} src={activeInlineUrl}/>
     ):activeAttachment.kind==='audio'?(
      <div style={{padding:20}}><audio controls style={{width:'100%'}} src={activeInlineUrl}/></div>
     ):(
      <div style={{padding:24,textAlign:'center'}}>
       <p className="meta" style={{margin:'0 0 12px',fontSize:13.5}}>{t('Định dạng file này không hỗ trợ xem trực tiếp trên trình duyệt. Hãy tải về để xem.','此文件格式不支持浏览器直接预览，请下载查看。','This file format cannot be previewed inline. Please download to view.')}</p>
       <a href={activeDownloadUrl} target="_blank" rel="noreferrer" style={{display:'inline-block',padding:'8px 14px',borderRadius:8,background:'var(--accent)',color:'#fff',textDecoration:'none',fontWeight:600,fontSize:13}}>{t('Tải file về máy ↓','下载文件 ↓','Download file ↓')}</a>
      </div>
     )}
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
     <button type="button" className="secondary" onClick={onOpenJournal}>{t('Nhật ký & minh chứng →','日志与实操证明 →','Journal & evidence →')}</button>
     {onToggleComplete&&<button type="button" onClick={()=>onToggleComplete(!completed)}>
      {completed?t('✓ Đã hoàn thành bài học','✓ 已完成课程','✓ Lesson completed'):allFilesRead?t('✓ Đã đọc hết file — Hoàn thành bài học','✓ 已读完文件 — 完成课程','✓ All files read — Mark complete'):t('Đánh dấu đã học xong','标记已完成','Mark as completed')}
     </button>}
    </div>}
   </div>

   {/* Right Panel: Learning Takeaways (Default) & Tasks Checklist */}
   <div className="card reader-aside" style={{padding:16,position:'sticky',top:16,minWidth:0}}>
    <div className="reader-tabs" role="tablist">
     <button type="button" role="tab" aria-selected={rightTab==='notes'} className={`reader-tab tab-btn${rightTab==='notes'?' active':''}`} onClick={()=>setRightTab('notes')}>
      {t('Đã học được gì','学习收获','Takeaways')}
     </button>
     <button type="button" role="tab" aria-selected={rightTab==='tasks'} className={`reader-tab tab-btn${rightTab==='tasks'?' active':''}`} onClick={()=>setRightTab('tasks')}>
      {t(`Nhiệm vụ (${doneChecks}/${taskItems.length})`,`任务 (${doneChecks}/${taskItems.length})`,`Tasks (${doneChecks}/${taskItems.length})`)}
     </button>
    </div>

    {rightTab==='notes'?<div>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:6,marginBottom:6}}>
      <strong style={{fontSize:13.5}}>{t('Ghi nhận nội dung đã học','记录学习收获','Learning takeaways')}</strong>
      {learnerName&&<span style={{fontSize:11.5,color:'var(--accent)',fontWeight:600}}>{learnerName}</span>}
     </div>

     {canEditNote&&onSaveNote?<>
      <p className="meta" style={{fontSize:12.5,margin:'0 0 10px',lineHeight:1.45}}>
       {t('Tóm tắt kiến thức chính bạn vừa học từ tài liệu để Leader / Trainer nắm tiến độ và giải đáp nếu còn vướng mắc.','总结你从本课学到的核心要点及疑问，便于导师/店长跟进。','Summarize key takeaways from this lesson so your Leader/Trainer can review your progress.')}
      </p>
      <div style={{display:'flex',flexWrap:'wrap',gap:5,marginBottom:8}}>
       <button type="button" className="secondary small" style={{padding:'3px 8px',fontSize:11.5}} onClick={()=>insertPrompt(t('• Kiến thức chính đã nắm:','• 掌握的核心知识：','• Key takeaways:'))}>+ {t('Kiến thức chính','核心知识','Key point')}</button>
       <button type="button" className="secondary small" style={{padding:'3px 8px',fontSize:11.5}} onClick={()=>insertPrompt(t('• Áp dụng thực tế tại TTBH:','• 门店实操应用：','• Practical application:'))}>+ {t('Áp dụng thực tế','实操应用','Application')}</button>
       <button type="button" className="secondary small" style={{padding:'3px 8px',fontSize:11.5}} onClick={()=>insertPrompt(t('• Câu hỏi cho Leader/Trainer:','• 需请教导师的问题：','• Question for Leader:'))}>+ {t('Câu hỏi','疑问','Question')}</button>
      </div>
      <textarea
       className="fieldinput"
       rows={10}
       style={{width:'100%',padding:11,fontSize:13.5,lineHeight:1.55,marginBottom:8,resize:'vertical'}}
       value={noteText}
       onChange={e=>{setNoteText(e.target.value);setJustSaved(false)}}
       placeholder={t('Ví dụ:\n• Đã nắm quy trình kiểm tra IMEI/SN trên GKM\n• Lưu ý 6S & chống tĩnh điện ESD khi mở máy\n• Chưa rõ bước kiểm tra bảo hành pin...','例如：\n• 已掌握GKM查询IMEI/SN流程\n• 拆机前注意ESD防静电规范…','Example:\n• Understood GKM IMEI/SN check flow\n• ESD precautions before disassembly…')}
      />
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',fontSize:12,marginBottom:10,color:'var(--muted)'}}>
       <span>{noteDirty?t('● Có thay đổi chưa lưu','● 有未保存修改','● Unsaved changes'):justSaved?t('✓ Đã lưu ghi nhận','✓ 已保存','✓ Saved'):noteUpdated?`${t('Cập nhật:','更新：','Updated:')} ${noteUpdated}`:''}</span>
       <span>{noteText.length}/4000</span>
      </div>
      <button type="button" style={{width:'100%',padding:'10px 14px'}} disabled={savingNote||(!noteDirty&&!!note)} onClick={handleSaveNote}>
       {savingNote?t('Đang lưu…','正在保存…','Saving…'):t('Lưu ghi nhận học tập','保存学习收获','Save learning note')}
      </button>
     </>:<div>
      <p className="meta" style={{fontSize:12.5,margin:'0 0 10px',lineHeight:1.45}}>
       {t('Nội dung ghi nhận của học viên sau khi đọc tài liệu bài này.','学员阅读本课资料后记录的学习收获。','Takeaways recorded by the trainee for this lesson.')}
      </p>
      {noteText.trim()?<div style={{padding:12,borderRadius:10,border:'1px solid var(--line)',background:'var(--lr-subtle)',fontSize:13.5,lineHeight:1.6,whiteSpace:'pre-wrap'}}>
       {noteText}
       {noteUpdated&&<div className="meta" style={{fontSize:11.5,marginTop:10,borderTop:'1px solid var(--line)',paddingTop:6}}>{t('Cập nhật lúc:','更新时间：','Updated:')} {noteUpdated}</div>}
      </div>:<div style={{padding:14,borderRadius:10,border:'1px dashed var(--line)',color:'var(--muted)',fontSize:13,textAlign:'center'}}>
       {t('Học viên chưa ghi nhận nội dung đã học cho bài này.','学员尚未填写本课学习收获。','No learning takeaways recorded yet.')}
      </div>}
     </div>}
    </div>:<div>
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
    </div>}
   </div>
  </div>
 </div>;
}
