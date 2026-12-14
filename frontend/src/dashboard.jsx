import { useCallback, useEffect } from "react";
import { useApp } from "./ctx";
import { api } from "./api";
import { Icon } from "./icons";
import { SchemeCard } from "./pages";

const SHOW = [["age", "f_age"], ["state", "f_state"], ["occupation", "f_occ"], ["annual_income", "f_income"], ["category", "f_cat"], ["education_level", "f_edu"]];

export default function Dashboard() {
  const { t, lang, user, db, dash, setDash, flush, go, setResults, online } = useApp();
  const p = db.profile || {};
  const hasProfile = !!(p.age && p.state);
  const key = JSON.stringify(p) + lang;

  const load = useCallback(async () => {
    if (!hasProfile) return setDash({ status: "noprofile" });
    if (!online) return setDash((d) => (d?.data ? { ...d, status: "ok" } : { status: "error", error: t("t_offline") }));
    setDash((d) => ({ ...(d || {}), status: "loading" }));
    try {
      await flush(); // make sure the server has the newest details before it searches
      setDash({ status: "ok", data: await api(`/api/me/schemes?language=${lang}`), key });
    } catch (e) {
      setDash((d) => ({ ...(d || {}), status: "error", error: e.message === "network" ? t("err_generic") : e.message === "no_profile" ? t("dash_none_profile") : e.message }));
    }
  }, [hasProfile, online, lang, key, flush, setDash, t]);

  // Load on first visit after login, and again when the details or language change. Errors need a manual retry.
  useEffect(() => {
    if (!dash || (dash.status === "ok" && dash.key !== key) || (dash.status === "noprofile" && hasProfile)) load();
  }, [dash === null, dash?.status, key]); // eslint-disable-line

  const d = dash?.data;
  const good = d ? [...d.eligible_matches.map((s) => [s, "g_eligible"]), ...d.potential_matches.map((s) => [s, "g_potential"])] : [];
  const verify = d ? d.needs_verification : [];
  const list = good.length ? good : verify.slice(0, 4).map((s) => [s, "g_verify"]);
  const tone = (l) => (l === "g_verify" ? "amber" : "green");
  const nSaved = Object.keys(db.saved).length, nTrack = Object.keys(db.tracker).length;

  return (
    <section className="wrap page">
      <div className="dash-hero card">
        <div><p className="muted">{t("a_hello", { name: user.name })}</p><h1>{t("nav_me")}</h1></div>
        <div className="stats">
          {[["bookmark", nSaved, "dash_saved_n", "saved"], ["track", nTrack, "dash_track_n", "track"], ["search", db.history.length, "dash_searches_n", "saved"]].map(([ic, n, k, to]) => (
            <button key={k} className="stat" onClick={() => go(to)}><Icon name={ic} size={20} /><b>{n}</b><span>{t(k)}</span></button>))}
        </div>
      </div>

      <div className="dash-profile card">
        <h2><Icon name="user" size={20} />{t("dash_my_details")}</h2>
        {hasProfile ? <div className="chips">{SHOW.filter(([k]) => p[k]).map(([k, label]) => <span key={k} className="chip static"><small>{t(label)}</small> {t.v(p[k])}</span>)}</div> : <p className="muted">{t("dash_none_profile")}</p>}
        <button className="btn ghost" onClick={() => go("find", { step: 0 })}><Icon name={hasProfile ? "user" : "plus"} size={18} />{hasProfile ? t("dash_edit") : t("dash_add")}</button>
      </div>

      <div className="res-head"><div><h2 className="flush">{t("dash_avail")}</h2><p className="muted">{t("dash_avail_d")}</p></div>
        {hasProfile && <button className="btn ghost" disabled={dash?.status === "loading"} onClick={load}><Icon name="refresh" size={18} />{t("dash_refresh")}</button>}</div>

      {dash?.status === "noprofile" || !hasProfile ? (
        <div className="empty-state card"><Icon name="search" size={44} /><p>{t("dash_none_profile")}</p><button className="btn primary" onClick={() => go("find", { step: 0 })}><Icon name="plus" />{t("dash_add")}</button></div>
      ) : dash?.status === "error" ? (
        <div><p className="alert error" role="alert"><Icon name="alert" size={18} />{dash.error}</p><button className="btn ghost" onClick={load}><Icon name="refresh" size={18} />{t("dash_retry")}</button></div>
      ) : !d ? (
        <div className="card searching" role="status"><span className="spinner" /><p>{t("dash_loading")}</p><div className="skeleton" /><div className="skeleton" /></div>
      ) : <>
        <p className="alert note"><Icon name="info" size={18} />{t("dash_summary", { e: good.length, v: verify.length })}{dash.status === "loading" ? " …" : ""}</p>
        {list.length === 0 ? <p className="empty">{t("r_none")}</p> : <div className="grid">{list.map(([s, label]) => <SchemeCard key={s.id} s={s} tone={tone(label)} label={t(label)} />)}</div>}
        <button className="btn ghost center-btn" onClick={() => { setResults(d); go("results"); }}><Icon name="arrow" />{t("dash_view_all")}</button>
      </>}
    </section>
  );
}