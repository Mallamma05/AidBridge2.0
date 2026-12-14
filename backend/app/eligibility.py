"""Deterministic eligibility checks.

The AI only reports the rules that the official page states. This module
compares those rules with the user profile, so the result is repeatable and
never invented. A rule that is not stated is never assumed.

Besides the plain lists (`checked`, `failed`, `unknown`) every rule also becomes a
structured step: {rule, status, field, mine, wanted, text}. The frontend turns those
into a step-by-step explanation in the user's language.

Status values:
  eligible      all stated rules pass
  potential     some stated rules pass, nothing fails
  verify        a stated rule needs data we do not have, or no rule is stated
  not_eligible  a stated rule clearly fails
"""
NOT_STATED = {"", "not stated", "not stated in source", "none", "null", "n/a", "na",
              "prefer not to say", "not given", "unknown"}


def _text(value):
    return "" if value is None else str(value).strip()


def _given(value):
    return _text(value).lower() not in NOT_STATED


def _number(value):
    try:
        return float(str(value).replace(",", "").replace("₹", "").strip())
    except (TypeError, ValueError):
        return None


def _items(value):
    if not value:
        return []
    if isinstance(value, str):
        value = [value]
    try:
        return [str(v).strip().lower() for v in value if _given(v)]
    except TypeError:
        return []


def _money(amount):
    return f"₹{amount:,.0f}"


def _matches(mine, wanted):
    """True when the user value matches any wanted keyword, in either direction."""
    return any(w in mine or mine in w for w in wanted)


def evaluate(profile, criteria):
    """Compare a profile with rules taken from the official page.

    profile: user details (age, state, gender, occupation, annual_income, ...)
    criteria: dict from the AI. Every key is optional.
    """
    criteria = criteria if isinstance(criteria, dict) else {}
    checked, failed, unknown, steps = [], [], [], []
    stated = 0

    def add(rule, status, field, mine, wanted, text):
        """status: pass | fail | unknown"""
        {"pass": checked, "fail": failed, "unknown": unknown}[status].append(text)
        steps.append({"rule": rule, "status": status, "field": field, "mine": mine,
                      "wanted": wanted, "text": text})

    age = _number(profile.get("age"))
    min_age, max_age = _number(criteria.get("min_age")), _number(criteria.get("max_age"))
    if min_age is not None:
        stated += 1
        if age is None:
            add("min_age", "unknown", "age", None, f"{min_age:g}", f"The source states a minimum age of {min_age:g}.")
        elif age < min_age:
            add("min_age", "fail", "age", f"{age:g}", f"{min_age:g}", f"Minimum age is {min_age:g}; your age is {age:g}.")
        else:
            add("min_age", "pass", "age", f"{age:g}", f"{min_age:g}", f"Your age {age:g} meets the minimum age of {min_age:g}.")
    if max_age is not None:
        stated += 1
        if age is None:
            add("max_age", "unknown", "age", None, f"{max_age:g}", f"The source states a maximum age of {max_age:g}.")
        elif age > max_age:
            add("max_age", "fail", "age", f"{age:g}", f"{max_age:g}", f"Maximum age is {max_age:g}; your age is {age:g}.")
        else:
            add("max_age", "pass", "age", f"{age:g}", f"{max_age:g}", f"Your age {age:g} is within the maximum age of {max_age:g}.")

    income = _number(profile.get("annual_income"))
    max_income = _number(criteria.get("max_income"))
    if max_income is not None:
        stated += 1
        if income is None:
            add("max_income", "unknown", "annual_income", None, _money(max_income),
                f"The source states an income limit of {_money(max_income)} a year.")
        elif income > max_income:
            add("max_income", "fail", "annual_income", _money(income), _money(max_income),
                f"Yearly income limit is {_money(max_income)}; your income is {_money(income)}.")
        else:
            add("max_income", "pass", "annual_income", _money(income), _money(max_income),
                f"Your yearly income {_money(income)} is within the limit of {_money(max_income)}.")

    wanted_gender = _items(criteria.get("gender"))
    if wanted_gender:
        stated += 1
        mine = _text(profile.get("gender")).lower()
        w = ", ".join(wanted_gender)
        if not _given(mine) or mine not in ("female", "male"):
            add("gender", "unknown", "gender", None, w, f"The source limits this scheme to {w} applicants.")
        elif _matches(mine, wanted_gender):
            add("gender", "pass", "gender", mine, w, f"Your gender ({mine}) matches the scheme rule.")
        else:
            add("gender", "fail", "gender", mine, w, f"The scheme is for {w} applicants.")

    # criteria key -> profile key
    for key, label, field in (("states", "state", "state"),
                              ("occupations", "occupation", "occupation"),
                              ("education_levels", "education level", "education_level"),
                              ("categories", "category", "category")):
        wanted = _items(criteria.get(key))
        if not wanted:
            continue
        stated += 1
        mine = _text(profile.get(field)).lower()
        w = ", ".join(wanted)
        if not _given(mine):
            add(key, "unknown", field, None, w, f"The source limits this scheme by {label}: {w}.")
        elif _matches(mine, wanted):
            add(key, "pass", field, mine, w, f"Your {label} ({mine}) matches the scheme rule.")
        elif key == "education_levels":
            # Level names differ between sources, so a text mismatch is not a fail.
            add(key, "unknown", field, mine, w,
                f"The source asks for education level: {w}. Check that your level ({mine}) counts.")
        else:
            add(key, "fail", field, mine, w, f"The scheme is limited to {label}: {w}.")

    if failed:
        status = "not_eligible"
    elif unknown:
        status = "verify"
    elif checked:
        status = "eligible"
    else:
        status = "verify"

    reasons = []
    if not stated:
        reasons.append("The official page does not state clear eligibility rules. Check the source.")
    else:
        reasons.append(f"Checked {stated} rule(s) from the official page. No AI guess is used.")
    return {"status": status, "checked": checked, "failed": failed, "unknown": unknown,
            "reasons": reasons, "steps": steps, "stated": stated,
            "counts": {"pass": len(checked), "fail": len(failed), "unknown": len(unknown)}}
