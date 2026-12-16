import { isValidAccountId, normalizeAccountId } from './account-id';
// Zero-dependency Excel (.xlsx) template builder & parser for bulk account import.
// Works in browser (DecompressionStream + DOMParser) and Node 22+ tests.

export interface ImportedAccountRow {
  name: string;
  email: string;
  password: string;
  role: string;
  store: string;
  hire: string;
  trainer_email: string;
}

const ROLE_ALIASES: Record<string, string> = {
  'ki thuat vien moi': 'trainee',
  'ky thuat vien moi': 'trainee',
  'ktv moi': 'trainee',
  'trainee': 'trainee',
  'leader': 'leader',
  'truong nhom': 'leader',
  'ky thuat truong': 'leader',
  'ki thuat truong': 'leader',
  'supervisor': 'regional_supervisor',
  'giam sat': 'regional_supervisor',
  'giam sat khu vuc': 'regional_supervisor',
  'regional_supervisor': 'regional_supervisor',
  'vpc': 'vpc',
  'admin': 'admin',
  'quan tri': 'admin',
  'quan tri he thong': 'admin',
  'trainer': 'trainer',
  'store_manager': 'store_manager',
  'cua hang truong': 'store_manager',
};

const HEADER_ALIASES: Record<string, keyof ImportedAccountRow> = {
  'ten': 'name',
  'ho ten': 'name',
  'ho va ten': 'name',
  'name': 'name',
  'tai khoan': 'email',
  'email': 'email',
  'account': 'email',
  'username': 'email',
  'mat khau': 'password',
  'password': 'password',
  'pass': 'password',
  'chuc vu': 'role',
  'vai tro': 'role',
  'role': 'role',
  'position': 'role',
  'cua hang': 'store',
  'store': 'store',
  'ngay nhan viec': 'hire',
  'hire': 'hire',
  'trainer_email': 'trainer_email',
  'email trainer': 'trainer_email',
  'trainer': 'trainer_email',
  'ma trainer': 'trainer_email',
  'tai khoan trainer': 'trainer_email',
  'nguoi huong dan': 'trainer_email',
  'huong dan': 'trainer_email',
  'leader': 'trainer_email',
};

export function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeRole(raw: string): string {
  const key = normalizeText(raw);
  return ROLE_ALIASES[key] || '';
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

    if (view.getUint32(localOffset, true) !== 0x04034b50) throw Error('EXCEL_INVALID');
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(start, start + compSize);
    if (method === 0) files.set(name, raw);
    else if (method === 8) files.set(name, await inflateRaw(raw));
  }
  return files;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&amp;/g, '&');
}

function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml))) {
    const inner = m[1];
    let text = '';
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(inner))) text += decodeXmlEntities(tm[1]);
    out.push(text);
  }
  return out;
}

function parseSheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml))) {
    const cells: string[] = [];
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm: RegExpExecArray | null;
    let fallbackCol = 0;
    while ((cm = cellRe.exec(rm[1]))) {
      const attrs = cm[1] || '';
      const body = cm[2] || '';
      const refMatch = /\br="([A-Z]+[0-9]+)"/.exec(attrs);
      const col = refMatch ? colIndexFromRef(refMatch[1]) : fallbackCol;
      fallbackCol = col + 1;
      if (!body) continue;
      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const type = typeMatch ? typeMatch[1] : '';
      let val = '';
      if (type === 'inlineStr') {
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm: RegExpExecArray | null;
        while ((tm = tRe.exec(body))) val += decodeXmlEntities(tm[1]);
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
        if (vMatch) {
          const rawVal = decodeXmlEntities(vMatch[1]);
          val = type === 's' ? (shared[Number(rawVal)] ?? '') : rawVal;
        }
      }
      cells[col] = val.trim();
    }
    if (cells.some(c => c && c.trim())) rows.push(cells.map(c => c || ''));
  }
  return rows;
}

export async function parseMembersExcel(buffer: ArrayBuffer): Promise<ImportedAccountRow[]> {
  const files = await unzipEntries(buffer);
  const decoder = new TextDecoder();
  const sharedBytes = files.get('xl/sharedStrings.xml');
  const shared = sharedBytes ? parseSharedStrings(decoder.decode(sharedBytes)) : [];
  const sheetKey = files.has('xl/worksheets/sheet1.xml')
    ? 'xl/worksheets/sheet1.xml'
    : Array.from(files.keys()).find(k => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
  if (!sheetKey) throw Error('EXCEL_INVALID');
  const rows = parseSheetRows(decoder.decode(files.get(sheetKey)!), shared);
  if (rows.length < 2) throw Error('EXCEL_EMPTY');

  const headerRow = rows.shift()!;
  const colMap = new Map<number, keyof ImportedAccountRow>();
  headerRow.forEach((h, idx) => {
    const mapped = HEADER_ALIASES[normalizeText(h)];
    if (mapped) colMap.set(idx, mapped);
  });

  const foundFields = new Set(colMap.values());
  if (!foundFields.has('name') || !foundFields.has('email') || !foundFields.has('password') || !foundFields.has('role')) {
    throw Error('EXCEL_HEADERS');
  }
  if (rows.length > 50) throw Error('IMPORT_LIMIT');

  return rows.map((r, i) => {
    const rowNum = i + 2;
    const rec: ImportedAccountRow = { name: '', email: '', password: '', role: '', store: '', hire: '', trainer_email: '' };
    colMap.forEach((field, idx) => {
      rec[field] = String(r[idx] || '').trim();
    });
    if (!rec.name || !rec.email || !isValidAccountId(rec.email)) {
      throw Error('IMPORT_INVALID_ROW_' + rowNum);
    }
    if (Array.from(rec.password).length < 8 || rec.password.length > 128) {
      throw Error('IMPORT_PASSWORD_ROW_' + rowNum);
    }
    const normalizedRole = normalizeRole(rec.role);
    if (!normalizedRole) {
      throw Error('IMPORT_ROLE_ROW_' + rowNum);
    }
    rec.email = normalizeAccountId(rec.email);
    rec.role = normalizedRole;
    rec.trainer_email = rec.trainer_email ? normalizeAccountId(rec.trainer_email) : '';
    return rec;
  });
}

// ---------- Minimal Store-mode XLSX template builder (zero dependencies)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function xmlEscape(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function colLetter(idx: number): string {
  let s = '', n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function makeZip(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBytes = encoder.encode(e.name);
    const crc = crc32(e.data);
    const local = new Uint8Array(30 + nameBytes.length + e.data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, e.data.length, true);
    lv.setUint32(22, e.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(e.data, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, e.data.length, true);
    cv.setUint32(24, e.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);

    offset += local.length;
  }

  const cdSize = centrals.reduce((s, a) => s + a.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = new Uint8Array(offset + cdSize + 22);
  let pos = 0;
  for (const a of locals) { total.set(a, pos); pos += a.length; }
  for (const a of centrals) { total.set(a, pos); pos += a.length; }
  total.set(eocd, pos);
  return total;
}

export function buildExcelTemplateBytes(): Uint8Array {
  const rows = [
    ['Tên', 'Tài khoản', 'Mật khẩu', 'Chức vụ', 'Cửa hàng', 'Trainer'],
    ['Nguyễn Văn A', '0901234567', 'Oppo@2026', 'Kĩ thuật viên mới', 'OPPO Experience & Service Store Cần Thơ', 'D11798528'],
    ['Trần Văn B', 'NV002', 'Oppo@2026', 'Leader', 'OPPO Experience & Service Store Cần Thơ', ''],
    ['Lê Thị C', 'supervisor1@oppo.com', 'Oppo@2026', 'Supervisor', 'HCM', ''],
    ['Phạm Văn D', 'vpc1@oppo.com', 'Oppo@2026', 'VPC', 'HQ', ''],
    ['Hoàng Admin', 'admin2@oppo.com', 'Admin@2026', 'ADMIN', 'Admin', ''],
  ];

  const sheetBody = rows.map((r, ri) =>
    `<row r="${ri + 1}">${r.map((val, ci) =>
      `<c r="${colLetter(ci)}${ri + 1}" t="inlineStr"><is><t>${xmlEscape(val)}</t></is></c>`
    ).join('')}</row>`
  ).join('');

  const enc = (s: string) => new TextEncoder().encode(s);
  return makeZip([
    {
      name: '[Content_Types].xml',
      data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    },
    {
      name: '_rels/.rels',
      data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    },
    {
      name: 'xl/workbook.xml',
      data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="TaiKhoan" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetBody}</sheetData></worksheet>`),
    },
  ]);
}

export function downloadExcelTemplate(filename = 'OPPO_tai_khoan_mau.xlsx'): void {
  const bytes = buildExcelTemplateBytes();
  const url = URL.createObjectURL(new Blob([bytes.slice().buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
