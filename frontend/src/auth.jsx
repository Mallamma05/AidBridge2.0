import { useState } from "react";
import { useApp } from "./ctx";
import { api } from "./api";
import { Icon } from "./icons";

const ERR = { bad_credentials: "a_err_creds", email_exists: "a_err_exists", weak_password: "a_err_short", bad_email: "a_err_email", rate_limited: "a_wait" };

export default function AuthPage() {
  const { t, signIn, online } = useApp();
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reg = mode === "register";
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setErr("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.trim())) return setErr(t("a_err_email"));
    if (reg && f.password.length < 8) return setErr(t("a_err_short"));
    if (!online) return setErr(t("t_offline"));
    setBusy(true);
    try {
      const body = reg ? f : { email: f.email, password: f.password };
      signIn(await api(`/api/auth/${reg ? "register" : "login"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    } catch (x) {
      setErr(x.message === "network" ? t("err_generic") : ERR[x.message] ? t(ERR[x.message]) : x.message);
    } finally { setBusy(false); }
  }

  return (
    <section className="wrap page auth-wrap">
      <form className="card authcard" onSubmit={submit} noValidate>
        <span className="auth-ic"><Icon name="user" size={30} /></span>
        <h1>{reg ? t("a_reg_t") : t("a_login_t")}</h1>
        <p className="muted">{reg ? t("a_reg_d") : t("a_login_d")}</p>

        {reg && <div className="field"><label htmlFor="a-name">{t("a_name")}</label><input id="a-name" value={f.name} onChange={set("name")} autoComplete="name" /></div>}
        <div className="field"><label htmlFor="a-email">{t("a_email")}</label><input id="a-email" type="email" inputMode="email" value={f.email} onChange={set("email")} autoComplete="email" autoCapitalize="none" /></div>
        <div className="field"><label htmlFor="a-pw">{t("a_password")}</label>
          <div className="pw-row"><input id="a-pw" type={show ? "text" : "password"} value={f.password} onChange={set("password")} autoComplete={reg ? "new-password" : "current-password"} />
            <button type="button" className="btn ghost sm" onClick={() => setShow(!show)}>{show ? t("a_hide") : t("a_show")}</button></div>
          {reg && <span className="hint muted">{t("a_pw_hint")}</span>}</div>

        {err && <p className="alert error" role="alert"><Icon name="alert" size={18} />{err}</p>}
        <button className="btn primary xl full" disabled={busy}>{busy ? <span className="spinner" /> : <Icon name="lock" size={20} />}{reg ? t("a_register") : t("a_login")}</button>
        <button type="button" className="link center" onClick={() => { setMode(reg ? "login" : "register"); setErr(""); }}>{reg ? t("a_have") : t("a_new")}</button>
        <p className="privacy"><Icon name="shield" size={16} />{t("a_privacy")}</p>
      </form>
    </section>
  );
}