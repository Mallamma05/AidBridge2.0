// Voice in (speech recognition) and voice out (text-to-speech) using the browser's own engines.
// Nothing is uploaded for TTS; recognition uses the browser/OS speech service.
import { useCallback, useEffect, useRef, useState } from "react";

export const LANG_TAG = { en: "en-IN", hi: "hi-IN", bn: "bn-IN", ta: "ta-IN", te: "te-IN", kn: "kn-IN" };
const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const canListen = !!SR;
export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

export function listen(lang, { onText, onEnd, onError }) {
  if (!SR) return () => {};
  const r = new SR();
  r.lang = LANG_TAG[lang] || "en-IN";
  r.interimResults = false;
  r.maxAlternatives = 1;
  r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(" ").trim());
  r.onerror = (e) => onError?.(e.error);
  r.onend = () => onEnd?.();
  try { r.start(); } catch { onEnd?.(); }
  return () => { try { r.stop(); } catch { /* already stopped */ } };
}

const chunks = (text) => String(text).replace(/\s+/g, " ").match(/[^.!?।]+[.!?।]?/g)?.map((x) => x.trim()).filter(Boolean) || [];

// Chrome silently stops long utterances, so speak sentence by sentence.
export function useSpeech(lang, onNoVoice) {
  const [key, setKey] = useState(null);
  const run = useRef(0);
  const stop = useCallback(() => { run.current++; if (canSpeak) speechSynthesis.cancel(); setKey(null); }, []);
  useEffect(() => stop, [stop]);
  const say = useCallback((text, id = "x") => {
    if (!canSpeak || !text) return;
    stop();
    const me = ++run.current;
    const tag = LANG_TAG[lang] || "en-IN";
    const voices = speechSynthesis.getVoices();
    const voice = voices.find((v) => v.lang === tag) || voices.find((v) => v.lang.startsWith(tag.slice(0, 2)));
    if (!voice && voices.length && lang !== "en") onNoVoice?.();
    const parts = chunks(text);
    setKey(id);
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = tag; if (voice) u.voice = voice; u.rate = 0.92;
      u.onend = () => { if (i === parts.length - 1 && run.current === me) setKey(null); };
      u.onerror = () => { if (run.current === me) setKey(null); };
      speechSynthesis.speak(u);
    });
  }, [lang, stop, onNoVoice]);
  return { speakingKey: key, say, stop };
}
