'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  QuizAttemptItem,
  QuizQuestionItem,
  SubjectQuizPanel,
  SubjectStepper,
  groupQuestionsByAttachment,
  shortSubjectName,
} from './subject-quiz';

export interface LessonAttachment {
  id: string; name: string; url: string; downloadUrl?: string;
  kind?: 'pdf' | 'image' | 'video' | 'audio' | 'file'; sizeLabel?: string;
}
export interface LessonOutlineItem { id: string; dayLabel: string; title: string; done?: boolean; }
export interface LessonReaderProps {
  lang: number; viewerId?: string; learnerName?: string; canEditNote?: boolean;
  canTakeQuiz?: boolean; noteUpdated?: string; passScore?: number;
  lesson: {
    id: string; dayLabel?: string; title: string; subtitle?: string; summary?: string;
    traineeTask?: string; trainerGuide?: string; resources?: string; evidence?: string;
    callout?: string; originalRef?: string; sections?: Array<{ heading: string; bullets: string[] }>;
    attachments?: LessonAttachment[];
  };
  outline?: LessonOutlineItem[]; questions?: QuizQuestionItem[]; quizHistory?: QuizAttemptItem[];
  completed?: boolean; note?: string; savingNote?: boolean; canUploadMaterial?: boolean;
  onSelectLesson?: (id: string) => void; onToggleComplete?: (done: boolean) => void;
  onSaveNote?: (noteText: string) => void; onSubmitQuiz?: (answers: Record<string, number>) => Promise<any> | any;
  onOpenJournal?: () => void; onUploadMaterial?: (file: File) => void;
}

const addParam = (url: string, p: string) => url + (url.includes('?') ? '&' : '?') + p;

export function LessonReader({
  lang, viewerId = 'self', learnerName = '', canEditNote = true, canTakeQuiz = false,
  noteUpdated = '', passScore = 80, lesson, outline = [], questions = [], quizHistory = [],
  completed = false, note = '', savingNote = false, canUploadMaterial = false,
  onSelectLesson, onToggleComplete, onSaveNote, onSubmitQuiz, onOpenJournal, onUploadMaterial,
}: LessonReaderProps) {
  const t = (v: string, c: string, e: string) => [v, c, e][lang] || v;
  const [fontSize, setFontSize] = useState(15);
  const [focusMode, setFocusMode] = useState(false);
  const [centerMode, setCenterMode] = useState<'read' | 'test'>('read');
  const [rightTab, setRightTab] = useState<'notes' | 'tasks'>('notes');
  const [noteText, setNoteText] = useState(note);
  const [activeAttachIdx, setActiveAttachIdx] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [dark, setDark] = useState(false);
  const [checks, setChecks] = useState<Record<number, boolean>>({});
  const [readMap, setReadMap] = useState<Record<string, boolean>>({});
  const [localScores, setLocalScores] = useState<Record<string, Array<{ score: number; correct: number; total: number; at: string }>>>({});
  const [pdfBlobUrl, setPdfBlobUrl] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  const storageKey = `oppo_read_files_v1:${viewerId}:${lesson.id}`;
  const quizStorageKey = `oppo_quiz_subs_v1:${viewerId}:${lesson.id}`;
  const attachments = lesson.attachments || [];
  const activeAttachment = attachments[activeAttachIdx] || null;
  const activeSubjectKey = activeAttachment?.id || 'course';

  useEffect(() => { setNoteText(note || ''); setJustSaved(false); }, [note, lesson.id]);
  useEffect(() => {
    setActiveAttachIdx(0); setCenterMode('read'); setZoom(100); setChecks({});
    try { const raw = localStorage.getItem(storageKey); setReadMap(raw ? JSON.parse(raw) : {}); } catch { setReadMap({}); }
    try { const rawQ = localStorage.getItem(quizStorageKey); setLocalScores(rawQ ? JSON.parse(rawQ) : {}); } catch { setLocalScores({}); }
  }, [lesson.id, storageKey, quizStorageKey]);
  useEffect(() => { if (typeof document !== 'undefined') setDark(document.documentElement.getAttribute('data-theme') === 'dark'); }, []);

  useEffect(() => {
    let cancelled = false, objectUrl = '';
    setPdfError(''); setPdfBlobUrl('');
    if (!activeAttachment || activeAttachment.kind !== 'pdf') { setPdfLoading(false); return; }
    if (!activeAttachment.url.startsWith('/')) { setPdfLoading(false); setPdfBlobUrl(activeAttachment.url); return; }
    setPdfLoading(true);
    fetch(addParam(activeAttachment.url, 'inline=1'), { credentials: 'include' })
      .then(async res => {
        if (!res.ok) throw Error('HTTP_' + res.status);
        const buf = await res.arrayBuffer();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(new Blob([buf], { type: 'application/pdf' }));
        setPdfBlobUrl(objectUrl);
      })
      .catch(() => { if (!cancelled) setPdfError(t('Không thể hiển thị trực tiếp PDF. Bấm "Mở tab mới" ở góc trên để xem.', '无法直接预览PDF，请点击“新标签打开”。', 'Could not render PDF inline. Click "New tab".')); })
      .finally(() => { if (!cancelled) setPdfLoading(false); });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [activeAttachment?.id, activeAttachment?.url, activeAttachment?.kind]);

  const { parsed, map: questionsMap } = useMemo(() => groupQuestionsByAttachment(questions, attachments), [questions, attachments]);
  const activeQuestions = questionsMap[activeSubjectKey] || [];

  function bestScoreOf(subKey: string): number | null {
    const scores = (localScores[subKey] || []).map(x => x.score);
    if (!parsed.some(q => !!q.subjectTag)) {
      for (const h of quizHistory) if (typeof h.score === 'number') scores.push(h.score);
    }
    return scores.length ? Math.max(...scores) : null;
  }

  function recordLocalAttempt(subKey: string, attempt: { score: number; correct: number; total: number; at: string }) {
    setLocalScores(prev => {
      const next = { ...prev, [subKey]: [attempt, ...(prev[subKey] || [])].slice(0, 10) };
      try { localStorage.setItem(quizStorageKey, JSON.stringify(next)); } catch {}
      return next;
    });
    if (activeAttachment) toggleFileRead(activeAttachment.id, true);
  }

  function toggleTheme() {
    const next = !dark; setDark(next);
    if (typeof document !== 'undefined') {
      if (next) document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
    }
    try { localStorage.setItem('oppo_softui_theme', next ? 'dark' : 'light'); } catch {}
  }

  function toggleFileRead(fileId: string, force?: boolean) {
    setReadMap(prev => {
      const next = { ...prev, [fileId]: force !== undefined ? force : !prev[fileId] };
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  const readFilesCount = useMemo(() => attachments.filter(a => completed || readMap[a.id]).length, [attachments, readMap, completed]);
  const allFilesRead = attachments.length > 0 && readFilesCount === attachments.length;
  const courseProgressPct = useMemo(() => !outline.length ? (completed ? 100 : 0) : Math.round((outline.filter(x => x.done || (x.id === lesson.id && completed)).length / outline.length) * 100), [outline, lesson.id, completed]);
  const taskItems = useMemo(() => [lesson.traineeTask, lesson.evidence, lesson.resources].filter(Boolean) as string[], [lesson.traineeTask, lesson.evidence, lesson.resources]);
  const doneChecks = taskItems.filter((_, i) => checks[i]).length;
  const noteDirty = noteText !== (note || '');
  const insertPrompt = (p: string) => { setNoteText(prev => { const b = prev.trimEnd(); return (b ? b + '\n' : '') + p + ' '; }); setJustSaved(false); };
  const handleSaveNote = async () => { if (!onSaveNote) return; await onSaveNote(noteText); setJustSaved(true); };

  const activeInlineUrl = activeAttachment ? (activeAttachment.url.startsWith('/') ? addParam(activeAttachment.url, 'inline=1') : activeAttachment.url) : '';
  const activeDownloadUrl = activeAttachment ? (activeAttachment.downloadUrl || (activeAttachment.url.startsWith('/') ? addParam(activeAttachment.url, 'download=1') : activeAttachment.url)) : '';
  const activeIsRead = activeAttachment ? (completed || !!readMap[activeAttachment.id]) : false;

  return <div className="soft-reader-root">
    <div className="reader-toolbar">
      <div className="reader-toolbar-group">
        {lesson.dayLabel && <span className="badge" style={{ background: 'var(--selected)', color: 'var(--accent)', padding: '5px 10px', borderRadius: 999, fontWeight: 700, fontSize: 12 }}>{lesson.dayLabel}</span>}
        <strong style={{ fontSize: 14 }}>{lesson.title}</strong>
        {attachments.length > 0 && <span className="badge" style={{ background: allFilesRead ? 'var(--success-bg)' : 'var(--hover)', color: allFilesRead ? 'var(--success-ink)' : 'var(--muted)', padding: '4px 9px', borderRadius: 999, fontSize: 12, fontWeight: 600 }}>{t(`Tài liệu: ${readFilesCount}/${attachments.length} môn`, `资料：${readFilesCount}/${attachments.length}`, `Modules: ${readFilesCount}/${attachments.length}`)}</span>}
      </div>
      <div className="reader-toolbar-group">
        <button type="button" className="secondary small btn-soft" onClick={() => setFontSize(s => Math.max(13, s - 1))}>A−</button>
        <button type="button" className="secondary small btn-soft" onClick={() => setFontSize(s => Math.min(20, s + 1))}>A+</button>
        <button type="button" className="secondary small btn-soft" aria-pressed={focusMode} onClick={() => setFocusMode(f => !f)}>{focusMode ? t('Hiện 3 cột', '显示三栏', 'Show 3 cols') : t('Tập trung', '专注模式', 'Focus')}</button>
        <button type="button" className="secondary small btn-soft" onClick={toggleTheme}>{dark ? t('Sáng', '浅色', 'Light') : t('Tối', '深色', 'Dark')}</button>
        {onToggleComplete && <button type="button" className="small" onClick={() => onToggleComplete(!completed)}>{completed ? t('✓ Đã hoàn thành khóa', '✓ 已完成课程', '✓ Completed') : t('Hoàn thành khóa học', '完成课程', 'Mark complete')}</button>}
      </div>
    </div>

    <SubjectStepper lang={lang} attachments={attachments} activeIdx={activeAttachIdx} readMap={readMap} completed={completed} questionsMap={questionsMap} bestScoreOf={bestScoreOf} passScore={passScore} onSelect={(idx: number) => { setActiveAttachIdx(idx); setCenterMode('read'); }} />

    <div className={`reader-shell${focusMode ? ' focus-mode' : ''}`}>
      <div className="card reader-sidebar" style={{ padding: 16, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h4 style={{ margin: 0, fontSize: 13.5 }}>{t('Lộ trình các khóa', '课程目录', 'Course outline')}</h4>
          <span className="meta" style={{ fontSize: 12, fontWeight: 600 }}>{courseProgressPct}%</span>
        </div>
        <div className="reader-progress-track" style={{ marginBottom: 10 }}><div className="reader-progress-fill" style={{ width: `${courseProgressPct}%` }} /></div>
        {outline.length > 0 ? <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 540, overflowY: 'auto' }}>
          {outline.map(item => <button key={item.id} type="button" className={`reader-nav-item soft-nav-item${item.id === lesson.id ? ' active' : ''}`} onClick={() => onSelectLesson?.(item.id)}>
            <span style={{ fontSize: 12 }}>{item.done ? '✓' : '•'}</span>
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.dayLabel ? `${item.dayLabel}: ` : ''}{item.title}</span>
          </button>)}
        </div> : <p className="meta" style={{ fontSize: 12.5, margin: 0 }}>{lesson.dayLabel || 'Bài đang học'}</p>}
        {canUploadMaterial && onUploadMaterial && <div style={{ borderTop: '1px solid var(--line)', marginTop: 12, paddingTop: 12 }}>
          <label className="secondary small btn-soft" style={{ display: 'inline-block', padding: '5px 10px', fontSize: 12, cursor: 'pointer', borderRadius: 8 }}>+ {t('Tải thêm file tài liệu', '上传资料', 'Upload file')}<input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.mp4" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) onUploadMaterial(f); }} /></label>
        </div>}
      </div>

      <div className="card reader-canvas" style={{ fontSize, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid var(--line)' }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: Math.round(fontSize * 1.35), lineHeight: 1.3 }}>{activeAttachment ? `${t('Môn', '科目', 'Module')} ${activeAttachIdx + 1}: ${shortSubjectName(activeAttachment.name)}` : lesson.title}</h2>
            {lesson.subtitle && <p className="meta" style={{ margin: 0, fontSize: 12.5 }}>{lesson.subtitle}</p>}
          </div>
          <div style={{ display: 'flex', gap: 6, background: 'var(--hover)', padding: 4, borderRadius: 10 }}>
            <button type="button" className={centerMode === 'read' ? 'small' : 'secondary small'} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => setCenterMode('read')}>{t('1. Đọc tài liệu', '1. 阅读资料', '1. Read')}</button>
            <button type="button" className={centerMode === 'test' ? 'small' : 'secondary small'} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => setCenterMode('test')}>{t(`2. Bài test (${activeQuestions.length} câu)`, `2. 测试 (${activeQuestions.length}题)`, `2. Quiz (${activeQuestions.length})`)}</button>
          </div>
        </div>

        {centerMode === 'read' ? <>
          {activeAttachment && <div className="reader-embed-frame">
            <div className="reader-embed-bar" style={{ flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                {attachments.length > 1 && <span style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: 'var(--selected)', color: 'var(--accent)', flexShrink: 0 }}>{activeAttachIdx + 1}/{attachments.length}</span>}
                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeAttachment.name}</strong>
                {activeAttachment.sizeLabel && <span className="meta" style={{ fontSize: 12, flexShrink: 0 }}>({activeAttachment.sizeLabel})</span>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {activeAttachment.kind === 'image' && <><button type="button" className="secondary small" onClick={() => setZoom(z => Math.max(60, z - 15))}>−</button><span className="meta" style={{ fontSize: 12 }}>{zoom}%</span><button type="button" className="secondary small" onClick={() => setZoom(z => Math.min(180, z + 15))}>+</button></>}
                <a className="secondary small" style={{ padding: '5px 9px', borderRadius: 8, textDecoration: 'none', fontSize: 12, border: '1px solid var(--line)', color: 'var(--ink)' }} href={activeInlineUrl} target="_blank" rel="noreferrer">{t('Mở tab mới', '新标签打开', 'New tab')} ↗</a>
                <a className="secondary small" style={{ padding: '5px 9px', borderRadius: 8, textDecoration: 'none', fontSize: 12, border: '1px solid var(--line)', color: 'var(--ink)' }} href={activeDownloadUrl} target="_blank" rel="noreferrer">{t('Tải về', '下载', 'Download')} ↓</a>
              </div>
            </div>
            {activeAttachment.kind === 'pdf' ? (
              pdfLoading ? <div style={{ height: 420, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 14 }}>{t('Đang tải nội dung PDF…', '正在加载PDF…', 'Loading PDF…')}</div>
              : pdfError ? <div style={{ padding: 28, textAlign: 'center' }}><p style={{ margin: '0 0 12px', color: 'var(--muted)', fontSize: 14 }}>{pdfError}</p><a href={activeInlineUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-block', padding: '8px 14px', borderRadius: 8, background: 'var(--accent)', color: '#fff', textDecoration: 'none', fontWeight: 600, fontSize: 13 }}>{t('Mở PDF trong tab mới ↗', '新标签打开PDF ↗', 'Open PDF in new tab ↗')}</a></div>
              : pdfBlobUrl ? <iframe title={activeAttachment.name} src={`${pdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`} style={{ width: '100%', height: 680, border: 0, display: 'block', background: '#525659' }} />
              : <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 13.5 }}>{t('Không có nội dung PDF.', '暂无PDF内容。', 'No PDF content.')}</div>
            ) : activeAttachment.kind === 'image' ? <div style={{ padding: 16, textAlign: 'center', overflow: 'auto', maxHeight: 600 }}><img src={activeInlineUrl} alt={activeAttachment.name} style={{ maxWidth: `${zoom}%`, borderRadius: 8 }} /></div>
            : activeAttachment.kind === 'video' ? <video controls style={{ width: '100%', maxHeight: 520, display: 'block', background: '#000' }} src={activeInlineUrl} />
            : activeAttachment.kind === 'audio' ? <div style={{ padding: 20 }}><audio controls style={{ width: '100%' }} src={activeInlineUrl} /></div>
            : <div style={{ padding: 24, textAlign: 'center' }}><p className="meta" style={{ margin: '0 0 12px', fontSize: 13.5 }}>{t('Định dạng file này không hỗ trợ xem trực tiếp. Hãy tải về để xem.', '请下载查看。', 'Please download to view.')}</p><a href={activeDownloadUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-block', padding: '8px 14px', borderRadius: 8, background: 'var(--accent)', color: '#fff', textDecoration: 'none', fontWeight: 600, fontSize: 13 }}>{t('Tải file về máy ↓', '下载文件 ↓', 'Download ↓')}</a></div>}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: '12px 14px', borderTop: '1px solid var(--line)', background: 'var(--lr-surface)' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13.5, fontWeight: 600 }}>
                <input type="checkbox" checked={activeIsRead} onChange={() => toggleFileRead(activeAttachment.id)} />
                <span>{t('Tôi đã đọc xong tài liệu môn này', '我已读完本科目资料', 'Finished reading this module')}</span>
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {activeQuestions.length > 0 && <button type="button" onClick={() => { toggleFileRead(activeAttachment.id, true); setCenterMode('test'); }}>{t(`Làm bài test Môn ${activeAttachIdx + 1} (${activeQuestions.length} câu) →`, `进入科目 ${activeAttachIdx + 1} 测试 →`, `Take Quiz (${activeQuestions.length}) →`)}</button>}
                {activeAttachIdx < attachments.length - 1 && <button type="button" className="secondary" onClick={() => { toggleFileRead(activeAttachment.id, true); setActiveAttachIdx(i => Math.min(attachments.length - 1, i + 1)); }}>{t('Sang Môn tiếp theo →', '下一科目 →', 'Next module →')}</button>}
              </div>
            </div>
          </div>}
          {lesson.summary && <p style={{ marginTop: 0 }}>{lesson.summary}</p>}
          {lesson.trainerGuide && <section style={{ marginTop: 18 }}><h3 style={{ margin: '0 0 6px', fontSize: Math.round(fontSize * 1.08) }}>{t('Hướng dẫn & kiểm tra của Trainer / Leader', 'Trainer / Leader 指导与考核', 'Trainer / Leader guidance')}</h3><p style={{ margin: 0 }}>{lesson.trainerGuide}</p></section>}
          <div className="reader-callout"><strong>{t('Lưu ý kỹ thuật:', '技术提示：', 'Technical note:')}</strong> {lesson.callout || t('Luôn đối chiếu đúng model máy, IMEI/SN trên hệ thống GKM và tuân thủ quy trình bảo mật ESD trước khi thao tác thực hành.', '实操前请核对机型、IMEI/SN并遵守ESD规范。', 'Always verify model & IMEI/SN in GKM and follow ESD safety guidelines.')}</div>
          {lesson.originalRef && <details style={{ marginTop: 14 }}><summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>{t('Nguồn tham chiếu gốc (tiếng Trung)', '原始参考资料（中文）', 'Original reference (CN)')}</summary><p className="meta" style={{ marginTop: 8, whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{lesson.originalRef}</p></details>}
          {onOpenJournal && <div style={{ marginTop: 22, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="secondary" onClick={onOpenJournal}>{t('Nhật ký & minh chứng →', '日志与实操证明 →', 'Journal & evidence →')}</button>
            {onToggleComplete && <button type="button" onClick={() => onToggleComplete(!completed)}>{completed ? t('✓ Đã hoàn thành khóa học', '✓ 已完成课程', '✓ Course completed') : allFilesRead ? t('✓ Đã đọc hết các môn — Hoàn thành khóa', '✓ 完成课程', '✓ Mark complete') : t('Đánh dấu đã học xong', '标记已完成', 'Mark complete')}</button>}
          </div>}
        </> : (
          <SubjectQuizPanel key={activeSubjectKey} lang={lang} subjectKey={activeSubjectKey} subjectTitle={activeAttachment ? t(`Bài test sau buổi học — Môn ${activeAttachIdx + 1}: ${shortSubjectName(activeAttachment.name)}`, `课后测试 — 科目 ${activeAttachIdx + 1}`, `Quiz — Module ${activeAttachIdx + 1}`) : t('Bài test kiến thức khóa học', '课程知识测试', 'Course quiz')} subjectIdx={activeAttachIdx} totalSubjects={attachments.length || 1} questions={activeQuestions} quizHistory={quizHistory} localAttempts={localScores[activeSubjectKey] || []} canTakeQuiz={canTakeQuiz} passScore={passScore} onSubmitQuiz={onSubmitQuiz} onRecordLocal={recordLocalAttempt} onBackToRead={() => setCenterMode('read')} onNextSubject={() => { setActiveAttachIdx(i => Math.min(attachments.length - 1, i + 1)); setCenterMode('read'); }} />
        )}
      </div>

      <div className="card reader-aside" style={{ padding: 16, position: 'sticky', top: 16, minWidth: 0 }}>
        <div className="reader-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={rightTab === 'notes'} className={`reader-tab tab-btn${rightTab === 'notes' ? ' active' : ''}`} onClick={() => setRightTab('notes')}>{t('Đã học được gì', '学习收获', 'Takeaways')}</button>
          <button type="button" role="tab" aria-selected={rightTab === 'tasks'} className={`reader-tab tab-btn${rightTab === 'tasks' ? ' active' : ''}`} onClick={() => setRightTab('tasks')}>{t(`Nhiệm vụ (${doneChecks}/${taskItems.length})`, `任务 (${doneChecks}/${taskItems.length})`, `Tasks (${doneChecks}/${taskItems.length})`)}</button>
        </div>
        {rightTab === 'notes' ? <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <strong style={{ fontSize: 13.5 }}>{t('Ghi nhận nội dung đã học', '记录学习收获', 'Learning takeaways')}</strong>
            {learnerName && <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>{learnerName}</span>}
          </div>
          {canEditNote && onSaveNote ? <>
            <p className="meta" style={{ fontSize: 12.5, margin: '0 0 10px', lineHeight: 1.45 }}>{t('Tóm tắt kiến thức chính bạn vừa học từ tài liệu để Leader / Trainer nắm tiến độ và giải đáp nếu còn vướng mắc.', '总结本课核心要点，便于导师/店长跟进。', 'Summarize key takeaways for your Leader/Trainer.')}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
              <button type="button" className="secondary small" style={{ padding: '3px 8px', fontSize: 11.5 }} onClick={() => insertPrompt(t('• Kiến thức chính đã nắm:', '• 核心知识：', '• Key takeaways:'))}>+ {t('Kiến thức chính', '核心知识', 'Key point')}</button>
              <button type="button" className="secondary small" style={{ padding: '3px 8px', fontSize: 11.5 }} onClick={() => insertPrompt(t('• Áp dụng thực tế tại TTBH:', '• 实操应用：', '• Application:'))}>+ {t('Áp dụng thực tế', '实操应用', 'Application')}</button>
              <button type="button" className="secondary small" style={{ padding: '3px 8px', fontSize: 11.5 }} onClick={() => insertPrompt(t('• Câu hỏi cho Leader/Trainer:', '• 疑问：', '• Question:'))}>+ {t('Câu hỏi', '疑问', 'Question')}</button>
            </div>
            <textarea className="fieldinput" rows={10} style={{ width: '100%', padding: 11, fontSize: 13.5, lineHeight: 1.55, marginBottom: 8, resize: 'vertical' }} value={noteText} onChange={e => { setNoteText(e.target.value); setJustSaved(false); }} placeholder={t('Ví dụ:\n• Đã nắm quy trình kiểm tra IMEI/SN trên GKM\n• Lưu ý 6S & chống tĩnh điện ESD...', '例如：\n• 已掌握GKM流程…', 'Example:\n• Understood GKM flow…')} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, marginBottom: 10, color: 'var(--muted)' }}>
              <span>{noteDirty ? t('● Có thay đổi chưa lưu', '● 未保存', '● Unsaved') : justSaved ? t('✓ Đã lưu ghi nhận', '✓ 已保存', '✓ Saved') : noteUpdated ? `${t('Cập nhật:', '更新：', 'Updated:')} ${noteUpdated}` : ''}</span>
              <span>{noteText.length}/4000</span>
            </div>
            <button type="button" style={{ width: '100%', padding: '10px 14px' }} disabled={savingNote || (!noteDirty && !!note)} onClick={handleSaveNote}>{savingNote ? t('Đang lưu…', '保存中…', 'Saving…') : t('Lưu ghi nhận học tập', '保存学习收获', 'Save note')}</button>
          </> : <div>
            <p className="meta" style={{ fontSize: 12.5, margin: '0 0 10px', lineHeight: 1.45 }}>{t('Nội dung ghi nhận của học viên sau khi đọc tài liệu bài này.', '学员本课学习收获。', 'Trainee takeaways for this lesson.')}</p>
            {noteText.trim() ? <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--lr-subtle)', fontSize: 13.5, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{noteText}{noteUpdated && <div className="meta" style={{ fontSize: 11.5, marginTop: 10, borderTop: '1px solid var(--line)', paddingTop: 6 }}>{t('Cập nhật lúc:', '更新时间：', 'Updated:')} {noteUpdated}</div>}</div>
            : <div style={{ padding: 14, borderRadius: 10, border: '1px dashed var(--line)', color: 'var(--muted)', fontSize: 13, textAlign: 'center' }}>{t('Học viên chưa ghi nhận nội dung đã học cho bài này.', '学员尚未填写。', 'No takeaways recorded yet.')}</div>}
          </div>}
        </div> : <div>
          {taskItems.length > 0 ? <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
              {taskItems.map((item, i) => <label key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13.5, cursor: 'pointer', lineHeight: 1.45 }}>
                <input type="checkbox" checked={!!checks[i]} onChange={e => setChecks(prev => ({ ...prev, [i]: e.target.checked }))} style={{ marginTop: 3 }} />
                <span style={checks[i] ? { textDecoration: 'line-through', color: 'var(--muted)' } : undefined}>{item}</span>
              </label>)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>{t(`Hoàn thành ${doneChecks}/${taskItems.length}`, `已完成 ${doneChecks}/${taskItems.length}`, `Completed ${doneChecks}/${taskItems.length}`)}</div>
            <div className="reader-progress-track"><div className="reader-progress-fill" style={{ width: `${Math.round((doneChecks / taskItems.length) * 100)}%` }} /></div>
          </> : <p className="meta" style={{ fontSize: 13 }}>{t('Chưa có danh sách nhiệm vụ cho bài này.', '暂无任务项。', 'No tasks listed.')}</p>}
        </div>}
      </div>
    </div>
  </div>;
}
