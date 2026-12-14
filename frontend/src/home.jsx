import { useState } from "react";
import { useApp } from "./ctx";
import { BridgeArt, Icon } from "./icons";
import { canListen, listen } from "./voice";

export const CATS = [
  ["c_farm", "farm", "Farmer and agriculture support schemes"],
  ["c_edu", "book", "Scholarship and education schemes"],
  ["c_health", "heart", "Health insurance and medical support schemes"],
  ["c_home", "home", "Housing and home loan schemes"],
  ["c_women", "woman", "Schemes for women empowerment and welfare"],
  ["c_job", "briefcase", "Employment and skill training schemes"],
  ["c_money", "rupee", "Pension and financial assistance schemes"],
  ["c_biz", "store", "Small business and self-employment loan schemes"],
];

// Jump to the last step when we already know the person's details, else start from the top.
export function useStartFind() {
  const { form, setForm, go } = useApp();
  return (query) => {
    const known = form.age && form.state && form.annual_income && form.occupation && form.education_level;
    if (query) setForm((f) => ({ ...f, query }));
    go("find", { step: known && query ? 2 : 0 });
  };
}

export default function Home() {
  const { t, lang, notify } = useApp();
  const start = useStartFind();
  const [on, setOn] = useState(false);

  const speak = () => {
    if (!canListen) return notify(t("t_no_mic"));
    setOn(true);
    listen(lang, { onText: (x) => start(x), onEnd: () => setOn(false), onError: () => notify(t("t_voice_err")) });
  };

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <span className="pill"><Icon name="shieldCheck" size={16} />{t("hero_pill")}</span>
            <h1>{t("hero_title")}</h1>
            <p className="lead">{t("hero_sub")}</p>
            <div className="cta-row">
              <button className={`btn xl voice ${on ? "live" : ""}`} onClick={speak}><Icon name="mic" size={26} />{on ? t("listening") : t("speak_need")}</button>
              <button className="btn xl ghost" onClick={() => start()}>{t("start_form")}<Icon name="arrow" /></button>
            </div>
          </div>
          <BridgeArt />
        </div>
      </section>

      <section className="wrap block">
        <h2>{t("cats_title")}</h2>
        <div className="cats">
          {CATS.map(([k, ic, q], i) => (
            <button key={k} className="cat" style={{ "--i": i }} onClick={() => start(q)}>
              <span className="cat-ic"><Icon name={ic} size={30} /></span>{t(k)}
            </button>
          ))}
        </div>
      </section>

      <section className="how">
        <div className="wrap block">
          <h2>{t("how_title")}</h2>
          <ol className="path">
            {[["mic", "how1"], ["shieldCheck", "how2"], ["check", "how3"]].map(([ic, k], i) => (
              <li key={k}><span className="path-no">{i + 1}</span><span className="path-ic"><Icon name={ic} size={26} /></span><h3>{t(k + "_t")}</h3><p>{t(k + "_d")}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <section className="wrap block">
        <h2>{t("why_title")}</h2>
        <div className="why">
          {[["shield", "why1"], ["speaker", "why2"], ["lock", "why3"]].map(([ic, k]) => (
            <div key={k} className="why-card"><Icon name={ic} size={28} /><h3>{t(k + "_t")}</h3><p>{t(k + "_d")}</p></div>
          ))}
        </div>
      </section>
    </>
  );
}
