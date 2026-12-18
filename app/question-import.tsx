'use client';
import React, { useMemo, useState } from 'react';
import {
  CourseOption,
  ImportedQuestionRow,
  downloadQuestionExcelTemplate,
  encodeSubjectTag,
  parseQuestionsFile,
} from './lib/question-excel';

export function QuestionImport({ data, lang, mutate, busy }: any) {
  const t = (v: string, c: string, e: string) => [v, c, e][lang] || v;
  const T = (a: any) => (Array.isArray(a) ? a[lang] || a[0] || '' : String(a ?? ''));

  const editableCourses: CourseOption[] = useMemo(() => {
    return (data.courses || [])
      .filter((c: any) => !c.data.archived && (data.me.role === 'admin' || data.me.courseRights?.[c.id]?.edit))
      .sort((a: any, b: any) => (a.data.start - b.data.start) || (a.data.end - b.data.end))
      .map((c: any) => ({
        id: c.id,
        title: T(c.data.title),
        dayLabel: 'Day ' + c.data.start + (c.data.end !== c.data.start ? '–' + c.data.end : ''),
      }));
  }, [data.courses, data.me, lang]);

  const [defaultCourse, setDefaultCourse] = useState(editableCourses[0]?.id || '');
  const [rows, setRows] = useState<ImportedQuestionRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, ok: 0, failed: 0 });
  const [failedLogs, setFailedLogs] = useState<string[]>([]);

  const selectedCourseObj = editableCourses.find(c => c.id === defaultCourse) || editableCourses[0];

  const courseSubjects: string[] = useMemo(() => {
    if (!selectedCourseObj) return [];
    const mats = (data.materials || []).filter(
      (m: any) => (m.course === selectedCourseObj.id || m.data?.course === selectedCourseObj.id) && !m.data?.archived
    );
    return mats.map((m: any, idx: number) => `Môn ${idx + 1}: ${m.name || m.data?.name || 'Tài liệu'}`);
  }, [data.materials, selectedCourseObj]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParseError('');
    setFailedLogs([]);
    setProgress({ done: 0, total: 0, ok: 0, failed: 0 });
    setFileName(file.name);
    try {
      const parsed = await parseQuestionsFile(file, editableCourses, defaultCourse);
      if (!parsed.length) {
        setParseError(t('File không có dữ liệu câu hỏi. Hãy dùng file mẫu Excel để đúng định dạng cột.', '文件中没有题目数据，请使用Excel模板。', 'No question rows found in file. Use the Excel template.'));
        setRows([]);
      } else {
        setRows(parsed);
      }
    } catch {
      setParseError(t('Không đọc được file Excel/CSV này. Vui lòng lưu lại dưới dạng .xlsx hoặc .csv UTF-8.', '无法读取此Excel/CSV文件，请保存为.xlsx或UTF-8 CSV。', 'Could not read this Excel/CSV file. Please save as .xlsx or UTF-8 .csv.'));
      setRows([]);
    }
  }

  const validRows = rows.filter(r => r.valid);
  const invalidRows = rows.filter(r => !r.valid);

  async function runImport() {
    if (!validRows.length || importing || busy) return;
    setImporting(true);
    setFailedLogs([]);
    setProgress({ done: 0, total: validRows.length, ok: 0, failed: 0 });
    let ok = 0;
    let failed = 0;
    const errs: string[] = [];

    for (let i = 0; i < validRows.length; i++) {
      const row = validRows[i];
      const canPublish = data.me.role === 'admin' || !!data.me.courseRights?.[row.courseId]?.publish;
      const encodedQ = encodeSubjectTag(row.subject, row.question);
      const payload = {
        course: row.courseId,
        question: [encodedQ, encodedQ, encodedQ],
        choices: row.choices.map(c => [c, c, c]),
        correct: row.correct,
        published: row.published && canPublish,
      };
      try {
        const res = await mutate('question', { data: payload });
        if (res === false) {
          failed++;
          errs.push(`Dòng ${row.rowNum}: Máy chủ từ chối (kiểm tra lại số lượng đáp án hoặc quyền khóa học).`);
        } else {
          ok++;
        }
      } catch (err: any) {
        failed++;
        errs.push(`Dòng ${row.rowNum}: ${err?.message || 'Lỗi kết nối'}`);
      }
      setProgress({ done: i + 1, total: validRows.length, ok, failed });
      if (i < validRows.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 350));
      }
    }

    setFailedLogs(errs);
    setImporting(false);
  }

  if (!editableCourses.length) return null;

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: '0 0 4px' }}>{t('Nhập câu hỏi hàng loạt từ Excel (.xlsx / .csv)', '从Excel批量导入题目 (.xlsx / .csv)', 'Bulk import questions from Excel (.xlsx / .csv)')}</h2>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t(
              'Chỉ cần soạn tiếng Việt trong file Excel — hệ thống tự đồng bộ 3 ngôn ngữ và gắn vào từng Môn học trong khóa.',
              '只需在Excel中编写题目，系统自动同步三语并按科目归类。',
              'Prepare questions in Excel — the system automatically maps courses and subjects.'
            )}
          </p>
        </div>
        <button
          type="button"
          className="secondary small"
          onClick={() => downloadQuestionExcelTemplate(selectedCourseObj?.title || '', courseSubjects.map((_, i) => `Môn ${i + 1}`))}
        >
          ↓ {t('Tải file Excel mẫu (.xlsx)', '下载Excel模板 (.xlsx)', 'Download Excel template (.xlsx)')}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 14 }}>
        <label style={{ display: 'block' }}>
          <span className="field" style={{ display: 'block', fontWeight: 600, fontSize: 12, marginBottom: 6 }}>
            {t('Khóa học mặc định (nếu cột Khóa học để trống)', '默认课程（若课程列为空）', 'Default course (if course column is blank)')}
          </span>
          <select
            className="fieldinput"
            value={defaultCourse}
            disabled={importing}
            onChange={e => setDefaultCourse(e.target.value)}
          >
            {editableCourses.map(c => (
              <option key={c.id} value={c.id}>
                {c.dayLabel ? `${c.dayLabel} · ` : ''}{c.title}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'block' }}>
          <span className="field" style={{ display: 'block', fontWeight: 600, fontSize: 12, marginBottom: 6 }}>
            {t('Chọn file Excel câu hỏi (.xlsx hoặc .csv)', '选择题目Excel文件 (.xlsx / .csv)', 'Select question Excel file (.xlsx or .csv)')}
          </span>
          <input
            type="file"
            accept=".xlsx,.csv"
            disabled={importing || busy}
            onChange={handleFileChange}
            className="fieldinput"
            style={{ padding: 7 }}
          />
        </label>
      </div>

      {courseSubjects.length > 0 && (
        <div style={{ padding: '10px 12px', borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 14, fontSize: 12.5 }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            {t('Gợi ý điền cột "Môn học" cho khóa này (có thể ghi ngắn là Môn 1, Môn 2, Môn 3):', '本课程“科目”列填写提示（可简写为 Môn 1, Môn 2）：', 'Tip for the "Subject" column in this course:')}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {courseSubjects.map((s, idx) => (
              <span key={idx} className="badge" style={{ fontSize: 12 }}>
                {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {parseError && <p className="error">{parseError}</p>}

      {rows.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 13.5 }}>{fileName}</strong>
              <span className="badge" style={{ background: '#ecfdf5', color: '#14532d' }}>
                ✓ {validRows.length} {t('câu hợp lệ', '题有效', 'valid')}
              </span>
              {invalidRows.length > 0 && (
                <span className="badge warn">
                  ⚠ {invalidRows.length} {t('dòng lỗi', '行有误', 'errors')}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={!validRows.length || importing || busy}
              onClick={runImport}
            >
              {importing
                ? t(`Đang nhập ${progress.done}/${progress.total}…`, `正在导入 ${progress.done}/${progress.total}…`, `Importing ${progress.done}/${progress.total}…`)
                : t(`Nhập ${validRows.length} câu hỏi hợp lệ`, `导入 ${validRows.length} 道有效题目`, `Import ${validRows.length} valid questions`)}
            </button>
          </div>

          {progress.total > 0 && (
            <div style={{ padding: '10px 12px', borderRadius: 10, background: '#ecfdf5', border: '1px solid #bbf7d0', marginBottom: 12, fontSize: 13 }}>
              <strong>
                {importing
                  ? t(`Đang lưu câu ${progress.done}/${progress.total}…`, `正在保存 ${progress.done}/${progress.total}…`, `Saving ${progress.done}/${progress.total}…`)
                  : t(`Hoàn tất: ${progress.ok} câu thành công, ${progress.failed} câu lỗi.`, `完成：成功 ${progress.ok} 题，失败 ${progress.failed} 题。`, `Done: ${progress.ok} imported, ${progress.failed} failed.`)}
              </strong>
            </div>
          )}

          {failedLogs.length > 0 && (
            <div className="error" style={{ marginBottom: 12, fontSize: 12.5 }}>
              {failedLogs.map((msg, i) => (
                <div key={i}>{msg}</div>
              ))}
            </div>
          )}

          <div className="tablewrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t('Khóa / Môn học', '课程 / 科目', 'Course / Subject')}</th>
                  <th>{t('Câu hỏi & đáp án', '题目与选项', 'Question & choices')}</th>
                  <th>{t('Đáp án', '答案', 'Ans')}</th>
                  <th>{t('Trạng thái', '状态', 'Status')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.rowNum}>
                    <td>{r.rowNum}</td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{r.courseTitle}</div>
                      <div className="meta" style={{ fontSize: 11.5 }}>{r.subject || t('Chung toàn khóa', '全课程通用', 'Whole course')}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{r.question}</div>
                      <div className="meta" style={{ fontSize: 12 }}>
                        {r.choices.map((c, ci) => (
                          <div key={ci}>
                            <b>{['A', 'B', 'C', 'D'][ci]}.</b> {c}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td style={{ fontWeight: 700, textAlign: 'center' }}>{r.correctLetter || '—'}</td>
                    <td>
                      {r.valid ? (
                        <span className="badge" style={{ background: '#ecfdf5', color: '#14532d' }}>✓ OK</span>
                      ) : (
                        <span className="badge warn">{r.error}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
