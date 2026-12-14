import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ctx } from "./ctx";
import { api, TOKEN_KEY } from "./api";
import { Icon, Logo } from "./icons";
import { LANGS, makeT } from "./i18n";
import { defaultDb, loadDb, saveDb, slim, splitDocs } from "./store";
import { useSpeech } from "./voice";
import Home from "./home";
import { Profile, Results } from "./pages";
import { Saved, Track } from "./myspace";
import AuthPage from "./auth";
import Dashboard from "./dashboard";

const PAGES = ["home", "find", "results", "saved", "track", "login", "dashboard"];
const USER_KEY = "aidbridge:user";
const personal = (x) => ({ profile: x.profile || null, saved: x.saved || {}, tracker: x.tracker || {}, history: x.history || [] });
const readUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; } };
const fromHash = () => { const p = location.hash.replace(/^#\/?/, ""); return PAGES.includes(p) ? p : "home"; };
export const EMPTY = { name: "", age: "", state: "", district: "", annual_income: "", occupation: "", category: "", gender: "", education_level: "", query: "" };
const FS = [["A", 1], ["A+", 1.15], ["A++", 1.3]];

export default function App() {
  const [db, setDb] = useState(loadDb);
  const [page, setPage] = useState(fromHash);
  const [form, setForm] = useState(() => ({ ...EMPTY, ...(db.profile || {}) }));
  const [step, setStep] = useState(0);
  const [results, setResults] = useState(() => (db.last?.results ? { ...db.last.results, _local: true } : null));
  const [toast, setToast] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [panel, setPanel] = useState(false);
  const [installEvt, setInstallEvt] = useState(null);
  const [user, setUser] = useState(readUser);
  const [dash, setDash] = useState(null);
  const toastTimer = useRef();
  const dbRef = useRef(db), userRef = useRef(user), hydrated = useRef(false), lastPushed = useRef("");
  dbRef.current = db; userRef.current = user;

  const lang = db.prefs.lang;
  const t = useMemo(() => makeT(lang), [lang]);
  const notify = useCallback((msg) => { setToast(msg); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(null), 3400); }, []);
  const speech = useSpeech(lang, () => notify(t("t_no_voice")));

  // ---- persist + apply preferences
  useEffect(() => { saveDb(db); }, [db]);
  useEffect(() => {
    const h = document.documentElement, p = db.prefs;
    h.lang = p.lang; h.dataset.contrast = p.contrast ? "high" : ""; h.dataset.lite = p.lite ? "on" : "";
    h.style.fontSize = `${16 * p.fs}px`;
  }, [db.prefs]);

  // ---- routing (hash based, so the phone's back button works)
  useEffect(() => { const f = () => setPage(fromHash()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  const go = useCallback((p, opts = {}) => {
    if (opts.step !== undefined) setStep(opts.step);
    speech.stop();
    if (location.hash !== `#/${p}`) location.hash = `/${p}`; else setPage(p);
    scrollTo({ top: 0, behavior: db.prefs.lite ? "auto" : "smooth" });
  }, [speech, db.prefs.lite]);
  useEffect(() => { document.getElementById("main")?.focus({ preventScroll: true }); }, [page]);

  // ---- accounts: the server keeps each person's profile, saved schemes, tracker and history
  const hydrate = useCallback((server) => {
    const sv = personal(server || {});
    setDb((d) => ({ ...d, profile: sv.profile || d.profile, saved: { ...d.saved, ...sv.saved }, tracker: { ...d.tracker, ...sv.tracker },
      history: [...sv.history, ...d.history.filter((h) => !sv.history.some((x) => x.id === h.id))].sort((a, b) => b.id - a.id).slice(0, 25) }));
    if (sv.profile) setForm({ ...EMPTY, ...sv.profile });
    lastPushed.current = "";   // forces one save so the account also gets anything this device had
    hydrated.current = true;
  }, []);

  const flush = useCallback(async () => {
    if (!userRef.current || !hydrated.current) return;
    const body = JSON.stringify(personal(dbRef.current));
    if (body === lastPushed.current) return;
    await api("/api/me/data", { method: "PUT", headers: { "Content-Type": "application/json" }, body });
    lastPushed.current = body;
  }, []);

  useEffect(() => {   // keep the account up to date a moment after every change
    if (!user || !hydrated.current) return;
    const id = setTimeout(() => flush().catch(() => {}), 1200);
    return () => clearTimeout(id);
  }, [db.profile, db.saved, db.tracker, db.history, user, flush]);

  useEffect(() => {   // reopening the site: check the saved login and load the account data
    let token = null;
    try { token = localStorage.getItem(TOKEN_KEY); } catch { /* blocked */ }
    if (!token) return;
    api("/api/me").then((d) => { setUser(d.user); localStorage.setItem(USER_KEY, JSON.stringify(d.user)); hydrate(d.data); })
      .catch((e) => { if (e.status === 401) { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); setUser(null); } });
  }, [hydrate]);

  const signIn = useCallback((data) => {
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setUser(data.user); hydrate(data.data); setDash(null);
    notify(t("a_logged_in")); go("dashboard");
  }, [hydrate, notify, t, go]);

  const logout = useCallback(async () => {
    try { await flush(); await api("/api/auth/logout", { method: "POST" }); } catch { /* still log out on this device */ }
    localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY);
    hydrated.current = false;
    setUser(null); setDash(null); setResults(null); setForm(EMPTY);
    setDb((d) => ({ ...defaultDb(), prefs: d.prefs }));   // nothing personal stays on a shared computer
    notify(t("a_logged_out")); go("home");
  }, [flush, notify, t, go]);

  // ---- connectivity + install
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    const bip = (e) => { e.preventDefault(); setInstallEvt(e); };
    addEventListener("online", on); addEventListener("offline", off); addEventListener("beforeinstallprompt", bip);
    return () => { removeEventListener("online", on); removeEventListener("offline", off); removeEventListener("beforeinstallprompt", bip); };
  }, []);
  useEffect(() => { if (!panel) return; const k = (e) => e.key === "Escape" && setPanel(false); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [panel]);

  // ---- actions on the local database
  const act = useMemo(() => ({
    setPref: (k, v) => setDb((d) => ({ ...d, prefs: { ...d.prefs, [k]: v } })),
    toggleSave: (s) => setDb((d) => {
      const saved = { ...d.saved };
      if (saved[s.id]) delete saved[s.id]; else saved[s.id] = { ...s, _savedAt: new Date().toISOString() };
      return { ...d, saved };
    }),
    track: (s) => setDb((d) => d.tracker[s.id] ? d : { ...d, tracker: { ...d.tracker, [s.id]: {
      id: s.id, name: s.name, department: s.department, source_url: s.source_url, apply_url: s.apply_url,
      stage: 0, rejected: false, appNo: "", appliedOn: "", followUp: "", notes: "",
      docs: splitDocs(s.documents).map((x) => ({ name: x, done: false })),
      log: [{ stage: 0, at: new Date().toISOString() }] } } }),
    patchTrack: (id, patch) => setDb((d) => d.tracker[id] ? { ...d, tracker: { ...d.tracker, [id]: { ...d.tracker[id], ...patch } } } : d),
    untrack: (id) => setDb((d) => { const tracker = { ...d.tracker }; delete tracker[id]; return { ...d, tracker }; }),
    finishSearch: (data, usedForm) => {
      const counts = ["eligible_matches", "potential_matches", "needs_verification", "not_eligible", "other_relevant"].reduce((n, k) => n + data[k].length, 0);
      const { query, ...profile } = usedForm;
      setDb((d) => ({ ...d, profile, last: { results: slim(data), form: usedForm },
        history: [{ id: Date.now(), at: new Date().toISOString(), form: usedForm, count: counts }, ...d.history].slice(0, 25) }));
    },
    importDb: (obj) => setDb({ ...defaultDb(), ...obj, v: 2, prefs: { ...defaultDb().prefs, ...obj.prefs } }),
    clearAll: () => { setDb(defaultDb()); setResults(null); setForm(EMPTY); },
    dropHistory: (id) => setDb((d) => ({ ...d, history: d.history.filter((h) => h.id !== id) })),
  }), []);

  const ctx = { user, signIn, logout, dash, setDash, flush, t, lang, db, act, go, page, form, setForm, step, setStep, results, setResults, notify, online, speech,
    locale: { en: "en-IN", hi: "hi-IN", bn: "bn-IN", ta: "ta-IN", te: "te-IN", kn: "kn-IN" }[lang] };
  const nSaved = Object.keys(db.saved).length, nTrack = Object.keys(db.tracker).length;
  const nav = [["home", "home", t("nav_home")], ["find", "search", t("nav_find")], ...(user ? [["dashboard", "dashboard", t("nav_me")]] : []), ["saved", "bookmark", t("nav_saved"), nSaved], ["track", "track", t("nav_track"), nTrack]];
  const cur = page === "results" ? "find" : page;

  return (
    <Ctx.Provider value={ctx}>
      <button className="skip" onClick={() => document.getElementById("main")?.focus()}>{t("skip")}</button>
      <div className="tricolour" aria-hidden="true" />
      <header className="topbar">
        <div className="wrap topbar-in">
          <button className="brand" onClick={() => go("home")} aria-label="AidBridge"><Logo size={38} /><span>AidBridge</span></button>
          <nav className="desk-nav" aria-label="Main">
            {nav.map(([p, ic, label, n]) => (
              <button key={p} className={cur === p ? "on" : ""} aria-current={cur === p ? "page" : undefined} onClick={() => go(p)}>
                <Icon name={ic} size={18} />{label}{n ? <b className="count">{n}</b> : null}
              </button>
            ))}
          </nav>
          <div className="tools">
            <label className="lang"><Icon name="globe" size={18} /><span className="sr">{t("language")}</span>
              <select value={lang} onChange={(e) => act.setPref("lang", e.target.value)} aria-label={t("language")}>
                {LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select>
            </label>
            <button className="icon-btn" onClick={() => setPanel(true)} aria-label={t("a11y")} aria-haspopup="dialog"><Icon name="access" /></button>
            {user ? <>
              <button className="user-chip" onClick={() => go("dashboard")} aria-label={t("nav_me")} title={user.email}>{(user.name || "?").charAt(0)}</button>
              <button className="icon-btn" onClick={logout} aria-label={t("a_logout")} title={t("a_logout")}><Icon name="logout" /></button>
            </> : <button className="btn ghost sm" onClick={() => go("login")} aria-label={t("a_login")}><Icon name="user" size={18} /><span className="login-txt">{t("a_login")}</span></button>}
          </div>
        </div>
      </header>
      {!online && <div className="offline-bar" role="status"><Icon name="wifiOff" size={18} />{t("offline")}</div>}

      <main id="main" tabIndex={-1}>
        {page === "home" && <Home />}
        {page === "find" && <Profile />}
        {page === "results" && (results ? <Results /> : <Profile />)}
        {page === "saved" && <Saved />}
        {page === "track" && <Track />}
        {page === "login" && (user ? <Dashboard /> : <AuthPage />)}
        {page === "dashboard" && (user ? <Dashboard /> : <AuthPage />)}
      </main>

      <footer className="footer">
        <div className="wrap foot">
          <Logo size={28} /><strong>AidBridge</strong>
          <span>{t("footer_note")}</span>
          <a href="https://www.myscheme.gov.in" target="_blank" rel="noreferrer">myScheme.gov.in <Icon name="external" size={14} /></a>
        </div>
      </footer>

      <nav className="tabbar" aria-label="Main">
        {nav.map(([p, ic, label, n]) => (
          <button key={p} className={cur === p ? "on" : ""} aria-current={cur === p ? "page" : undefined} onClick={() => go(p)}>
            <span className="tab-ic"><Icon name={ic} size={24} />{n ? <b className="count">{n}</b> : null}</span>{label}
          </button>
        ))}
      </nav>

      {panel && (
        <div className="scrim" onClick={() => setPanel(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={t("a11y")} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><h2><Icon name="access" /> {t("a11y")}</h2><button className="icon-btn" onClick={() => setPanel(false)} aria-label={t("close")}><Icon name="x" /></button></div>
            <p className="label">{t("text_size")}</p>
            <div className="seg">{FS.map(([l, v]) => <button key={l} className={db.prefs.fs === v ? "on" : ""} onClick={() => act.setPref("fs", v)} style={{ fontSize: `${0.95 * v}rem` }}>{l}</button>)}</div>
            <Switch icon="contrast" label={t("contrast")} on={db.prefs.contrast} set={(v) => act.setPref("contrast", v)} />
            <Switch icon="bolt" label={t("lite")} hint={t("lite_hint")} on={db.prefs.lite} set={(v) => act.setPref("lite", v)} />
            <Switch icon="speaker" label={t("autoread")} on={db.prefs.autoRead} set={(v) => act.setPref("autoRead", v)} />
            {installEvt && <button className="btn full" onClick={async () => { installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); }}><Icon name="download" />{t("install")}</button>}
          </div>
        </div>
      )}
      <div className="toast-zone" aria-live="polite">{toast && <div className="toast">{toast}</div>}</div>
    </Ctx.Provider>
  );
}

function Switch({ icon, label, hint, on, set }) {
  return (
    <button className="switch" role="switch" aria-checked={on} onClick={() => set(!on)}>
      <Icon name={icon} /><span><b>{label}</b>{hint && <small>{hint}</small>}</span><i className={on ? "on" : ""} />
    </button>
  );
}