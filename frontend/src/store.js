// Local-first storage: saved schemes, application tracker, history and settings
// live on the person's own phone. No account, no server copy, works offline.
const KEY = "aidbridge:v2";

const slow = () => {
  const c = navigator.connection;
  return !!c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""));
};

export const defaultDb = () => ({
  v: 2, saved: {}, tracker: {}, history: [], profile: null, last: null,
  prefs: { lang: "en", fs: 1, contrast: false, lite: slow(), autoRead: false },
});

export function loadDb() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (raw && raw.v === 2) return { ...defaultDb(), ...raw, prefs: { ...defaultDb().prefs, ...raw.prefs } };
  } catch { /* corrupted or blocked storage: start fresh */ }
  return defaultDb();
}

export function saveDb(db) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch {
    return false; // private mode or full storage
  }
}

// Keep the stored copy of the last results small (the data.gov.in table can be big).
export const slim = (r) => r && { ...r, datagov: { ...r.datagov, records: (r.datagov?.records || []).slice(0, 20) } };

export const TRACK_STAGES = ["found", "docs", "applied", "review", "approved"];

export const splitDocs = (text) =>
  String(text || "").split(/[,;\n•]| and /i).map((x) => x.trim().replace(/^[-–\d.)\s]+/, "")).filter((x) => x.length > 2 && x.length < 80 && !/not stated/i.test(x)).slice(0, 12);

export function icsFor(title, dateStr, note) {
  const d = dateStr.replaceAll("-", "");
  const esc = (x) => String(x).replace(/[\\,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AidBridge//EN", "BEGIN:VEVENT",
    `UID:${Date.now()}@aidbridge`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(note)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

export const download = (name, text, type) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
