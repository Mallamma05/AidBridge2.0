import { useEffect, useRef, useState } from "react";
import { useApp } from "./ctx";
import { api, ApiError } from "./api";
import { Icon } from "./icons";
import { canListen, canSpeak, listen } from "./voice";
import { CATS } from "./home";

const STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
  "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra",
  "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim",
  "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];
const GENDERS = ["Female", "Male", "Other"];
const OCCS = ["Student", "Farmer", "Salaried", "Self-employed", "Daily wage worker", "Unemployed", "Homemaker", "Retired"];
const CATEGORIES = ["General", "OBC", "SC", "ST", "EWS", "Minority"];
const EDU = ["No formal education", "Primary", "Secondary (10th)", "Higher Secondary (12th)", "Diploma", "Undergraduate", "Postgraduate"];
const NOT_STATED = /not stated in source/i;
const FIELD_STEP = { age: 0, state: 0, gender: 0, annual_income: 1, occupation: 1, education_level: 1, category: 1 };

const errText = (e, t) => (e instanceof ApiError && e.message === "network" ? t("err_generic") : e.message);
const title = (s) => String(s).replace(/\b\w/g, (c) => c.toUpperCase());

// ---------------------------------------------------------------- shared bits
export function MicButton({ onText, label }) {
  const { lang, t, notify } = useApp();
  const [on, setOn] = useState(false);
  const stop = useRef();
  if (!canListen) return null;
  const toggle = () => {
    if (on) return stop.current?.();
    setOn(true);
    stop.current = listen(lang, { onText, onEnd: () => setOn(false), onError: () => { setOn(false); notify(t("t_voice_err")); } });
  };
  return <button type="button" className={`mic ${on ? "on" : ""}`} onClick={toggle} aria-pressed={on} aria-label={on ? t("listening") : label || t("tap_mic")}><Icon name="mic" size={22} /></button>;
}

function Chips({ value, options, onChange, render = (x) => x }) {
  return (
    <div className="chips" role="radiogroup">
      {options.map((o) => (
        <button type="button" key={o} role="radio" aria-checked={value === o} className={`chip ${value === o ? "on" : ""}`} onClick={() => onChange(value === o ? "" : o)}>
          {value === o && <Icon name="check" size={16} />}{render(o)}
        </button>
      ))}
    </div>
  );
}

function Field({ label, error, children, id }) {
  const { t } = useApp();
  return (
    <div className="field" role={id ? undefined : "group"} aria-label={id ? undefined : label}>
      {id ? <label htmlFor={id}>{label}</label> : <span className="lbl">{label}</span>}
      {children}
      {error && <span className="err" role="alert"><Icon name="alert" size={14} />{t("req")}</span>}
    </div>
  );
}

function Searching() {
  const { t } = useApp();
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI((x) => Math.min(x + 1, 2)), 4500); return () => clearInterval(id); }, []);
  return (
    <div className="searching card" role="status">
      <div className="crossing fancy" aria-hidden="true"><span /></div>
      <span className="spinner" aria-hidden="true" />
      <p>{t(`searching${i + 1}`)}</p>
    </div>
  );
}

// ---------------------------------------------------------------- profile wizard
export function Profile() {
  const { t, lang, form, setForm, step, setStep, notify, online, act, go, setResults } = useApp();
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState("");
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState("");
  const [voiceOn, setVoiceOn] = useState(false);
  const stopVoice = useRef();
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));
  const total = 3;

  const merge = (profile) => {
    const got = Object.entries(profile).filter(([, v]) => v);
    setForm((f) => ({ ...f, ...Object.fromEntries(got) }));
    return got.length;
  };

  async function sayDetails() {
    if (voiceOn) return stopVoice.current?.();
    if (!canListen) return notify(t("t_no_mic"));
    setVoiceOn(true);
    stopVoice.current = listen(lang, {
      onText: async (text) => {
        try {
          const n = merge((await api("/api/profile/text", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, language: lang }) })).profile);
          notify(n ? t("heard", { n }) : t("heard_none"));
        } catch (e) { notify(errText(e, t)); }
      },
      onEnd: () => setVoiceOn(false),
      onError: () => { setVoiceOn(false); notify(t("t_voice_err")); },
    });
  }

  async function onFile(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    setError(""); setBusy(t("reading_doc"));
    try {
      const d = await api("/api/profile/document", { method: "POST", body });
      setDoc(d); merge(d.profile);
    } catch (err) { setError(errText(err, t)); setDoc(null); } finally { setBusy(""); }
  }

  const need = { 0: ["age", "state"], 1: ["annual_income", "occupation", "education_level"], 2: [] };
  function next() {
    const bad = Object.fromEntries(need[step].filter((k) => !String(form[k]).trim() || (k === "age" && !(+form.age > 0 && +form.age < 121))).map((k) => [k, true]));
    setErrs(bad);
    if (Object.keys(bad).length) return document.getElementById("f-" + Object.keys(bad)[0])?.focus();
    setStep(step + 1); scrollTo({ top: 0 });
  }

  async function submit() {
    if (!online) return notify(t("t_offline"));
    setError(""); setBusy("search");
    const payload = Object.fromEntries(Object.entries({ ...form, age: +form.age || null, annual_income: form.annual_income === "" ? null : +form.annual_income,
      query: form.query.trim() || "Government schemes", language: lang }).filter(([, v]) => v !== "" && v !== null));
    try {
      const data = await api("/api/schemes/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      act.finishSearch(data, form); setResults(data); go("results");
    } catch (err) { setError(errText(err, t)); } finally { setBusy(""); }
  }

  const income = +form.annual_income;
  const states = !form.state || STATES.includes(form.state) ? STATES : [form.state, ...STATES];
  const steps = [t("s_about"), t("s_work"), t("s_need")];

  return (
    <section className="wrap page narrow">
      <h1>{t("p_title")}</h1>
      <p className="muted">{t("p_sub")}</p>

      <ol className="stepper" aria-label={t("step_of", { n: step + 1, total })}>
        {steps.map((s, i) => (
          <li key={s} className={i === step ? "now" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
            <button type="button" onClick={() => i < step && setStep(i)} disabled={i >= step}><span>{i < step ? <Icon name="check" size={16} /> : i + 1}</span>{s}</button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="card fast">
          <h2><Icon name="spark" size={20} />{t("fill_fast")}</h2>
          <div className="fast-grid">
            <button type="button" className={`tile ${voiceOn ? "live" : ""}`} onClick={sayDetails}>
              <Icon name="mic" size={28} /><b>{voiceOn ? t("listening") : t("speak_details")}</b><small>{t("speak_hint")}</small>
            </button>
            <label className="tile">
              <input type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
              <Icon name="camera" size={28} /><b>{t("take_photo")}</b><small>{t("scan_hint")}</small>
            </label>
            <label className="tile">
              <input type="file" accept=".pdf,image/*" hidden onChange={onFile} />
              <Icon name="upload" size={28} /><b>{t("upload_file")}</b><small>PDF · JPG · PNG</small>
            </label>
          </div>
          {doc && (
            <div className="doc-ok">
              <p><Icon name="check" size={18} /> {t("doc_read", { name: doc.filename })}</p>
              {doc.ocr && <p className="muted small">{t("ocr_used")}{doc.ocr_confidence != null && ` · ${doc.ocr_confidence}%`}. {t("check_details")}</p>}
              {doc.warnings?.map((w) => <p key={w} className="alert warn">{w}</p>)}
              <details><summary>{t("details")}</summary><pre>{doc.text}</pre></details>
            </div>
          )}
        </div>
      )}

      {error && <p className="alert error" role="alert"><Icon name="alert" size={18} />{error}</p>}
      {busy === "search" ? <Searching /> : busy && <p className="alert info" role="status"><span className="spinner" />{busy}</p>}

      <form className="card form" onSubmit={(e) => { e.preventDefault(); step < total - 1 ? next() : submit(); }} noValidate hidden={busy === "search"}>
        {step === 0 && <>
          <Field id="f-name" label={t("f_name")}><input id="f-name" value={form.name} onChange={set("name")} autoComplete="name" /></Field>
          <Field id="f-age" label={t("f_age")} error={errs.age}><input id="f-age" type="number" inputMode="numeric" min="1" max="120" value={form.age} onChange={set("age")} className="big" /></Field>
          <Field label={t("f_gender")}><Chips value={form.gender} options={GENDERS} onChange={set("gender")} render={t.v} /></Field>
          <Field id="f-state" label={t("f_state")} error={errs.state}>
            <select id="f-state" value={form.state} onChange={set("state")}><option value="">{t("pick_state")}</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field id="f-district" label={t("f_district")}><input id="f-district" value={form.district} onChange={set("district")} /></Field>
        </>}

        {step === 1 && <>
          <Field id="f-annual_income" label={t("f_income")} error={errs.annual_income}>
            <div className="money"><span>₹</span><input id="f-annual_income" type="number" inputMode="numeric" min="0" value={form.annual_income} onChange={set("annual_income")} className="big" />
              <MicButton label={t("f_income")} onText={(x) => set("annual_income")(x.replace(/[^\d]/g, ""))} /></div>
            {income > 0 && <span className="hint">₹ {income.toLocaleString("en-IN")}{income >= 100000 ? ` · ${+(income / 100000).toFixed(2)} lakh` : ""}</span>}
          </Field>
          <Field id="f-occupation" label={t("f_occ")} error={errs.occupation}>
            <Chips value={form.occupation} options={OCCS} onChange={set("occupation")} render={t.v} />
            <input id="f-occupation" className="other" placeholder={t("other_occ")} value={OCCS.includes(form.occupation) ? "" : form.occupation} onChange={set("occupation")} />
          </Field>
          <Field label={t("f_cat")}><Chips value={form.category} options={CATEGORIES} onChange={set("category")} /></Field>
          <Field id="f-education_level" label={t("f_edu")} error={errs.education_level}><Chips value={form.education_level} options={EDU} onChange={set("education_level")} render={t.v} />
            <input id="f-education_level" className="sr" tabIndex={-1} readOnly /></Field>
        </>}

        {step === 2 && <>
          <Field id="f-query" label={t("f_query")}>
            <div className="area"><textarea id="f-query" rows="3" value={form.query} onChange={set("query")} placeholder={t("query_ph")} />
              <MicButton onText={(x) => setForm((f) => ({ ...f, query: (f.query ? f.query + " " : "") + x }))} /></div>
          </Field>
          <div className="chips">{CATS.map(([k, ic, q]) => (
            <button type="button" key={k} className={`chip ${form.query === q ? "on" : ""}`} onClick={() => setForm((f) => ({ ...f, query: q }))}><Icon name={ic} size={16} />{t(k)}</button>))}</div>
        </>}

        <div className="nav-row">
          {step > 0 ? <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}><Icon name="back" />{t("back")}</button> : <span />}
          <button className="btn primary xl" disabled={!!busy}>{step < total - 1 ? <>{t("next")}<Icon name="arrow" /></> : <><Icon name="search" />{t("find_schemes")}</>}</button>
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------- results
const GROUPS = [
  ["eligible_matches", "g_eligible", "green", "shieldCheck"],
  ["potential_matches", "g_potential", "green", "check"],
  ["needs_verification", "g_verify", "amber", "alert"],
  ["not_eligible", "g_not", "red", "x"],
  ["other_relevant", "g_other", "grey", "info"],
];

export function Results() {
  const { t, db, results: data, go, speech, locale } = useApp();
  const [filter, setFilter] = useState("all");
  const counts = GROUPS.map(([k]) => data[k].length);
  const total = counts.reduce((a, b) => a + b, 0);
  const good = counts[0] + counts[1];
  const names = GROUPS.slice(0, 2).flatMap(([k]) => data[k]).slice(0, 3).map((s) => s.name).join(", ");
  const summary = t("r_summary", { n: total, e: good, v: counts[2] }) + (names ? " " + names + "." : "");
  useEffect(() => { if (db.prefs.autoRead && !data._local) speech.say(summary, "summary"); }, []); // eslint-disable-line

  return (
    <section className="wrap page">
      <button className="link" onClick={() => go("find", { step: 0 })}><Icon name="back" size={18} />{t("edit_details")}</button>
      <div className="res-head">
        <div>
          <h1>{t("r_title")}</h1>
          <p className="muted">{data._local ? t("from_saved") + " · " : ""}{t("searched_on", { date: new Date(data.searched_at).toLocaleString(locale) })} · “{data.search_query}”</p>
        </div>
        {canSpeak && <button className="btn ghost" onClick={() => (speech.speakingKey === "summary" ? speech.stop() : speech.say(summary, "summary"))}>
          <Icon name={speech.speakingKey === "summary" ? "stop" : "speaker"} />{speech.speakingKey === "summary" ? t("stop") : t("listen_summary")}</button>}
      </div>

      <div className="scoreboard">
        {GROUPS.map(([k, label, tone, ic], i) => counts[i] > 0 && (
          <button key={k} className={`score ${tone} ${filter === k ? "on" : ""}`} onClick={() => setFilter(filter === k ? "all" : k)} aria-pressed={filter === k}>
            <Icon name={ic} size={20} /><b>{counts[i]}</b><span>{t(label)}</span>
          </button>
        ))}
      </div>

      <p className="alert note"><Icon name="info" size={18} />{data.disclaimer}</p>
      {data.warnings.map((w) => <p key={w} className="alert warn"><Icon name="alert" size={18} />{w}</p>)}
      <div className="verify-bar"><Icon name="shieldCheck" size={26} /><div><strong>{t("verify_t")}</strong><p>{t("verify_d")}</p></div>
        <a className="btn ghost" href={data.myscheme.search_url} target="_blank" rel="noreferrer">{t("open_site")}<Icon name="external" size={16} /></a></div>

      {total === 0 && <p className="empty">{t("r_none")}</p>}
      {GROUPS.map(([key, label, tone]) => (filter === "all" || filter === key) && data[key].length > 0 && (
        <div key={key} className="group">
          <h2 className={`gh ${tone}`}>{t(label)} <span className="count">{data[key].length}</span></h2>
          <div className="grid">{data[key].map((s) => <SchemeCard key={s.id || s.source_url + s.name} s={s} tone={tone} label={t(label)} />)}</div>
        </div>
      ))}
      <DataGov d={data.datagov} />
    </section>
  );
}

// ---------------------------------------------------------------- scheme card
export function SchemeCard({ s, tone, label }) {
  const { t, db, act, speech, notify, go, lang } = useApp();
  const [more, setMore] = useState(false);
  const [why, setWhy] = useState(false);
  const id = s.id;
  const saved = !!db.saved[id], tracked = !!db.tracker[id];
  const shown = (v) => (NOT_STATED.test(v) ? <span className="muted">—</span> : v);
  const speakText = () => [s.name, s.department, s.description, `${t("benefits")}: ${s.benefits}`, `${t("eligibility")}: ${s.eligibility}`,
    `${t("documents")}: ${s.documents}`, `${t("how_apply")}: ${s.application_process}`].filter((x) => x && !NOT_STATED.test(x)).join(". ");

  async function share() {
    const text = t("share_text", { name: s.name });
    try {
      if (navigator.share) return await navigator.share({ title: s.name, text, url: s.apply_url });
      await navigator.clipboard.writeText(`${text} ${s.apply_url}`); notify(t("t_copied"));
    } catch { window.open(`https://wa.me/?text=${encodeURIComponent(text + " " + s.apply_url)}`, "_blank", "noopener"); }
  }
  const host = (() => { try { return new URL(s.source_url).hostname.replace("www.", ""); } catch { return s.source_url; } })();
  const isOn = speech.speakingKey === id;

  return (
    <article className={`card scheme ${tone}`}>
      <div className="tags"><span className={`badge ${tone}`}>{label}</span><Trust trust={s.trust} /></div>
      <h3>{s.name}</h3>
      <p className="dept">{s.department && !NOT_STATED.test(s.department) ? s.department : host}</p>
      <p className="desc">{s.description}</p>
      <div className="benefit"><Icon name="rupee" size={20} /><div><h4>{t("benefits")}</h4><p>{shown(s.benefits)}</p></div></div>

      <div className="actions">
        {canSpeak && <button className={`act ${isOn ? "on" : ""}`} onClick={() => (isOn ? speech.stop() : speech.say(speakText(), id))}><Icon name={isOn ? "stop" : "speaker"} />{isOn ? t("stop") : t("listen")}</button>}
        <button className={`act ${saved ? "on" : ""}`} aria-pressed={saved} onClick={() => { act.toggleSave(s); notify(saved ? t("t_unsaved") : t("t_saved")); }}><Icon name="bookmark" fill={saved} />{saved ? t("saved_b") : t("save")}</button>
        <button className="act" onClick={share}><Icon name="share" />{t("share")}</button>
        <button className={`act ${tracked ? "on" : ""}`} onClick={() => { if (tracked) go("track"); else { act.track(s); notify(t("t_tracking")); } }}><Icon name="track" />{tracked ? t("tracking") : t("track_b")}</button>
      </div>

      <button className={`why-btn ${why ? "on" : ""}`} aria-expanded={why} onClick={() => setWhy(!why)}><Icon name="spark" size={18} />{why ? t("hide_explain") : t("explain")}<Icon name="chevron" size={18} className="chev" /></button>
      {why && <Explain s={s} />}

      {more && <div className="more">
        {[["eligibility", s.eligibility], ["documents", s.documents], ["how_apply", s.application_process]].map(([k, v]) => <div key={k} className="detail"><h4>{t(k)}</h4><p>{shown(v)}</p></div>)}
        {s.match_reason && <p className="reason">{s.match_reason}</p>}
      </div>}
      <button className="link center" onClick={() => setMore(!more)}>{more ? t("less") : t("details")}</button>

      <div className="card-foot"><a href={s.source_url} target="_blank" rel="noreferrer"><Icon name="link" size={14} /> {t("source")}: {host}</a><span>{s.search_date}</span></div>
      <a className="btn primary full" href={s.apply_url} target="_blank" rel="noreferrer">{t("apply_now")}<Icon name="external" size={16} /></a>
    </article>
  );
}

// Source verification badge: level, score and the plain reasons behind it.
function Trust({ trust }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  if (!trust) return null;
  const tone = trust.level === "official" ? "ok" : trust.level === "institutional" ? "mid" : "low";
  return (
    <span className={`trust ${tone}`}>
      <button className="trust-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={tone === "ok" ? "shieldCheck" : "shield"} size={16} />{t("trust_" + trust.level)}
      </button>
      {open && <span className="trust-pop" role="note">
        <span className="meter"><i style={{ width: `${trust.score}%` }} /></span>
        <ul>{trust.reasons.map((r) => <li key={r} className={r === "no_https" || r === "not_gov" ? "bad" : ""}>{t("tr_" + r, { n: trust.corroborated })}</li>)}</ul>
        {trust.level !== "official" && <b>{t("trust_caution")}</b>}
      </span>}
    </span>
  );
}

// Step-by-step eligibility explanation, rendered from structured steps so it works in every language.
function Explain({ s }) {
  const { t, go, speech } = useApp();
  const c = s.eligibility_check || {};
  const steps = c.steps || [];
  const pretty = (v) => { if (v == null || v === "") return "—"; return String(v).split(", ").map((x) => { const cap = x.charAt(0).toUpperCase() + x.slice(1); return t.v(cap) !== cap ? t.v(cap) : /^[a-z]/.test(x) ? title(x) : x; }).join(", "); };
  const counts = c.counts || { pass: 0, fail: 0, unknown: 0 };
  const verdict = !steps.length ? "ex_none" : counts.fail ? "ex_bad" : counts.unknown ? "ex_check" : "ex_good";
  const tone = verdict === "ex_good" ? "green" : verdict === "ex_bad" ? "red" : "amber";
  const icon = { pass: "check", fail: "x", unknown: "alert" };
  const read = () => speech.say([t(verdict), ...steps.map((x) => `${t("rule_" + x.rule)}: ${t("st_" + x.status)}. ${t("col_needs")} ${pretty(x.wanted)}. ${t("col_you")} ${pretty(x.mine)}.`)].join(" "), s.id + "-why");

  return (
    <div className="explain">
      <div className="ex-head"><h4>{t("ex_title")}</h4>
        {canSpeak && <button className="act sm" onClick={() => (speech.speakingKey === s.id + "-why" ? speech.stop() : read())}><Icon name="speaker" size={16} />{t("listen")}</button>}</div>
      <p className="muted small">{t("ex_intro")}</p>
      <ol className="ex-steps">
        {steps.map((x, i) => (
          <li key={i} className={x.status}>
            <span className="ex-ic"><Icon name={icon[x.status]} size={18} /></span>
            <div className="ex-body">
              <div className="ex-top"><b>{t("rule_" + x.rule)}</b><span className={`st ${x.status}`}>{t("st_" + x.status)}</span></div>
              <div className="ex-cmp"><span><small>{t("col_needs")}</small>{pretty(x.wanted)}</span><span><small>{t("col_you")}</small>{pretty(x.mine)}</span></div>
              {x.status === "unknown" && !x.mine && FIELD_STEP[x.field] !== undefined && <button className="link" onClick={() => go("find", { step: FIELD_STEP[x.field] })}>{t("add_detail")} →</button>}
            </div>
          </li>
        ))}
      </ol>
      <div className={`verdict ${tone}`}><Icon name={tone === "green" ? "shieldCheck" : tone === "red" ? "x" : "alert"} size={20} /><div><b>{t(verdict)}</b>
        {steps.length > 0 && <small>{t("ex_counts", { p: counts.pass, f: counts.fail, u: counts.unknown })}</small>}</div></div>
    </div>
  );
}

function DataGov({ d }) {
  const { t } = useApp();
  const cols = (d.fields || []).slice(0, 6);
  if (d.status !== "ok" && !d.datasets?.length) return null;
  return (
    <details className="group datagov"><summary><Icon name="file" size={18} />{t("datagov_t")}</summary>
      {(d.datasets || []).filter((x) => x.status !== "ok").map((x) => <p key={x.resource_id} className="alert warn">{x.message} <a href={x.source_url} target="_blank" rel="noreferrer">↗</a></p>)}
      {d.status === "ok" && <>
        <p className="muted">{d.title} · {d.total} · {d.datasets.length}</p>
        <div className="table-wrap"><table><thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{d.records.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c}>{String(r[c] ?? "")}</td>)}</tr>)}</tbody></table></div></>}
    </details>
  );
}
