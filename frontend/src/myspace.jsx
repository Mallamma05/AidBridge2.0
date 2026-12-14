import { useRef, useState } from "react";
import { useApp } from "./ctx";
import { Icon } from "./icons";
import { SchemeCard } from "./pages";
import { TRACK_STAGES, download, icsFor } from "./store";

const TONE = { eligible: "green", potential: "green", verify: "amber", not_eligible: "red", other: "grey" };
const GROUP_LABEL = { eligible: "g_eligible", potential: "g_potential", verify: "g_verify", not_eligible: "g_not", other: "g_other" };

// ---------------------------------------------------------------- Saved schemes + history + my details
export function Saved() {
  const { t, db, act, go, setForm, setStep, notify, locale } = useApp();
  const [sure, setSure] = useState(false);
  const fileRef = useRef();
  const saved = Object.values(db.saved).sort((a, b) => (b._savedAt || "").localeCompare(a._savedAt || ""));
  const prof = db.profile && Object.entries(db.profile).filter(([, v]) => v);

  const exportData = () => download(`aidbridge-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(db), "application/json");
  const importData = async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { const o = JSON.parse(await f.text()); if (o?.v !== 2) throw 0; act.importDb(o); notify(t("d_restored")); } catch { notify(t("d_bad_file")); }
  };
  const rerun = (h) => { setForm(h.form); go("find", { step: 2 }); };
  const labelFor = { age: "f_age", state: "f_state", district: "f_district", annual_income: "f_income", occupation: "f_occ", category: "f_cat", gender: "f_gender", education_level: "f_edu", name: "f_name" };

  return (
    <section className="wrap page">
      <h1><Icon name="bookmark" size={30} /> {t("d_title")}</h1>
      <p className="privacy"><Icon name="lock" size={16} />{t("d_sub")}</p>

      <h2>{t("d_saved")} <span className="count">{saved.length}</span></h2>
      {saved.length === 0 ? <p className="empty">{t("d_none_saved")}</p> :
        <div className="grid">{saved.map((s) => <SchemeCard key={s.id} s={s} tone={TONE[s.category] || "grey"} label={t(GROUP_LABEL[s.category] || "g_other")} />)}</div>}

      <h2>{t("d_history")}</h2>
      {db.history.length === 0 ? <p className="empty">{t("d_none_hist")}</p> : (
        <ul className="history">{db.history.map((h) => (
          <li key={h.id} className="card">
            <div><b>{h.form.query || "—"}</b><small>{new Date(h.at).toLocaleDateString(locale)} · {[h.form.state, t.v(h.form.occupation)].filter(Boolean).join(" · ")}</small></div>
            <button className="act" onClick={() => rerun(h)}><Icon name="refresh" />{t("d_rerun")}</button>
            <button className="icon-btn sm" onClick={() => act.dropHistory(h.id)} aria-label="delete"><Icon name="x" size={18} /></button>
          </li>))}</ul>)}

      <h2>{t("d_profile")}</h2>
      {prof?.length ? <dl className="card prof">{prof.map(([k, v]) => <div key={k}><dt>{t(labelFor[k] || k)}</dt><dd>{t.v(v)}</dd></div>)}</dl> : <p className="empty">{t("d_prof_none")}</p>}

      <div className="data-tools">
        <button className="btn ghost" onClick={exportData}><Icon name="download" />{t("d_export")}</button>
        <button className="btn ghost" onClick={() => fileRef.current.click()}><Icon name="upload" />{t("d_import")}</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importData} />
        <button className={`btn danger ${sure ? "armed" : ""}`} onClick={() => { if (sure) { act.clearAll(); setSure(false); } else { setSure(true); setTimeout(() => setSure(false), 4000); } }}>
          <Icon name="trash" />{sure ? t("d_clear_sure") : t("d_clear")}</button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Application tracker
export function Track() {
  const { t, db, act, go, notify, locale } = useApp();
  const items = Object.values(db.tracker).sort((a, b) => (b.log.at(-1)?.at || "").localeCompare(a.log.at(-1)?.at || ""));
  const stageCount = TRACK_STAGES.map((_, i) => items.filter((x) => !x.rejected && x.stage === i).length);
  const rejected = items.filter((x) => x.rejected).length;

  return (
    <section className="wrap page narrow">
      <h1><Icon name="track" size={30} /> {t("tk_title")}</h1>
      <p className="muted">{t("tk_sub")}</p>
      {items.length === 0 ? (
        <div className="empty-state card"><Icon name="track" size={44} /><p>{t("tk_none")}</p><button className="btn primary" onClick={() => go("saved")}><Icon name="bookmark" />{t("d_saved")}</button></div>
      ) : <>
        <div className="pipeline" aria-hidden="true">
          {TRACK_STAGES.map((s, i) => <div key={s} style={{ "--n": stageCount[i] }}><b>{stageCount[i]}</b><span>{t("stg_" + s)}</span></div>)}
          {rejected > 0 && <div className="rej"><b>{rejected}</b><span>{t("stg_rejected")}</span></div>}
        </div>
        {items.map((it) => <TrackCard key={it.id} it={it} />)}
      </>}
    </section>
  );
}

function TrackCard({ it }) {
  const { t, act, notify } = useApp();
  const patch = (p) => act.patchTrack(it.id, p);
  const move = (stage) => patch({ stage, rejected: false, log: [...it.log, { stage, at: new Date().toISOString() }],
    ...(stage === 2 && !it.appliedOn ? { appliedOn: new Date().toISOString().slice(0, 10) } : {}) });
  const toggleDoc = (i) => patch({ docs: it.docs.map((d, j) => (j === i ? { ...d, done: !d.done } : d)) });
  const done = it.docs.filter((d) => d.done).length;
  const remind = () => {
    if (!it.followUp) return notify(t("tk_follow") + " ?");
    download(`aidbridge-${it.id}.ics`, icsFor(`${t("tk_follow")}: ${it.name}`, it.followUp, `${it.apply_url}${it.appNo ? ` · ${t("tk_appno")}: ${it.appNo}` : ""}`), "text/calendar");
  };
  const last = TRACK_STAGES.length - 1;

  return (
    <article className={`card track ${it.rejected ? "rejected" : ""}`}>
      <div className="track-top"><div><h3>{it.name}</h3><p className="dept">{it.department && !/not stated/i.test(it.department) ? it.department : ""}</p></div>
        <span className={`badge ${it.rejected ? "red" : it.stage === last ? "green" : "blue"}`}>{it.rejected ? t("stg_rejected") : t("stg_" + TRACK_STAGES[it.stage])}</span></div>

      <ol className="timeline" aria-label={t("stg_" + TRACK_STAGES[it.stage])}>
        {TRACK_STAGES.map((s, i) => (
          <li key={s} className={it.rejected ? (i <= it.stage ? "done" : "") : i < it.stage ? "done" : i === it.stage ? "now" : ""}>
            <button onClick={() => move(i)} aria-label={t("stg_" + s)}><span className="dot">{i < it.stage || (i === it.stage && i === last && !it.rejected) ? <Icon name="check" size={14} /> : i + 1}</span><small>{t("stg_" + s)}</small></button>
          </li>))}
      </ol>

      <div className="track-btns">
        <button className="act" disabled={it.stage === 0} onClick={() => move(it.stage - 1)}><Icon name="back" size={18} />{t("tk_prev")}</button>
        <button className="btn primary" disabled={it.stage === last && !it.rejected} onClick={() => move(Math.min(it.stage + 1, last))}>{t("tk_next")}<Icon name="arrow" size={18} /></button>
      </div>

      {it.docs.length > 0 && (
        <div className="checklist"><h4>{t("tk_docs")} <span className="count">{done}/{it.docs.length}</span></h4>
          <div className="bar"><i style={{ width: `${(done / it.docs.length) * 100}%` }} /></div>
          {it.docs.map((d, i) => <label key={i} className={d.done ? "done" : ""}><input type="checkbox" checked={d.done} onChange={() => toggleDoc(i)} /><span className="box"><Icon name="check" size={14} /></span>{d.name}</label>)}</div>)}

      <div className="track-form">
        <label>{t("tk_appno")}<input value={it.appNo} onChange={(e) => patch({ appNo: e.target.value })} /></label>
        <label>{t("tk_appdate")}<input type="date" value={it.appliedOn} onChange={(e) => patch({ appliedOn: e.target.value })} /></label>
        <label>{t("tk_follow")}<input type="date" value={it.followUp} onChange={(e) => patch({ followUp: e.target.value })} /></label>
        <label className="wide">{t("tk_notes")}<textarea rows="2" value={it.notes} onChange={(e) => patch({ notes: e.target.value })} /></label>
      </div>

      <div className="track-btns wrap-btns">
        <button className="act" onClick={remind}><Icon name="calendar" />{t("tk_remind")}</button>
        <a className="act" href={it.apply_url} target="_blank" rel="noreferrer"><Icon name="external" />{t("tk_open")}</a>
        <button className="act" onClick={() => patch({ rejected: !it.rejected })}><Icon name={it.rejected ? "refresh" : "x"} />{it.rejected ? t("tk_reopen") : t("tk_reject")}</button>
        <button className="act danger" onClick={() => act.untrack(it.id)}><Icon name="trash" />{t("tk_remove")}</button>
      </div>
      <p className="muted small">{new Date(it.log.at(-1).at).toLocaleString()}</p>
    </article>
  );
}
