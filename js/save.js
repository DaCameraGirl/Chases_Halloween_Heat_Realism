// Persistent save system.
// - Versioned schema with an FNV-1a checksum over the payload.
// - Writes are verified by reading back; the previous good save rotates into a
//   backup slot first, so a failed or corrupted write never loses progress.
// - Loading falls back to the backup when the primary is missing or corrupt.

const PRIMARY = "hh.save.v1";
const BACKUP = "hh.save.v1.backup";
export const SAVE_VERSION = 1;

function checksum(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

function decode(raw) {
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    if (!record || typeof record.payload !== "string") return null;
    if (checksum(record.payload) !== record.sum) return null;
    const body = JSON.parse(record.payload);
    if (!body || body.version !== SAVE_VERSION || typeof body.data !== "object") return null;
    return body;
  } catch {
    return null;
  }
}

function storage() {
  try {
    const s = window.localStorage;
    const probe = "__hh_probe__";
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function writeSave(data) {
  const s = storage();
  if (!s) return { ok: false, reason: "Storage unavailable" };
  const payload = JSON.stringify({ version: SAVE_VERSION, savedAt: Date.now(), data });
  const record = JSON.stringify({ payload, sum: checksum(payload) });
  try {
    const previous = s.getItem(PRIMARY);
    if (decode(previous)) s.setItem(BACKUP, previous);
    s.setItem(PRIMARY, record);
    if (!decode(s.getItem(PRIMARY))) throw new Error("Verification failed");
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: String(err?.message || err) };
  }
}

/** Returns { data, savedAt, source: "primary" | "backup" } or null. */
export function readSave() {
  const s = storage();
  if (!s) return null;
  const primary = decode(s.getItem(PRIMARY));
  if (primary) return { data: primary.data, savedAt: primary.savedAt, source: "primary" };
  const backup = decode(s.getItem(BACKUP));
  if (backup) {
    // Repair the primary slot from the backup.
    try { s.setItem(PRIMARY, s.getItem(BACKUP)); } catch { /* ignore */ }
    return { data: backup.data, savedAt: backup.savedAt, source: "backup" };
  }
  return null;
}

export function hasSave() {
  return readSave() !== null;
}
