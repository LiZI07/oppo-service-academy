'use client';
import React, { useMemo, useState } from 'react';
import { matchQuestionToSubject, parseSubjectTag } from './lib/question-excel';

export interface QuizQuestionItem {
  id: string;
  question: string;
  choices: string[];
  correct?: number;
}

export interface QuizAttemptItem {
  id: string;
  score: number;
  at: string;
  snapshot?: Array<{ id?: string; question: any; choices: any[]; correct: number; answer?: number }>;
}

export function shortSubjectName(fn: string) {
  return fn.replace(/\.[^.]+$/, '').replace(/^\d+\.\s*/, '').trim() || fn;
}

export function groupQuestionsByAttachment(
  questions: QuizQuestionItem[],
  attachments: Array<{ id: string; name: string }>
) {
  const parsed = (questions || []).map(q => {
    const { subject, cleanText } = parseSubjectTag(q.question);
    return { ...q, subjectTag: subject, cleanText };
  });
  const map: Record<string, typeof parsed> = {};
  if (!attachments.length) {
    map.course = parsed;
    return { parsed, map };
  }
  const hasAnyTagged = parsed.some(q => !!q.subjectTag);
  attachments.forEach((att, idx) => {
    map[att.id] = !hasAnyTagged
      ? parsed
      : parsed.filter(q => q.subjectTag && matchQuestionToSubject(q.subjectTag, att.name, idx));
  });
  return { parsed, map };
}

export function SubjectStepper({
  lang,
  attachments,
  activeIdx,
  readMap,
  completed,
  questionsMap,
  bestScoreOf,
  passScore = 80,
  onSelect,
}: any) {
  const t = (v: string, c: string, e: string) => [v, c, e][lang] || v;
  if (!attachments?.length) return null;
  const readCount = attachments.filter((a: any) => completed || readMap[a.id]).length;
  const pct = Math.round((readCount / attachments.length) * 100);

  return (
    <div className="card" style={{ padding: 14, marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>
          {t(
            `Lộ trình ${attachments.length} môn học trong khóa (Bấm từng môn để đọc PDF & làm bài test)`,
            `本课程共 ${attachments.length} 个科目`,
            `${attachments.length} modules in this course`
          )}
        </div>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent)' }}>
          {t(`Đã đọc ${readCount}/${attachments.length} (${pct}%)`, `已读 ${readCount}/${attachments.length} (${pct}%)`, `Read ${readCount}/${attachments.length} (${pct}%)`)}
        </span>
      </div>
      <div className="reader-progress-track" style={{ marginBottom: 10 }}>
        <div className="reader-progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
        {attachments.map((att: any, idx: number) => {
          const isRead = completed || !!readMap[att.id];
          const isActive = idx === activeIdx;
          const best = bestScoreOf(att.id);
          const qCount = (questionsMap[att.id] || []).length;
          const passed = best !== null && best >= passScore;
          return (
            <button
              key={att.id}
              type="button"
              onClick={() => onSelect(idx)}
              style={{
                textAlign: 'left',
                padding: '10px 12px',
                borderRadius: 10,
                border: isActive ? '2px solid var(--accent)' : '1px solid var(--line)',
                background: isActive ? 'var(--selected)' : 'var(--lr-surface)',
                color: 'var(--ink)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: isActive ? 'var(--accent)' : 'var(--muted)' }}>
                  {t(`MÔN ${idx + 1}`, `科目 ${idx + 1}`, `MODULE ${idx + 1}`)}
                </span>
                <span style={{ width: 20, height: 20, borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, background: passed || isRead ? 'var(--accent)' : 'var(--hover)', color: passed || isRead ? '#fff' : 'var(--muted)' }}>
                  {passed || isRead ? '✓' : idx + 1}
                </span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {shortSubjectName(att.name)}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, fontSize: 11 }}>
                <span style={{ padding: '2px 7px', borderRadius: 6, fontWeight: 600, background: isRead ? 'var(--success-bg)' : 'var(--hover)', color: isRead ? 'var(--success-ink)' : 'var(--muted)' }}>
                  {isRead ? t('✓ Đã đọc', '✓ 已读', '✓ Read') : t('Chưa đọc', '未读', 'Unread')}
                </span>
                {qCount > 0 && (
                  <span style={{ padding: '2px 7px', borderRadius: 6, fontWeight: 600, background: passed ? 'var(--success-bg)' : best !== null ? '#fef3c7' : 'var(--hover)', color: passed ? 'var(--success-ink)' : best !== null ? '#92400e' : 'var(--muted)' }}>
                    {best !== null ? `${passed ? '✓' : '↻'} Test: ${best}/100` : t(`Test (${qCount} câu)`, `测试 (${qCount}题)`, `Quiz (${qCount})`)}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SubjectQuizPanel({
  lang,
  subjectKey,
  subjectTitle,
  subjectIdx,
  totalSubjects,
  questions,
  quizHistory,
  localAttempts,
  canTakeQuiz,
  passScore = 80,
  onSubmitQuiz,
  onRecordLocal,
  onBackToRead,
  onNextSubject,
}: any) {
  const t = (v: string, c: string, e: string) => [v, c, e][lang] || v;
  const T = (a: any) => (Array.isArray(a) ? a[lang] || a[0] || '' : String(a ?? ''));
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  const snapshotCorrect = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of quizHistory || []) {
      for (const s of h.snapshot || []) {
        m.set(parseSubjectTag(T(s.question)).cleanText, s.correct);
      }
    }
    return m;
  }, [quizHistory, lang]);

  const answeredCount = (questions || []).filter((q: any) => answers[q.id] !== undefined).length;
  const latestLocal = (localAttempts || [])[0] || null;
  const latestServer = (quizHistory || [])[0] || null;

  async function submit() {
    if (!canTakeQuiz || !questions?.length || submitting) return;
    if (answeredCount < questions.length) {
      setNotice(t(`Bạn mới chọn ${answeredCount}/${questions.length} câu. Hãy chọn đủ trước khi nộp bài.`, `已选 ${answeredCount}/${questions.length} 题，请答完所有题目。`, `Answered ${answeredCount}/${questions.length}. Answer all before submitting.`));
      return;
    }
    setNotice('');
    setSubmitting(true);
    try {
      if (onSubmitQuiz) await onSubmitQuiz(answers);
      const known = questions.every((q: any) => typeof q.correct === 'number');
      if (known) {
        const correct = questions.filter((q: any) => answers[q.id] === q.correct).length;
        const score = Math.round((correct / questions.length) * 100);
        onRecordLocal?.(subjectKey, {
          score,
          correct,
          total: questions.length,
          at: new Date().toLocaleString(['vi-VN', 'zh-CN', 'en-GB'][lang] || 'vi-VN'),
        });
      }
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '12px 14px', borderRadius: 10, background: 'var(--lr-subtle)', border: '1px solid var(--line)', marginBottom: 14 }}>
        <div>
          <strong style={{ fontSize: 14 }}>{subjectTitle}</strong>
          <div className="meta" style={{ fontSize: 12, marginTop: 2 }}>
            {t(`${questions.length} câu trắc nghiệm · Điểm đạt: ≥ ${passScore}/100 · Chấm điểm tự động`, `${questions.length} 题 · 合格：≥ ${passScore}/100`, `${questions.length} questions · Pass: ≥ ${passScore}/100`)}
          </div>
        </div>
        <span className="badge" style={{ fontSize: 12 }}>{t(`Đã chọn ${answeredCount}/${questions.length}`, `已选 ${answeredCount}/${questions.length}`, `Selected ${answeredCount}/${questions.length}`)}</span>
      </div>

      {notice && <p className="error">{notice}</p>}

      {submitted && (latestLocal || latestServer) && (
        <div style={{ padding: '13px 16px', borderRadius: 10, marginBottom: 16, background: (latestLocal?.score ?? latestServer?.score ?? 0) >= passScore ? 'var(--success-bg)' : '#fef3c7', color: (latestLocal?.score ?? latestServer?.score ?? 0) >= passScore ? 'var(--success-ink)' : '#92400e', border: '1px solid var(--line)' }}>
          <strong style={{ fontSize: 15 }}>
            {(latestLocal?.score ?? latestServer?.score ?? 0) >= passScore ? t('✓ ĐẠT YÊU CẦU', '✓ 合格', '✓ PASSED') : t('⚠ CHƯA ĐẠT — CẦN ÔN LẠI', '⚠ 未达标', '⚠ NOT PASSED')}{' '}
            · {latestLocal ? `${latestLocal.score}/100 (${latestLocal.correct}/${latestLocal.total} câu đúng)` : `${latestServer?.score}/100`}
          </strong>
        </div>
      )}

      {!questions?.length ? (
        <div style={{ padding: 28, textAlign: 'center', borderRadius: 10, border: '1px dashed var(--line)', color: 'var(--muted)' }}>
          <p style={{ margin: '0 0 6px', fontSize: 14 }}>{t('Môn học này chưa có câu hỏi test nào được xuất bản.', '本科目暂无测试题。', 'No published quiz questions for this module yet.')}</p>
          <p className="meta" style={{ margin: 0, fontSize: 12.5 }}>{t(`Admin / VPC vào "Ngân hàng câu hỏi" → nhập file Excel và điền cột Môn học là "Môn ${subjectIdx + 1}".`, '管理员可在题库管理导入Excel。', 'Import Excel questions in Question Bank.')}</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {questions.map((q: any, qIdx: number) => {
            const chosen = answers[q.id];
            const correctIdx = typeof q.correct === 'number' ? q.correct : snapshotCorrect.get(q.cleanText);
            return (
              <div key={q.id} style={{ padding: 14, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--lr-surface)' }}>
                <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 14 }}>{t('Câu', '第', 'Q')} {qIdx + 1}. {q.cleanText}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {q.choices.map((ch: string, cIdx: number) => {
                    const isChosen = chosen === cIdx;
                    const isCorrect = submitted && correctIdx === cIdx;
                    const isWrong = submitted && isChosen && correctIdx !== undefined && correctIdx !== cIdx;
                    return (
                      <label key={cIdx} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 10px', borderRadius: 8, cursor: canTakeQuiz && !submitted ? 'pointer' : 'default', border: isCorrect ? '1px solid var(--accent)' : isWrong ? '1px solid #e11d48' : isChosen ? '1px solid var(--accent)' : '1px solid var(--line)', background: isCorrect ? 'var(--success-bg)' : isWrong ? '#fff1f2' : isChosen ? 'var(--selected)' : 'transparent', fontSize: 13.5 }}>
                        <input type="radio" name={`sq-${subjectKey}-${q.id}`} disabled={!canTakeQuiz || submitted} checked={isChosen} onChange={() => setAnswers(prev => ({ ...prev, [q.id]: cIdx }))} style={{ marginTop: 3 }} />
                        <span style={{ fontWeight: 700 }}>{String.fromCharCode(65 + cIdx)}.</span>
                        <span style={{ flex: 1 }}>{ch}</span>
                        {isCorrect && <strong style={{ color: 'var(--accent)', fontSize: 12 }}>✓ Đúng</strong>}
                        {isWrong && <strong style={{ color: '#e11d48', fontSize: 12 }}>✕ Sai</strong>}
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" className="secondary" onClick={onBackToRead}>← {t('Quay lại đọc tài liệu', '返回阅读资料', 'Back to material')}</button>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {questions?.length > 0 && !canTakeQuiz && <span className="meta" style={{ fontSize: 12.5 }}>{t('Chế độ xem đề (chỉ học viên được nộp bài).', '仅学员可提交。', 'Preview mode.')}</span>}
          {canTakeQuiz && questions?.length > 0 && !submitted && <button type="button" disabled={submitting} onClick={submit}>{submitting ? t('Đang chấm điểm…', '评分中…', 'Grading…') : t('Nộp bài & chấm điểm', '提交并评分', 'Submit & grade')}</button>}
          {canTakeQuiz && submitted && <button type="button" className="secondary" onClick={() => { setAnswers({}); setSubmitted(false); }}>{t('Làm lại bài test', '重新测试', 'Retry quiz')}</button>}
          {submitted && subjectIdx < totalSubjects - 1 && <button type="button" onClick={onNextSubject}>{t(`Sang Môn ${subjectIdx + 2} →`, `进入科目 ${subjectIdx + 2} →`, 'Next module →')}</button>}
        </div>
      </div>

      {((localAttempts || []).length > 0 || (quizHistory || []).length > 0) && (
        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 8 }}>{t('Lịch sử làm bài gần đây', '最近测试记录', 'Recent attempts')}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
            {(localAttempts || []).map((a: any, idx: number) => (
              <div key={`l-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 10px', borderRadius: 8, background: 'var(--lr-subtle)', border: '1px solid var(--line)' }}>
                <span>{a.at}</span>
                <strong style={{ color: a.score >= passScore ? 'var(--accent)' : '#b45309' }}>{a.score}/100 ({a.correct}/{a.total}) · {a.score >= passScore ? t('Đạt', '合格', 'Passed') : t('Chưa đạt', '未达标', 'Retry')}</strong>
              </div>
            ))}
            {!(localAttempts || []).length && (quizHistory || []).slice(0, 5).map((h: any) => (
              <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 10px', borderRadius: 8, background: 'var(--lr-subtle)', border: '1px solid var(--line)' }}>
                <span>{h.at}</span>
                <strong style={{ color: h.score >= passScore ? 'var(--accent)' : '#b45309' }}>{h.score}/100</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
