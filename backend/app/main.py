"""AidBridge - Module 1: Scheme Discovery API."""
import hashlib
import io
import json
import logging
import re
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

import requests
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field
from pypdf import PdfReader
from starlette.concurrency import run_in_threadpool

from . import auth, datagov, ocr, verify
from .config import (configuration_summary, env, gemini_models, llm_configured,
                     openai_model, print_configuration_status)
from .constants import LANGUAGES, OCCUPATIONS, STATES
from .eligibility import evaluate

log = logging.getLogger("aidbridge")

MYSCHEME = "https://www.myscheme.gov.in"
OFFICIAL_DOMAINS = ["myscheme.gov.in", "gov.in", "nic.in"]
GROUPS = ("eligible", "potential", "verify", "not_eligible", "other")
NOT_FOUND = "Not stated in source - check the official page."


@asynccontextmanager
async def lifespan(_app):
    print_configuration_status()
    yield


app = FastAPI(title="AidBridge Scheme Discovery API", version="2.0.0", lifespan=lifespan)
# Smaller responses = faster on slow mobile networks.
app.add_middleware(GZipMiddleware, minimum_size=800)
app.add_middleware(CORSMiddleware, allow_origins=env("CORS_ORIGINS", "http://localhost:5173").split(","),
                   allow_methods=["*"], allow_headers=["*"])

app.include_router(auth.router)  # /api/auth/*, /api/me*
class SchemeQuery(BaseModel):
    query: str = "Government schemes"
    state: str | None = None
    district: str | None = None
    age: int | None = None
    gender: str | None = None
    annual_income: float | None = None
    occupation: str | None = None
    category: str | None = None
    education_level: str | None = None
    name: str | None = None
    language: str | None = None  # UI language code: en, hi, bn, ta, te


class TextIn(BaseModel):
    text: str = Field(max_length=2000)
    language: str | None = None


def http_error(e):
    """Short error text that never includes URLs (which may contain keys)."""
    code = getattr(getattr(e, "response", None), "status_code", None)
    return f"HTTP {code}" if code else "network error"


# ---------- AI (Gemini first, OpenAI as fallback, via plain REST) ----------
class LLMUnavailable(Exception):
    """AI could not answer. The message has status codes only, never keys."""


class ModelMissing(Exception):
    """This Gemini model name is not open to the key's account."""


def _json_from(text):
    return json.loads(text.strip().removeprefix("```json").removesuffix("```"))


def _gemini(prompt, model):
    r = requests.post(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                      headers={"x-goog-api-key": env("GEMINI_API_KEY")},
                      json={"contents": [{"parts": [{"text": prompt}]}],
                            "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"}},
                      timeout=90)
    if r.status_code == 404 and "model" in r.text.lower():
        raise ModelMissing(model)
    r.raise_for_status()
    return _json_from(r.json()["candidates"][0]["content"]["parts"][0]["text"])


def _openai(prompt):
    r = requests.post("https://api.openai.com/v1/chat/completions",
                      headers={"Authorization": f"Bearer {env('OPENAI_API_KEY')}"},
                      json={"model": openai_model(), "temperature": 0.1,
                            "response_format": {"type": "json_object"},
                            "messages": [{"role": "user", "content": prompt}]},
                      timeout=90)
    r.raise_for_status()
    return _json_from(r.json()["choices"][0]["message"]["content"])


def ask_llm(prompt):
    """Send a prompt, get JSON back. Returns None when no AI key is set.

    Gemini is tried with the configured model, then the fallback names.
    If Gemini cannot answer, OpenAI is tried when its key is set.
    """
    problems = []
    if env("GEMINI_API_KEY"):
        for model in gemini_models():
            try:
                return _gemini(prompt, model)
            except ModelMissing:
                problems.append(f"Gemini model {model} is not available")
            except (requests.RequestException, ValueError, KeyError, IndexError) as e:
                problems.append(f"Gemini failed ({http_error(e)})")
                break
    if env("OPENAI_API_KEY"):
        try:
            return _openai(prompt)
        except (requests.RequestException, ValueError, KeyError, IndexError) as e:
            problems.append(f"OpenAI failed ({http_error(e)})")
    if problems:
        log.warning("AI providers failed: %s", "; ".join(problems))
        raise LLMUnavailable("; ".join(problems))
    return None


# ---------- External sources ----------
def tavily_search(query, domains=None):
    body = {"query": query, "search_depth": "advanced", "max_results": 8}
    if domains:
        body["include_domains"] = domains
    r = requests.post("https://api.tavily.com/search", json=body, timeout=45,
                      headers={"Authorization": f"Bearer {env('TAVILY_API_KEY')}"})
    r.raise_for_status()
    return r.json().get("results", [])


# ---------- Scheme cards ----------
is_official = verify.is_official

LLM_PROMPT = """You help Indian citizens find government schemes.
Citizen profile: {profile}
Search results: {sources}

Using ONLY the search results, list each distinct government scheme they describe.
Rules: never invent facts, amounts, documents or links. If a detail is missing write "{missing}".
Use simple language. Do not decide who is eligible. Only report rules that a source states.
{language_rule}

In "criteria" copy only the rules the source states, else use null or an empty list:
min_age (number|null), max_age (number|null), max_income (yearly rupees as number|null),
gender ("female"|"male"|null), states (list of state names or []),
occupations (list of lowercase words like ["farmer"] or []),
education_levels (list or []), categories (list like ["sc","st"] or []).
Criteria values always stay in English.

Return JSON: {{"schemes": [{{"name": "", "department": "", "description": "", "benefits": "",
"eligibility": "", "documents": "", "application_process": "", "apply_url": "",
"source_index": 0, "match_reason": "", "criteria": {{}}}}]}}"""


def language_rule(code):
    name = LANGUAGES.get(code or "en", "English")
    if name == "English":
        return ""
    return (f"Write description, benefits, eligibility, documents, application_process and match_reason in {name}, "
            f"in very simple words. Keep scheme names, department names, URLs and the criteria values in English.")


def scheme_id(url, name):
    return hashlib.sha1(f"{url}|{name}".encode("utf-8")).hexdigest()[:12]


def corroboration(name, url, results):
    """How many OTHER official sites mention this scheme by name."""
    n = (name or "").lower().strip()
    if len(n) < 6:
        return 0
    host = verify.host_of(url)
    hosts = {verify.host_of(r["url"]) for r in results
             if verify.is_official(r["url"]) and verify.host_of(r["url"]) != host
             and n in f"{r.get('title', '')} {r.get('content', '')}".lower()}
    return len(hosts)


def build_schemes(profile, results, searched_at, warnings, language=None):
    if not results:
        return []
    urls = {r["url"] for r in results}
    date = lambda r: (r.get("published_date") or searched_at)[:10]
    ai = None
    if llm_configured():
        sources = [{"index": i, "title": r.get("title", ""), "url": r["url"], "text": r.get("content", "")[:1500]}
                   for i, r in enumerate(results)]
        prompt = LLM_PROMPT.format(profile=json.dumps(profile), sources=json.dumps(sources), missing=NOT_FOUND,
                                   language_rule=language_rule(language))
        try:
            ai = ask_llm(prompt)
        except LLMUnavailable as e:
            warnings.append(f"AI summary failed ({e}), so raw search results are shown instead.")
    else:
        warnings.append("No AI key set (GEMINI_API_KEY or OPENAI_API_KEY), so raw search results are shown.")

    cards = []
    if ai:
        for s in ai.get("schemes", []):
            i = s.get("source_index")
            if not isinstance(i, int) or not 0 <= i < len(results):
                continue  # drop anything not tied to a real source
            url = results[i]["url"]
            name = s.get("name") or NOT_FOUND
            trust = verify.assess(url, corroboration(name, url, results))
            check = evaluate(profile, s.get("criteria"))
            category = check["status"]
            if category in ("eligible", "potential") and trust["level"] != "official":
                category = "verify"  # only official pages can make a scheme "eligible"
            cards.append({k: s.get(k) or NOT_FOUND for k in
                          ("name", "department", "description", "benefits", "eligibility",
                           "documents", "application_process")} | {
                "id": scheme_id(url, name),
                "match_reason": s.get("match_reason", ""), "category": category,
                "eligibility_check": check, "criteria": s.get("criteria") or {},
                "source_url": url, "apply_url": s.get("apply_url") if s.get("apply_url") in urls else url,
                "official": trust["level"] == "official", "trust": trust, "search_date": date(results[i])})
        return cards
    for r in results:
        trust = verify.assess(r["url"], corroboration(r.get("title", ""), r["url"], results))
        cards.append({"id": scheme_id(r["url"], r.get("title", "")), "name": r.get("title", "Untitled"),
                      "department": NOT_FOUND, "description": r.get("content", "")[:400], "benefits": NOT_FOUND,
                      "eligibility": NOT_FOUND, "documents": NOT_FOUND, "application_process": NOT_FOUND,
                      "match_reason": "", "category": "verify" if trust["level"] == "official" else "other",
                      "eligibility_check": {"status": "verify", "checked": [], "failed": [], "unknown": [],
                                            "steps": [], "stated": 0, "counts": {"pass": 0, "fail": 0, "unknown": 0},
                                            "reasons": ["No AI summary, so no eligibility rules were read."]},
                      "source_url": r["url"], "apply_url": r["url"], "official": trust["level"] == "official",
                      "trust": trust, "search_date": date(r)})
    return cards


# ---------- Search cache (saves Tavily/AI calls and makes repeat searches instant) ----------
_CACHE = {}


def cache_ttl():
    try:
        return int(env("SEARCH_CACHE_SECONDS", "21600"))  # 6 hours; 0 turns the cache off
    except ValueError:
        return 21600


def cache_get(key):
    hit = _CACHE.get(key)
    if hit and time.time() - hit[0] < cache_ttl():
        return hit[1]
    _CACHE.pop(key, None)
    return None


def cache_put(key, value):
    if cache_ttl() <= 0:
        return
    if len(_CACHE) >= 100:
        _CACHE.pop(min(_CACHE, key=lambda k: _CACHE[k][0]))
    _CACHE[key] = (time.time(), value)


# ---------- Profile extraction (pattern matching first, AI on top) ----------
OCC_WORDS = {"Farmer": r"farmer|farming|kisan|cultivat", "Student": r"student|studying|college|school",
             "Daily wage worker": r"daily wage|labou?rer|wage worker", "Self-employed": r"self[- ]employed|shop|business",
             "Homemaker": r"homemaker|housewife|home maker", "Unemployed": r"unemployed|jobless|no job",
             "Retired": r"retired|pensioner", "Salaried": r"salaried|employee|job in"}


def _lakh(num, unit):
    try:
        v = float(num.replace(",", ""))
    except ValueError:
        return ""
    unit = (unit or "").lower()
    v *= 100000 if unit.startswith("lakh") else 1000 if unit in ("thousand", "k", "hazar", "hazaar") else 1
    return str(int(v))


def extract_profile(text):
    """Returns (profile dict of strings, method)."""
    grab = lambda p: (m.group(1).strip() if (m := re.search(p, text, re.I)) else "")
    low = text.lower()
    income = grab(r"income[^\d\n]{0,25}([\d,]{3,})").replace(",", "")
    if not income and (m := re.search(r"(?:income|earn\w*|salary)[^\d\n]{0,25}([\d,\.]+)\s*(lakhs?|thousand|k|hazaa?r)?", text, re.I)):
        income = _lakh(m.group(1).rstrip("."), m.group(2))
    profile = {
        "name": grab(r"\bname\s*[:\-]\s*([A-Za-z .]{2,40})"),
        "age": grab(r"\bage\s*(?:is)?\s*[:\-]?\s*(\d{1,3})") or grab(r"\b(\d{1,3})\s*(?:years?|yrs?)\s*old"),
        "state": grab(r"\bstate\s*[:\-]\s*([A-Za-z &]{2,40})") or
                 next((st for st in sorted(STATES, key=len, reverse=True) if st.lower() in low), ""),
        "district": grab(r"\bdistrict\s*[:\-]\s*([A-Za-z ]{2,30})"),
        "annual_income": income,
        "occupation": grab(r"\boccupation\s*[:\-]\s*([A-Za-z ]{2,30})") or
                      next((o for o, p in OCC_WORDS.items() if re.search(p, low)), ""),
        "category": next((c for c in ("OBC", "SC", "ST", "EWS", "General") if re.search(rf"\b{c}\b", text)), ""),
        "gender": "Female" if re.search(r"\b(female|woman|girl|mahila)\b", low) else
                  "Male" if re.search(r"\b(male|man|boy)\b", low) else "",
        "education_level": grab(r"(?:education|qualification)\s*[:\-]\s*([A-Za-z0-9 .()]{2,40})"),
        "query": "",
    }
    method = "pattern matching"
    try:
        ai = ask_llm(f"Extract these fields from the text (it may be spoken, in any Indian language) as JSON with "
                     f"string values, empty string if absent. Do not guess. Write values in English. "
                     f"annual_income as digits only, in rupees. state must be one of {STATES}. "
                     f"occupation should be one of {OCCUPATIONS} when it fits. gender is Female, Male or Other. "
                     f"Fields: {list(profile)}. 'query' = the scheme need described, if any, in English.\n"
                     f"Text:\n{text[:6000]}")
        if ai:
            profile = {k: str(ai.get(k) or profile[k]) for k in profile}
            method = "AI"
    except LLMUnavailable as e:
        log.info("Profile extraction used pattern matching only: %s", e)
    return profile, method


# ---------- Endpoints ----------
@app.get("/api/health")
def health():
    s = configuration_summary()
    return {"status": "ok", "configured": {
        "tavily": s["tavily"], "llm": s["llm"], "datagov": s["datagov"], "ocr": ocr.available()}}


IMAGE_EXT = (".png", ".jpg", ".jpeg", ".webp")


@app.post("/api/profile/pdf")  # old name, kept so existing clients keep working
@app.post("/api/profile/document")
async def profile_from_document(file: UploadFile = File(...)):
    """Read a PDF (text or scanned) or a photo of a document and pull out profile details."""
    name = (file.filename or "").lower()
    is_pdf, is_image = name.endswith(".pdf"), name.endswith(IMAGE_EXT)
    if not (is_pdf or is_image):
        raise HTTPException(400, "Please upload a PDF or a photo (PNG, JPG, WEBP).")
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, "The file is larger than 8 MB.")

    text, pages, used_ocr, confidence, warnings = "", 1, False, None, []
    if is_pdf:
        try:
            reader = PdfReader(io.BytesIO(data))
            pages = len(reader.pages)
            text = "\n".join((p.extract_text() or "") for p in reader.pages[:10]).strip()
        except Exception:
            raise HTTPException(400, "This file is not a valid PDF, or it is password-protected.")
    if len(text) < 20:  # scanned PDF or photo -> OCR
        if not ocr.available():
            raise HTTPException(422, "This looks like a scan or photo, and OCR is not set up on this server. "
                                     "Install Tesseract (see README) or fill in the form by hand or by voice.")
        try:
            fn = ocr.pdf_to_text if is_pdf else ocr.image_to_text
            text, confidence, pages = await run_in_threadpool(fn, data)
        except ocr.OCRError as e:
            raise HTTPException(422, str(e))
        used_ocr = True
        if len(text) < 20:
            raise HTTPException(422, "No readable text found. Try a clearer, well-lit, straight photo.")
        if confidence is not None and confidence < 60:
            warnings.append("The scan was hard to read. Please check every detail below.")

    profile, method = await run_in_threadpool(extract_profile, text)
    return {"filename": file.filename, "pages": pages, "text": text[:4000], "profile": profile,
            "method": ("OCR + " if used_ocr else "") + method, "ocr": used_ocr,
            "ocr_confidence": round(confidence) if confidence is not None else None, "warnings": warnings}


@app.post("/api/profile/text")
async def profile_from_text(body: TextIn):
    """Turn a spoken or typed sentence into profile fields ("I am a 45 year old farmer from Bihar...")."""
    text = body.text.strip()
    if len(text) < 3:
        raise HTTPException(400, "Nothing to read.")
    profile, method = await run_in_threadpool(extract_profile, text)
    return {"profile": profile, "method": method}


@app.post("/api/schemes/search")
def search_schemes(q: SchemeQuery):
    warnings, results = [], []
    searched_at = datetime.now(timezone.utc).isoformat()
    profile = q.model_dump(exclude_none=True, exclude={"name", "language"})
    query = " ".join(str(x) for x in [q.query, "government scheme India", q.state, q.occupation,
                                      q.category, q.education_level] if x)
    key = hashlib.sha1(json.dumps([profile, q.language], sort_keys=True).encode()).hexdigest()
    if (hit := cache_get(key)):
        return {**hit, "cached": True}

    if not env("TAVILY_API_KEY"):
        warnings.append("Live search is off: add TAVILY_API_KEY to backend/.env.")
    else:
        try:
            results = tavily_search(query, OFFICIAL_DOMAINS)  # official domains first
            if len(results) < 4:
                seen = {r["url"] for r in results}
                results += [r for r in tavily_search(query) if r["url"] not in seen]
        except requests.RequestException as e:
            warnings.append(f"Tavily search failed ({http_error(e)}).")

    # Stronger source verification: drop links that look fake, and say so.
    safe = [r for r in results if verify.assess(r["url"])["level"] != "suspicious"]
    if len(safe) < len(results):
        warnings.append(f"{len(results) - len(safe)} result(s) were hidden because the web address looked "
                        f"unsafe or pretended to be a government site.")
    results = safe
    # Official pages first, so they are never cut off by the 10-result limit.
    results.sort(key=lambda r: not verify.is_official(r["url"]))

    schemes = build_schemes(profile, results[:10], searched_at, warnings, q.language)
    pick = lambda c: [s for s in schemes if s["category"] == c]
    out = {
        "profile": profile, "search_query": query, "searched_at": searched_at, "language": q.language or "en",
        "eligible_matches": pick("eligible"), "potential_matches": pick("potential"),
        "needs_verification": pick("verify"), "not_eligible": pick("not_eligible"),
        "other_relevant": pick("other"),
        "datagov": datagov.collect(q.state or ""),
        "myscheme": {"portal": MYSCHEME, "search_url": f"{MYSCHEME}/search",
                     "note": "myScheme has no documented public API. Use the portal to verify schemes."},
        "warnings": warnings,
        "disclaimer": "These are possible matches from public sources, not confirmed eligibility. "
                      "Eligibility checks use only rules written on the official page. "
                      "Always confirm with the official department before applying.",
        "cached": False,
    }
    if schemes and not warnings:  # never cache a failed or partial answer
        cache_put(key, out)
    return out

@app.get("/api/me/schemes")
def my_schemes(language: str | None = None, user=Depends(auth.current_user)):
    """The logged-in person's schemes, found from the profile saved in their account."""
    d = auth.load_data(user)
    p = d.get("profile") or {}
    try:
        age = int(float(p.get("age")))
        income = float(p["annual_income"]) if str(p.get("annual_income") or "").strip() else None
    except (TypeError, ValueError):
        age, income = None, None
    if not (age and p.get("state")):
        raise HTTPException(409, "no_profile")
    last = next((h.get("form", {}).get("query") for h in d["history"] if h.get("form", {}).get("query")), "")
    q = SchemeQuery(query=last or "government welfare schemes and benefits", age=age, annual_income=income,
                    language=language, **{k: (p.get(k) or None) for k in
                    ("state", "district", "gender", "occupation", "category", "education_level", "name")})
    return search_schemes(q)