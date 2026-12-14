// Shared validator & normalizer for login identifiers: Email, Phone Number, or Employee Code.
// Stored in members.email (UNIQUE) so no D1 schema migration is required.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9]{8,15}$/;
const CODE_RE = /^[a-z0-9][a-z0-9._-]{1,48}[a-z0-9]$|^[a-z0-9]{2,50}$/;

export function normalizeAccountId(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('@')) return s.replace(/\s+/g, '');
  // If it looks like a phone number with spaces/dashes/dots (e.g. "0852 186 373" or "0852-186-373")
  const compactPhone = s.replace(/[\s.-]+/g, '');
  if (PHONE_RE.test(compactPhone)) return compactPhone;
  return s.replace(/\s+/g, '');
}

export function isValidAccountId(raw: unknown): boolean {
  const id = normalizeAccountId(raw);
  if (!id || id.length > 150) return false;
  return EMAIL_RE.test(id) || PHONE_RE.test(id) || CODE_RE.test(id);
}
