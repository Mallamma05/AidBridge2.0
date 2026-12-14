# AidBridge v2: limitations and how they were solved

| Existing limitation | What was built | Where |
|---|---|---|
| PDF extraction doesn't support scanned PDFs | **OCR** with Tesseract: scanned PDFs *and* phone photos (camera button). Image clean-up, confidence score, low-confidence warning, only installed language packs are used, app still runs without OCR. | `backend/app/ocr.py`, `POST /api/profile/document` |
| Difficult for rural users | **Simple multilingual interface**: English, Hindi, Bengali, Tamil, Telugu. Big tap targets, chips instead of typing, 3-step wizard, category tiles with icons, Indian-style money readout (₹ 1,20,000 · 1.2 lakh), bottom tab bar on phones. AI summaries are also written in the chosen language. | `frontend/src/i18n.js`, `pages.jsx` |
| Limited accessibility | **Voice input** (speak a field, or speak all details at once: "I am 45, a farmer from Bihar…" → `POST /api/profile/text`) and **text-to-speech** for any scheme, the results summary and the eligibility explanation. Text size, high-contrast mode, keyboard focus, screen-reader labels. | `voice.js`, `App.jsx` |
| Search results may include unofficial sources | **Stronger source verification**: real hostname check (old check was fooled by `evil.com/?x=.gov.in`), look-alike/IP/shortener domains are removed, trust score and plain reasons per source, cross-confirmation by other official sites, and only official pages can mark a scheme "eligible". | `backend/app/verify.py` |
| No saved scheme history | **Personal dashboard** ("Saved"): bookmarks, past searches with "search again", saved details, backup/restore file. Stored on the device only. | `myspace.jsx`, `store.js` |
| Users may not understand eligibility | **Step-by-step eligibility explanation**: every rule from the official page shown as *Scheme needs vs You* with Matches / Does not match / Please check, a verdict, "add this detail" shortcuts, and read-aloud. Still deterministic: no AI guesses. | `eligibility.py` (`steps`), `Explain` in `pages.jsx` |
| Internet dependency | **Low-bandwidth support**: installable PWA with offline app shell, last results kept offline, Lite mode (no images/animations), system fonts (no font download), gzip responses, server-side search cache (saves API calls), data-saver auto-detect. | `public/sw.js`, `manifest.webmanifest`, `main.py` |
| No application progress tracking | **Application tracker**: Found → Documents ready → Applied → Under review → Approved (or Rejected), application number, dates, notes, auto-built document checklist, calendar reminder (.ics). | `myspace.jsx` |

## Notes
- Saved items, tracker and history never leave the phone. Clearing browser data erases them, so use Back up.
- Voice recognition depends on the browser (Chrome/Edge/Samsung Internet work best; Firefox has no speech input). Read-aloud needs a voice for the language installed on the phone.
- Microphone, install and offline need HTTPS (localhost is fine for testing).
- Translations were written carefully but should be reviewed by native speakers.
