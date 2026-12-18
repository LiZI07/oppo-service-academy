// Zero-dependency Excel (.xlsx) & CSV parser + .xlsx template builder for Question Bank import.
// Also provides clean [Môn: ...] tag encoding/parsing so per-subject tests work with existing backend schema.

export interface ImportedQuestionRow {
  rowNum: number;
  courseRaw: string;
  courseId: string;
  courseTitle: string;
  subject: string;
  question: string;
  choices: string[];
  correct: number;
  correctLetter: string;
  published: boolean;
  valid: boolean;
  error: string;
}

export interface CourseOption {
  id: string;
  title: string;
  dayLabel?: string;
}

const SUBJECT_TAG_RE = /^\[(?:Môn|Mon|Subject|Module)\s*:\s*([^\]]+)\]\s*/i;

export function encodeSubjectTag(subject: string, questionText: string): string {
  const cleanQ = String(questionText || '').replace(SUBJECT_TAG_RE, '').trim();
  const cleanSub = String(subject || '').replace(/[\[\]]/g, '').trim();
  if (!cleanSub) return cleanQ;
  return `[Môn: ${cleanSub}] ${cleanQ}`;
}

export function parseSubjectTag(questionText: string): { subject: string; cleanText: string } {
  const raw = String(questionText || '').trim();
  const m = raw.match(SUBJECT_TAG_RE);
  if (!m) return { subject: '', cleanText: raw };
  return { subject: m[1].trim(), cleanText: raw.slice(m[0].length).trim() };
}

export function normalizeKey(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function matchQuestionToSubject(
  questionSubject: string,
  attachmentName: string,
  attachmentIndex: number
): boolean {
  const qSub = normalizeKey(questionSubject);
  if (!qSub) return false;
  const attName = normalizeKey(attachmentName.replace(/\.[^.]+$/, ''));
  const idxNum = attachmentIndex + 1;
  if (qSub === `mon ${idxNum}` || qSub === `bai ${idxNum}` || qSub === `file ${idxNum}` || qSub === String(idxNum)) {
    return true;
  }
  if (qSub.startsWith(`mon ${idxNum}:`) || qSub.startsWith(`mon ${idxNum} -`) || qSub.startsWith(`mon ${idxNum}.`)) {
    return true;
  }
  if (attName && (attName.includes(qSub) || qSub.includes(attName))) {
    return true;
  }
  const stripped = qSub.replace(/^mon\s*\d+\s*[:.\-–]?\s*/, '').trim();
  if (stripped.length >= 4 && attName.includes(stripped)) {
    return true;
  }
  return false;
}

function colIndexFromRef(ref: string): number {
  const letters = ref.replace(/[0-9]/g, '').toUpperCase();
  let n = 0;
  for (let i = 0; i < letters.length; i++) {
    n = n * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, n - 1);
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data.slice().buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzipEntries(buffer: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw Error('EXCEL_INVALID');
  const cdCount = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const files = new Map<string, Uint8Array>();

  for (let i = 0; i < cdCount; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw Error('EXCEL_INVALID');
    const method = view.getUint16(offset + 10, true);
    const compSize = view.getUint32(offset + 20, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;

    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(dataStart, dataStart + compSize);
    if (method === 0) files.set(name, raw);
    else if (method === 8) files.set(name, await inflateRaw(raw));
  }
  return files;
}

function parseXmlRows(sheetXml: string, sharedStrings: string[]): string[][] {
  const doc = new DOMParser().parseFromString(sheetXml, 'application/xml');
  const rowEls = Array.from(doc.getElementsByTagName('row'));
  const matrix: string[][] = [];
  for (const r of rowEls) {
    const cells = Array.from(r.getElementsByTagName('c'));
    const rowArr: string[] = [];
    for (const c of cells) {
      const ref = c.getAttribute('r') || '';
      const idx = ref ? colIndexFromRef(ref) : rowArr.length;
      const type = c.getAttribute('t') || '';
      let val = '';
      if (type === 's') {
        const vEl = c.getElementsByTagName('v')[0];
        val = sharedStrings[Number(vEl?.textContent || 0)] || '';
      } else if (type === 'inlineStr') {
        const tEls = Array.from(c.getElementsByTagName('t'));
        val = tEls.map(t => t.textContent || '').join('');
      } else {
        const vEl = c.getElementsByTagName('v')[0];
        val = vEl?.textContent || '';
      }
      rowArr[idx] = val.trim();
    }
    if (rowArr.some(v => v && v.trim())) matrix.push(rowArr);
  }
  return matrix;
}

async function readXlsxMatrix(buffer: ArrayBuffer): Promise<string[][]> {
  const entries = await unzipEntries(buffer);
  const decoder = new TextDecoder();
  const sharedStrings: string[] = [];
  const ssBytes = entries.get('xl/sharedStrings.xml');
  if (ssBytes) {
    const ssDoc = new DOMParser().parseFromString(decoder.decode(ssBytes), 'application/xml');
    for (const si of Array.from(ssDoc.getElementsByTagName('si'))) {
      const tEls = Array.from(si.getElementsByTagName('t'));
      sharedStrings.push(tEls.map(t => t.textContent || '').join(''));
    }
  }
  const sheetKey = Array.from(entries.keys())
    .filter(k => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort()[0];
  if (!sheetKey) throw Error('EXCEL_NO_SHEET');
  const sheetXml = decoder.decode(entries.get(sheetKey)!);
  return parseXmlRows(sheetXml, sharedStrings);
}

function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;
  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === '\t') {
      row.push(cur.trim());
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cur.trim());
      if (row.some(v => v)) rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  row.push(cur.trim());
  if (row.some(v => v)) rows.push(row);
  return rows;
}

type FieldKey = 'course' | 'subject' | 'question' | 'a' | 'b' | 'c' | 'd' | 'correct' | 'published';

const HEADER_MAP: Record<string, FieldKey> = {
  'khoa hoc': 'course',
  'course': 'course',
  'ma khoa': 'course',
  'mon hoc': 'subject',
  'mon': 'subject',
  'subject': 'subject',
  'module': 'subject',
  'bai': 'subject',
  'tai lieu': 'subject',
  'file': 'subject',
  'cau hoi': 'question',
  'noi dung cau hoi': 'question',
  'question': 'question',
  'dap an a': 'a',
  'lua chon a': 'a',
  'a': 'a',
  'option a': 'a',
  'dap an b': 'b',
  'lua chon b': 'b',
  'b': 'b',
  'option b': 'b',
  'dap an c': 'c',
  'lua chon c': 'c',
  'c': 'c',
  'option c': 'c',
  'dap an d': 'd',
  'lua chon d': 'd',
  'd': 'd',
  'option d': 'd',
  'dap an dung': 'correct',
  'dap an': 'correct',
  'correct': 'correct',
  'answer': 'correct',
  'xuat ban': 'published',
  'published': 'published',
  'trang thai': 'published',
};

function resolveCourse(raw: string, courses: CourseOption[], defaultCourseId: string): CourseOption | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return courses.find(c => c.id === defaultCourseId) || courses[0] || null;
  const key = normalizeKey(trimmed);
  return (
    courses.find(c => c.id === trimmed) ||
    courses.find(c => normalizeKey(c.title) === key) ||
    courses.find(c => c.dayLabel && normalizeKey(c.dayLabel) === key) ||
    courses.find(c => normalizeKey(c.title).includes(key) || (c.dayLabel && key.includes(normalizeKey(c.dayLabel)))) ||
    null
  );
}

function parseCorrectIndex(raw: string, numChoices: number): { index: number; letter: string } {
  const s = normalizeKey(raw).toUpperCase().replace(/[^A-D1-4]/g, '');
  const map: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
  const idx = map[s];
  if (idx === undefined || idx >= numChoices) return { index: -1, letter: '' };
  return { index: idx, letter: ['A', 'B', 'C', 'D'][idx] };
}

export async function parseQuestionsFile(
  file: File,
  courses: CourseOption[],
  defaultCourseId: string
): Promise<ImportedQuestionRow[]> {
  const isXlsx = /\.xlsx$/i.test(file.name);
  const matrix = isXlsx
    ? await readXlsxMatrix(await file.arrayBuffer())
    : parseCsvMatrix(await file.text());

  if (matrix.length < 2) return [];
  const header = matrix[0].map(h => HEADER_MAP[normalizeKey(h)] || null);
  const hasMappedHeader = header.some(Boolean);
  const colOf = (k: FieldKey, fallbackIdx: number) => (!hasMappedHeader ? fallbackIdx : header.indexOf(k));

  const iCourse = colOf('course', 0);
  const iSubject = colOf('subject', 1);
  const iQuestion = colOf('question', 2);
  const iA = colOf('a', 3);
  const iB = colOf('b', 4);
  const iC = colOf('c', 5);
  const iD = colOf('d', 6);
  const iCorrect = colOf('correct', 7);
  const iPub = colOf('published', 8);

  const startRow = hasMappedHeader ? 1 : 0;
  const out: ImportedQuestionRow[] = [];

  for (let r = startRow; r < matrix.length; r++) {
    const row = matrix[r];
    const get = (idx: number) => (idx >= 0 ? String(row[idx] || '').trim() : '');
    const courseRaw = get(iCourse);
    const subject = get(iSubject);
    const question = get(iQuestion);
    const a = get(iA);
    const b = get(iB);
    const c = get(iC);
    const d = get(iD);
    const correctRaw = get(iCorrect);
    const pubRaw = normalizeKey(get(iPub));

    if (!question && !a && !b && !c && !d) continue;

    const matchedCourse = resolveCourse(courseRaw, courses, defaultCourseId);
    const choices = d ? [a, b, c, d] : [a, b, c];
    const { index: correct, letter: correctLetter } = parseCorrectIndex(correctRaw, choices.length);
    const published = !pubRaw || ['co', 'yes', 'true', '1', 'xuat ban', 'active'].includes(pubRaw);

    const errors: string[] = [];
    if (!matchedCourse) errors.push('Không tìm thấy khóa học');
    if (!question) errors.push('Thiếu câu hỏi');
    if (!a || !b || !c) errors.push('Cần đủ ít nhất 3 đáp án A, B, C');
    if (correct < 0) errors.push(`Đáp án đúng phải là ${d ? 'A/B/C/D' : 'A/B/C'}`);

    out.push({
      rowNum: r + 1,
      courseRaw,
      courseId: matchedCourse?.id || '',
      courseTitle: matchedCourse?.title || courseRaw || '—',
      subject,
      question,
      choices,
      correct,
      correctLetter,
      published,
      valid: errors.length === 0,
      error: errors.join('; '),
    });
  }
  return out;
}

function escXml(s: string): string {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipStore(files: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const crc = crc32(f.data);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, f.data.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    parts.push(local, f.data);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);

    offset += local.length + f.data.length;
  }

  const cdSize = central.reduce((s, a) => s + a.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of [...parts, ...central, eocd]) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

function colLetter(idx: number): string {
  let n = idx + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function buildQuestionExcelTemplate(courseTitle = '', subjects: string[] = []): Uint8Array {
  const cName = courseTitle || 'Giới thiệu chung về Smartphone OPPO, ColorOS, Hệ thống GKM';
  const s1 = subjects[0] || 'Môn 1';
  const s2 = subjects[1] || 'Môn 2';
  const rows = [
    ['Khóa học', 'Môn học', 'Câu hỏi', 'Đáp án A', 'Đáp án B', 'Đáp án C', 'Đáp án D', 'Đáp án đúng', 'Xuất bản'],
    [cName, s1, 'Sau khi mở nắp lưng smartphone OPPO để sửa chữa, thao tác đầu tiên bắt buộc là gì?', 'Tháo cụm camera sau', 'Ngắt kết nối socket pin trước khi thao tác cáp linh kiện khác', 'Cắm sạc kiểm tra dòng', 'Tháo màn hình ngay', 'B', 'Có'],
    [cName, s2, 'Hệ thống GKM tại OPPO Service được sử dụng chủ yếu cho mục đích nào?', 'Chấm công nhân sự', 'Tra cứu tài liệu kỹ thuật, thông báo kỹ thuật (TB) và hướng dẫn sửa chữa', 'Đặt văn phòng phẩm', '', 'B', 'Có'],
  ];

  const rowsXml = rows
    .map((r, ri) => {
      const cells = r
        .map((v, ci) => `<c r="${colLetter(ci)}${ri + 1}" t="inlineStr"><is><t>${escXml(v)}</t></is></c>`)
        .join('');
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join('');

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`;
  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="CauHoi" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const ctXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;

  const enc = new TextEncoder();
  return buildZipStore([
    { name: '[Content_Types].xml', data: enc.encode(ctXml) },
    { name: '_rels/.rels', data: enc.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: enc.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: enc.encode(wbRelsXml) },
    { name: 'xl/worksheets/sheet1.xml', data: enc.encode(sheetXml) },
  ]);
}

export function downloadQuestionExcelTemplate(courseTitle = '', subjects: string[] = []): void {
  const bytes = buildQuestionExcelTemplate(courseTitle, subjects);
  const blob = new Blob([bytes.slice().buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'OPPO_mau_cau_hoi.xlsx';
  a.click();
  URL.revokeObjectURL(url);
}
