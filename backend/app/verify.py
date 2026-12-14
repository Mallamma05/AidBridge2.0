"""Source verification: how much can a link be trusted?

Pure and offline: it looks only at the web address (and how many other official
sites repeat the same scheme name). Reason codes are translated by the frontend.

Levels
  official       a .gov.in / .nic.in site
  institutional  a university or research site (.ac.in, .edu.in, .res.in)
  unverified     anything else (kept, but never marked "eligible")
  suspicious     looks like a fake or hides where it goes (dropped from results)
"""
import ipaddress
import re
from urllib.parse import urlparse

GOV_EXACT = {"gov.in", "nic.in"}
GOV_SUFFIX = (".gov.in", ".nic.in")
INSTITUTIONAL_SUFFIX = (".ac.in", ".edu.in", ".res.in")
SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "rb.gy", "ow.ly", "shorturl.at"}


def host_of(url):
    try:
        return (urlparse(url or "").hostname or "").lower().rstrip(".")
    except ValueError:
        return ""


def is_official(url):
    """True only when the real hostname ends in gov.in or nic.in.

    (A plain text search for ".gov.in" in the URL is easy to fool:
    https://evil.com/?x=.gov.in would pass it.)
    """
    h = host_of(url)
    return h in GOV_EXACT or h.endswith(GOV_SUFFIX)


def _is_ip(host):
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


def _suspicious(url, host):
    parsed = urlparse(url)
    if not host or _is_ip(host) or "@" in (parsed.netloc or "") or "xn--" in host or host in SHORTENERS:
        return True
    if is_official(url) or host.endswith(INSTITUTIONAL_SUFFIX):
        return False
    # "gov.in" shown inside a name that is not really a gov.in site, e.g. gov.in.example.com
    if re.search(r"(^|\.)(gov|nic)\.in\.", host) or "gov-in" in host or "govin" in host:
        return True
    return False


def assess(url, corroborated=0):
    host = host_of(url)
    https = (urlparse(url or "").scheme or "").lower() == "https"
    reasons = []
    if _suspicious(url or "", host):
        return {"level": "suspicious", "score": 5, "reasons": ["lookalike"], "host": host, "corroborated": 0}
    if is_official(url):
        level, score = "official", 80
        reasons.append("gov_domain")
    elif host.endswith(INSTITUTIONAL_SUFFIX):
        level, score = "institutional", 55
        reasons.append("not_gov")
    else:
        level, score = "unverified", 30
        reasons.append("not_gov")
    if https:
        score += 8
        reasons.append("https_ok")
    else:
        score -= 15
        reasons.append("no_https")
    if corroborated:
        score += min(corroborated, 2) * 5
        reasons.append("corroborated")
    return {"level": level, "score": max(0, min(100, score)), "reasons": reasons,
            "host": host, "corroborated": corroborated}
