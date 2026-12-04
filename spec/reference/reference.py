#!/usr/bin/env python3
"""
Independent reference implementation of spec/RULES.md, used to generate spec/fixtures.

This is the third implementation of the rules, next to TypeScript (web/src/lib/sim) and
C# (api/src/SafetyStop.Domain). Generating fixtures from here, not from either product
codebase, means a bug in one of them can't silently become "expected" behaviour.

    python3 spec/reference/reference.py          # regenerate all fixtures
    python3 spec/reference/reference.py --check  # fail if fixtures are out of date
"""
import json
import re
import sys
from pathlib import Path

SPEC = Path(__file__).resolve().parent.parent
C = json.loads((SPEC / "constants.json").read_text())
SPECIES = {s["id"]: s for s in json.loads((SPEC / "species.json").read_text())["species"]}
QUIZ = {q["id"]: q for q in json.loads((SPEC / "quiz.json").read_text())["questions"]}
U32 = 0xFFFFFFFF


def trunc_div(a: int, b: int) -> int:
    """Integer division truncating toward zero, like JS Math.trunc(a / b) and C# int `/`."""
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q


# ---------------------------------------------------------------- PRNG

class Mulberry32:
    def __init__(self, seed: int):
        self.state = seed & U32

    def next_uint(self) -> int:
        self.state = (self.state + 0x6D2B79F5) & U32
        t = self.state
        t = ((t ^ (t >> 15)) * (t | 1)) & U32
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & U32)) & U32
        return (t ^ (t >> 14)) & U32

    def next(self) -> float:
        return self.next_uint() / 4294967296


# ---------------------------------------------------------------- Dive model

def expand_profile(p):
    out, prev = [p["start"]], p["start"]
    for s in p["segments"]:
        if "hold" in s:
            out += [prev] * s["hold"]
        else:
            d, n = s["to"], s["samples"]
            out += [prev + trunc_div((d - prev) * i, n) for i in range(1, n + 1)]
            prev = d
    return out


def new_dive(first, air0):
    return dict(tMs=0, depthCm=first, recent=[first], airBar=float(air0),
                maxDepthCm=first, ascentRate=0.0, ascentLevel="ok", ascentViolations=0,
                stopRequired=False, stopElapsedMs=0, stopCompleted=False, endReason=None)


def step(prev, d):
    assert prev["endReason"] is None, "stepped an ended dive"
    dt = C["time"]["sampleIntervalGameMs"]
    W, S, A = C["ascent"]["windowSamples"], C["safetyStop"], C["air"]
    st = dict(prev)
    st["tMs"] += dt
    mean = (st["depthCm"] + d) / 200
    p = C["pressure"]["surfaceBar"] + C["pressure"]["barPerMetre"] * mean
    st["airBar"] = st["airBar"] - (A["sacLitresPerMinute"] / A["cylinderLitres"]) * p * (dt / 60000)
    st["depthCm"] = d
    st["recent"] = (st["recent"] + [d])[-(W + 1):]
    st["maxDepthCm"] = max(st["maxDepthCm"], d)
    n = len(st["recent"]) - 1
    st["ascentRate"] = 0.0 if n == 0 else (st["recent"][0] - st["recent"][-1]) / 100 / (n * dt / 60000)
    r = st["ascentRate"]
    lvl = ("violation" if r > C["ascent"]["violationMetresPerMinute"]
           else "caution" if r > C["ascent"]["cautionMetresPerMinute"] else "ok")
    if lvl == "violation" and st["ascentLevel"] != "violation":
        st["ascentViolations"] += 1
    st["ascentLevel"] = lvl
    if st["maxDepthCm"] >= S["requiredAfterMaxDepthCm"]:
        st["stopRequired"] = True
    if st["stopRequired"] and not st["stopCompleted"] and S["minDepthCm"] <= d <= S["maxDepthCm"]:
        st["stopElapsedMs"] += dt
        if st["stopElapsedMs"] >= S["requiredGameMs"]:
            st["stopCompleted"] = True
    if st["airBar"] <= 0:
        st["airBar"], st["endReason"] = 0.0, "outOfAir"
    elif d <= C["surface"]["surfacedAtDepthCm"]:
        st["endReason"] = "surfaced"
    return st


def run_dive(samples, air0):
    st = new_dive(samples[0], air0)
    for d in samples[1:]:
        st = step(st, d)
    return st


# ---------------------------------------------------------------- Spawn table

def spawn_table(seed: int):
    sp = C["spawns"]
    rng = Mulberry32((seed ^ sp["seedXor"]) & U32)

    def pick(n):
        return int(rng.next() * n)  # floor for non-negative values

    out = []
    for i in range(sp["schools"]):
        out.append({"id": f"school-{i}", "speciesId": sp["schoolSpecies"][pick(len(sp["schoolSpecies"]))]})
    turtle = "hawksbill-turtle" if rng.next() < sp["hawksbillChance"] else "green-sea-turtle"
    out.append({"id": "turtle-0", "speciesId": turtle})
    for i in range(sp["octopuses"]):
        out.append({"id": f"octopus-{i}", "speciesId": "day-octopus"})
    first = sp["mantaFirstPassMinMs"] + pick(sp["mantaFirstPassSlots"]) * sp["mantaSlotMs"]
    passes = 1 + pick(sp["mantaMaxPasses"])
    windows = []
    for k in range(passes):
        start = first + k * sp["mantaPassIntervalMs"]
        windows.append([start, start + sp["mantaPassDurationMs"]])
    out.append({"id": "manta-0", "speciesId": "reef-manta-ray", "windows": windows})
    out.append({"id": "eagle-ray-0", "speciesId": "spotted-eagle-ray", "safetyStopOnly": True})
    for r in sp["residents"]:
        for i in range(r["count"]):
            out.append({"id": f"{r['prefix']}-{i}", "speciesId": r["speciesId"]})
    first = sp["sharkFirstPassMinMs"] + pick(sp["sharkFirstPassSlots"]) * sp["sharkSlotMs"]
    passes = 1 + pick(sp["sharkMaxPasses"])
    windows = []
    for k in range(passes):
        start = first + k * sp["sharkPassIntervalMs"]
        windows.append([start, start + sp["sharkPassDurationMs"]])
    out.append({"id": "shark-0", "speciesId": "whitetip-reef-shark", "windows": windows})
    return out


def daily_seed(year: int, month: int, day: int) -> int:
    return Mulberry32(((year * 10000 + month * 100 + day) ^ C["daily"]["seedXor"]) & U32).next_uint()


# ---------------------------------------------------------------- Scoring

def photo_points(e) -> int:
    ph = C["photo"]
    if e["state"] != "calm":
        return 0
    d = e["distanceCm"]
    if d < ph["tooCloseCm"]:
        dist = ph["tooClosePct"]
    elif d <= ph["idealMaxCm"]:
        dist = 100
    elif d <= ph["maxCm"]:
        dist = 100 - trunc_div((d - ph["idealMaxCm"]) * (100 - ph["farMinPct"]), ph["maxCm"] - ph["idealMaxCm"])
    else:
        dist = 0
    o = e["centerOffsetPermille"]
    frame = (100 if o <= ph["centeredPermille"]
             else ph["goodFramingPct"] if o <= ph["goodFramingPermille"] else ph["poorFramingPct"])
    return trunc_div(SPECIES[e["speciesId"]]["points"] * dist * frame, 10000)


def reef_species(seed: int):
    """Distinct species of the seed's spawn table, in table order: the reef's logbook."""
    out = []
    for e in spawn_table(seed):
        if e["speciesId"] not in out:
            out.append(e["speciesId"])
    return out


def quiz_correct(a) -> bool:
    q = QUIZ.get(a["questionId"])
    return q is not None and a["choice"] == q["answer"]


def score_dive(photos, dive, reef, quiz=()):
    sc = C["score"]
    per_photo, best, last_t, logged = [], {}, None, set()
    for e in photos:
        accepted = last_t is None or e["tMs"] - last_t >= C["photo"]["recycleGameMs"]
        pts = photo_points(e)
        per_photo.append({"points": pts, "accepted": accepted})
        if accepted:
            last_t = e["tMs"]
            best[e["instanceId"]] = max(best.get(e["instanceId"], 0), pts)
            if pts > 0:
                logged.add(e["speciesId"])
    photo_total = sum(best.values())
    ascent_penalty = sc["ascentViolationPenalty"] * dive["ascentViolations"]
    if dive["endReason"] == "surfaced" and dive["stopCompleted"]:
        stop_adj = sc["stopCompletedBonus"]
    elif dive["endReason"] == "surfaced" and dive["stopRequired"]:
        stop_adj = -sc["stopSkippedPenalty"]
    else:
        stop_adj = 0
    skipped = dive["stopRequired"] and not dive["stopCompleted"]
    if dive["endReason"] == "surfaced" and not skipped and all(s in logged for s in reef):
        minutes_early = max(0, trunc_div(sc["speedParGameMs"] - dive["tMs"], 60000))
        logbook_bonus = sc["logbookCompleteBonus"] + sc["speedBonusPerGameMinute"] * minutes_early
    else:
        logbook_bonus = 0
    quiz_bonus = C["quiz"]["correctBonus"] * sum(1 for a in quiz if quiz_correct(a))
    subtotal = max(0, photo_total - ascent_penalty + stop_adj + logbook_bonus + quiz_bonus)
    total = trunc_div(subtotal, sc["outOfAirDivisor"]) if dive["endReason"] == "outOfAir" else subtotal
    return {"photos": per_photo, "photoTotal": photo_total, "ascentPenalty": ascent_penalty,
            "stopAdjustment": stop_adj, "logbookBonus": logbook_bonus, "quizBonus": quiz_bonus,
            "outOfAirPenalty": subtotal - total,
            "total": total}


# ---------------------------------------------------------------- Handles + validation

HANDLES = json.loads((SPEC / "handles.json").read_text())


def handle_valid(h) -> bool:
    if not isinstance(h, str):
        return False
    # <Adjective><Animal><NN>: words are one capital + lowercase letters, so the split is unique.
    caps = [i for i, ch in enumerate(h) if ch.isupper()]
    if len(caps) != 2 or caps[0] != 0 or len(h) < 4:
        return False
    adj, animal, num = h[:caps[1]], h[caps[1]:-2], h[-2:]
    return (adj in HANDLES["adjectives"] and animal in HANDLES["animals"]
            and num.isdigit() and num.isascii() and 10 <= int(num) <= 99)


def photo_errors(p, prev, table, end_ms, bonus_ms, done_ms):
    """Codes for one photo, in check order (RULES.md § Dive-log validation, step 4)."""
    V, sp, tol = C["validation"], C["spawns"], C["validation"]["presenceToleranceMs"]
    codes = []
    if not (0 <= p["distanceCm"] <= V["maxSubjectDistanceCm"]) or not (0 <= p["centerOffsetPermille"] <= 1000):
        codes.append("photoFieldOutOfRange")
    if p["tMs"] < 0 or p["tMs"] > end_ms:
        codes.append("photoOutsideDive")
    if prev is not None and p["tMs"] - prev["tMs"] < C["photo"]["recycleGameMs"]:
        codes.append("strobeNotRecycled")
    entry = table.get(p["instanceId"])
    if entry is None:
        codes.append("unknownInstance")
    elif entry["speciesId"] != p["speciesId"]:
        codes.append("speciesMismatch")
    elif "windows" in entry:
        if not any(a <= p["tMs"] < b + tol for a, b in entry["windows"]):
            codes.append("creatureNotPresent")
    elif entry.get("safetyStopOnly"):
        if bonus_ms is None or not (bonus_ms <= p["tMs"] < done_ms + sp["eagleRayPassMs"] + tol):
            codes.append("creatureNotPresent")
    return codes


def quiz_errors(a, i, earlier, start_ms, done_ms, logged_at):
    """Codes for one quiz answer, in check order (RULES.md § Dive-log validation, step 5)."""
    codes = []
    if i >= C["quiz"]["maxAnswers"]:
        codes.append("tooManyAnswers")
    q = QUIZ.get(a["questionId"])
    if q is None or not (0 <= a["choice"] < len(q["choices"])):
        codes.append("invalidAnswer")
    if any(e["questionId"] == a["questionId"] for e in earlier):
        codes.append("repeatedQuestion")
    if start_ms is None or not (start_ms <= a["tMs"] <= done_ms):
        codes.append("answerOutsideStop")
    # Only checkable when the photos are (their acceptance decides what was photographed).
    if q is not None and q["speciesId"] is not None and logged_at is not None:
        t = logged_at.get(q["speciesId"])
        if t is None or t > a["tMs"]:
            codes.append("questionNotEarned")
    return codes


def validate(log):
    V, sp = C["validation"], C["spawns"]
    errors = []

    def err(code, at=None):
        if all(e["code"] != code for e in errors):
            errors.append({"code": code} if at is None else {"code": code, "at": at})

    def rejected():
        return {"errors": errors, "total": None}

    # 1. Envelope
    if log["rulesVersion"] != C["version"]:
        err("rulesVersionMismatch")
        return rejected()

    # 2. Handle
    if not handle_valid(log["handle"]):
        err("invalidHandle")

    # 3. Samples: static checks, then the replay
    s = log["samplesCm"]
    if len(s) < 2:
        err("tooFewSamples")
        return rejected()
    if len(s) > V["maxSamples"]:
        err("tooManySamples")
        return rejected()
    sample_errors = len(errors)
    if s[0] != V["startDepthCm"]:
        err("badStartDepth")
    for i, d in enumerate(s):
        if d < 0 or d > V["maxDepthCm"]:
            err("depthOutOfRange", i)
    for i in range(1, len(s)):
        if abs(s[i] - s[i - 1]) > V["maxStepCm"]:
            err("impossibleDepthChange", i)
    if len(errors) > sample_errors:
        return rejected()

    history = [new_dive(s[0], C["air"]["startBar"])]
    for i in range(1, len(s)):
        if history[-1]["endReason"] is not None:
            err("samplesAfterEnd", i)
            return rejected()
        history.append(step(history[-1], s[i]))
    final = history[-1]
    if final["endReason"] is None:
        err("diveNotEnded")
        return rejected()

    # 4. Photos
    table = {e["id"]: e for e in spawn_table(log["seed"])}
    bonus_ms = next((h["tMs"] for h in history if h["stopElapsedMs"] >= sp["bonusAfterStopElapsedMs"]), None)
    done_ms = next((h["tMs"] for h in history if h["stopCompleted"]), final["tMs"])
    photos_ok = True
    for i, p in enumerate(log["photos"]):
        codes = (["tooManyPhotos"] if i >= C["photo"]["maxShots"] else []) + \
            photo_errors(p, log["photos"][i - 1] if i > 0 else None, table, final["tMs"], bonus_ms, done_ms)
        for code in codes:
            err(code, i)
        photos_ok = photos_ok and not codes

    # 5. Quiz
    quiz = log.get("quiz", [])
    start_ms = next((h["tMs"] for h in history if h["stopElapsedMs"] > 0), None)
    logged_at = None
    if photos_ok:
        logged_at = {}
        for p, r in zip(log["photos"], score_dive(log["photos"], final, [])["photos"]):
            if r["accepted"] and r["points"] > 0:
                logged_at.setdefault(p["speciesId"], p["tMs"])
    quiz_ok = True
    for i, a in enumerate(quiz):
        codes = quiz_errors(a, i, quiz[:i], start_ms, done_ms, logged_at)
        for code in codes:
            err(code, i)
        quiz_ok = quiz_ok and not codes

    # 6. Claims
    c = log["claimed"]
    if c["ascentViolations"] != final["ascentViolations"]:
        err("ascentViolationsMismatch")
    if abs(c["airBar"] - final["airBar"]) > V["airToleranceBar"]:
        err("airMismatch")
    if c["endReason"] != final["endReason"]:
        err("endReasonMismatch")
    total = None
    if photos_ok and quiz_ok:
        total = score_dive(log["photos"], final, reef_species(log["seed"]), quiz)["total"]
        if c["score"] != total:
            err("scoreMismatch")
    return {"errors": errors, "total": total}


# ---------------------------------------------------------------- Fixture cases

DIVE_CASES = [
    dict(name="constant 10 m for one game minute uses 10/3 bar", profile=dict(start=1000, segments=[dict(hold=20)])),
    dict(name="slow ascent with a full safety stop", profile=dict(start=1800, segments=[dict(to=600, samples=40), dict(hold=60), dict(to=30, samples=19)])),
    dict(name="direct ascent skips the safety stop", profile=dict(start=1500, segments=[dict(hold=10), dict(to=30, samples=49)])),
    dict(name="12 m/min ascent is a caution, not a violation", profile=dict(start=1500, segments=[dict(to=900, samples=10)])),
    dict(name="two rocket ascents count as two violations", profile=dict(start=2000, segments=[dict(hold=2), dict(to=500, samples=5), dict(hold=2), dict(to=1500, samples=5), dict(to=500, samples=5)])),
    dict(name="running out of air at 30 m ends the dive", initialAirBar=0.9, profile=dict(start=3000, segments=[dict(hold=3)])),
    dict(name="shallow dive under 10 m needs no safety stop", profile=dict(start=300, segments=[dict(to=900, samples=10), dict(hold=20), dict(to=30, samples=29)])),
]


def photo(t, inst, sp, dist, off, state="calm"):
    return {"tMs": t, "instanceId": inst, "speciesId": sp, "distanceCm": dist, "centerOffsetPermille": off, "state": state}


SURFACED_OK = {"endReason": "surfaced", "ascentViolations": 0, "stopRequired": True, "stopCompleted": True}
IN_PROGRESS = {"endReason": None, "ascentViolations": 0, "stopRequired": True, "stopCompleted": False}

SCORING_CASES = [
    dict(name="centred manta at ideal distance scores full points",
         photos=[photo(10000, "manta-0", "reef-manta-ray", 300, 100)], dive=IN_PROGRESS),
    dict(name="distance tiers: too close, far, too far",
         photos=[photo(0, "turtle-0", "green-sea-turtle", 50, 0), photo(6000, "octopus-0", "day-octopus", 600, 0),
                 photo(12000, "octopus-1", "day-octopus", 801, 0), photo(18000, "school-0", "bigeye-trevally", 400, 0)],
         dive=IN_PROGRESS),
    dict(name="framing tiers: centred edge, good, poor",
         photos=[photo(0, "school-0", "bigeye-trevally", 200, 150), photo(6000, "school-1", "bigeye-trevally", 200, 151),
                 photo(12000, "school-2", "bigeye-trevally", 200, 401)], dive=IN_PROGRESS),
    dict(name="fleeing and hidden creatures never count",
         photos=[photo(0, "manta-0", "reef-manta-ray", 300, 0, "fleeing"), photo(6000, "octopus-0", "day-octopus", 200, 0, "hidden")],
         dive=IN_PROGRESS),
    dict(name="strobe recycle ignores a photo taken too soon",
         photos=[photo(1000, "school-0", "bluestripe-snapper", 900, 900), photo(6999, "manta-0", "reef-manta-ray", 300, 0),
                 photo(7000, "turtle-0", "hawksbill-turtle", 300, 0)], dive=IN_PROGRESS),
    dict(name="only the best photo per instance counts",
         photos=[photo(0, "turtle-0", "green-sea-turtle", 300, 300), photo(6000, "turtle-0", "green-sea-turtle", 300, 0),
                 photo(12000, "turtle-0", "green-sea-turtle", 50, 0)], dive=IN_PROGRESS),
    dict(name="completed stop earns a bonus, fast ascents cost points",
         photos=[photo(0, "manta-0", "reef-manta-ray", 300, 0)],
         dive={**SURFACED_OK, "ascentViolations": 2}),
    dict(name="skipped stop penalty cannot push the score below zero",
         photos=[photo(0, "school-0", "blue-green-chromis", 300, 0)],
         dive={"endReason": "surfaced", "ascentViolations": 1, "stopRequired": True, "stopCompleted": False}),
    dict(name="shallow dive without a required stop has no adjustment",
         photos=[photo(0, "octopus-0", "day-octopus", 300, 0)],
         dive={"endReason": "surfaced", "ascentViolations": 0, "stopRequired": False, "stopCompleted": False}),
    dict(name="running out of air halves the score, truncating",
         photos=[photo(0, "manta-0", "reef-manta-ray", 300, 0), photo(6000, "school-0", "bigeye-trevally", 300, 200)],
         dive={"endReason": "outOfAir", "ascentViolations": 0, "stopRequired": True, "stopCompleted": False}),
]

# The logbook bonus (RULES.md § Dive score), on a two-species reef so cases stay short.
SMALL_REEF = ["reef-manta-ray", "day-octopus"]
BOTH = [photo(0, "manta-0", "reef-manta-ray", 300, 0), photo(6000, "octopus-0", "day-octopus", 300, 0)]
PAR = C["score"]["speedParGameMs"]
SCORING_CASES += [
    dict(name="a complete logbook, surfaced 25 minutes early, earns the speed bonus",
         photos=BOTH, reefSpecies=SMALL_REEF, dive={**SURFACED_OK, "tMs": PAR - 25 * 60000}),
    dict(name="partial minutes before the par don't count",
         photos=BOTH, reefSpecies=SMALL_REEF, dive={**SURFACED_OK, "tMs": PAR - 59999}),
    dict(name="a complete logbook after the par earns only the flat bonus",
         photos=BOTH, reefSpecies=SMALL_REEF, dive={**SURFACED_OK, "tMs": PAR + 600000}),
    dict(name="a photo worth nothing doesn't log the species",
         photos=[BOTH[0], photo(6000, "octopus-0", "day-octopus", 900, 0)], reefSpecies=SMALL_REEF,
         dive={**SURFACED_OK, "tMs": 600000}),
    dict(name="a photo the strobe ignored doesn't log the species",
         photos=[BOTH[0], photo(5999, "octopus-0", "day-octopus", 300, 0)], reefSpecies=SMALL_REEF,
         dive={**SURFACED_OK, "tMs": 600000}),
    dict(name="skipping the stop forfeits the logbook bonus",
         photos=BOTH, reefSpecies=SMALL_REEF,
         dive={"endReason": "surfaced", "ascentViolations": 0, "stopRequired": True, "stopCompleted": False, "tMs": 600000}),
    dict(name="no stop needed on a shallow dive: the bonus still counts",
         photos=BOTH, reefSpecies=SMALL_REEF,
         dive={"endReason": "surfaced", "ascentViolations": 0, "stopRequired": False, "stopCompleted": False, "tMs": 600000}),
    dict(name="running out of air forfeits the logbook bonus",
         photos=BOTH, reefSpecies=SMALL_REEF,
         dive={"endReason": "outOfAir", "ascentViolations": 0, "stopRequired": True, "stopCompleted": False, "tMs": 600000}),
]
# The safety-stop quiz (RULES.md § Dive score): only correct answers count.
def answer(t, qid, choice):
    return {"tMs": t, "questionId": qid, "choice": choice}


SCORING_CASES += [
    dict(name="two correct quiz answers and one wrong earn two quiz bonuses",
         photos=[photo(0, "turtle-0", "green-sea-turtle", 300, 0)], dive=SURFACED_OK,
         quiz=[answer(900000, "green-sea-turtle-name", 2), answer(910000, "pressure-10m", 1),
               answer(920000, "ascent-rate", 0)]),
    dict(name="running out of air halves the quiz bonus too",
         photos=[photo(0, "turtle-0", "green-sea-turtle", 300, 0)],
         dive={"endReason": "outOfAir", "ascentViolations": 0, "stopRequired": True, "stopCompleted": False},
         quiz=[answer(900000, "pressure-10m", 1)]),
]

# Every case is scored against a reef and needs the dive's end time; older cases use reef
# 20261201 (never complete with these few photos) and a 20-minute dive.
for _c in SCORING_CASES:
    _c.setdefault("reefSpecies", None)
    _c.setdefault("quiz", [])
    _c["dive"] = {"tMs": 1200000, **_c["dive"]}

SPAWN_SEEDS = [0, 1, 42, 20261201, 20261202, 4294967295]


def validation_cases():
    """A realistic valid log on reef 20261201, then one tampering per rule."""
    import copy
    seed = 20261201  # manta windows [240000, 480000) and [600000, 840000); green turtle
    V = C["validation"]
    samples = expand_profile(dict(start=V["startDepthCm"], segments=[
        dict(to=1500, samples=20), dict(hold=100), dict(to=500, samples=50), dict(hold=60), dict(to=50, samples=24)]))
    history = [new_dive(samples[0], C["air"]["startBar"])]
    for d in samples[1:]:
        history.append(step(history[-1], d))
    bonus_ms = next(h["tMs"] for h in history if h["stopElapsedMs"] >= C["spawns"]["bonusAfterStopElapsedMs"])
    shark = next(e for e in spawn_table(seed) if e["id"] == "shark-0")
    # A shark photo inside its first window, after the trevally photo and before the eagle ray.
    shark_ms = max(shark["windows"][0][0], 306000)
    assert shark_ms < shark["windows"][0][1] and shark_ms + 6000 <= bonus_ms + 30000, shark
    photos = [
        photo(30000, "school-0", "bluestripe-snapper", 350, 80),
        photo(90000, "turtle-0", "green-sea-turtle", 250, 120),
        photo(150000, "octopus-0", "day-octopus", 300, 50, "hidden"),
        photo(156000, "octopus-1", "day-octopus", 220, 200),
        photo(300000, "manta-0", "reef-manta-ray", 450, 90),
        photo(306000, "school-1", "bigeye-trevally", 500, 380),
        photo(bonus_ms + 30000, "eagle-ray-0", "spotted-eagle-ray", 380, 140),
    ]

    def claims(samples_, photos_, quiz_=()):
        final = run_dive(samples_, C["air"]["startBar"])
        return {"score": score_dive(photos_, final, reef_species(seed), quiz_)["total"], "ascentViolations": final["ascentViolations"],
                "airBar": final["airBar"], "endReason": final["endReason"]}

    base = {"rulesVersion": C["version"], "seed": seed, "handle": "SilentGrouper42",
            "samplesCm": samples, "photos": photos, "quiz": [], "claimed": claims(samples, photos)}

    def case(name, edit=None, reclaim=False):
        log = copy.deepcopy(base)
        if edit:
            edit(log)
        if reclaim:  # tampered consistently: the claims match the tampered log
            log["claimed"] = claims(log["samplesCm"], log["photos"], log["quiz"])
        return {"name": name, "log": log}

    def set_photo(i, **kv):
        return lambda log: log["photos"][i].update(kv)

    def rocket(log):  # replace the slow 15 m → 5 m ascent with a 4-sample rocket, then dawdle
        a = 1 + 20 + 100
        log["samplesCm"][a:a + 50] = [1200, 900, 600, 500] + [500] * 46

    def skip_stop(log):  # straight from the bottom to the surface: 14.5 cm per sample, no time to reach the bonus
        bottom = log["samplesCm"][:121]
        log["samplesCm"] = bottom + [1500 - trunc_div(1450 * i, 100) for i in range(1, 101)]

    def roll(n):  # n resident photos, one per strobe recycle: a whole roll of film, or more
        def edit(log):
            log["photos"] = [photo(6000 + k * C["photo"]["recycleGameMs"], "grouper-0", "brown-marbled-grouper", 300, 100)
                             for k in range(n)]
        return edit

    def full_logbook(log):
        """One good photo of every species on the reef, each while it is actually there."""
        recycle = C["photo"]["recycleGameMs"]
        fixed = {}  # instance -> time, for creatures with windows or the stop-only eagle ray
        table = spawn_table(seed)
        for e in table:
            if "windows" in e:
                fixed[e["id"]] = e["windows"][0][0] + 60000
            elif e.get("safetyStopOnly"):
                fixed[e["id"]] = bonus_ms + 30000
        firsts = {}
        for e in table:
            firsts.setdefault(e["speciesId"], e)
        shots, t = [], 6000
        for sp_id, e in firsts.items():
            if e["id"] in fixed:
                shots.append((fixed[e["id"]], e))
                continue
            while any(abs(t - ft) < recycle for ft in fixed.values()):
                t += recycle
            shots.append((t, e))
            t += recycle
        shots.sort(key=lambda x: x[0])
        log["photos"] = [photo(tm, e["id"], e["speciesId"], 300, 50) for tm, e in shots]

    # The stop on the base dive: its timer starts on the way up and completes at 5 m.
    stop_start = next(h["tMs"] for h in history if h["stopElapsedMs"] > 0)
    stop_done = next(h["tMs"] for h in history if h["stopCompleted"])

    def quiz(*answers):
        return lambda log: log.update(quiz=[answer(*a) for a in answers])

    # Two right (the turtle was photographed; a diving question), one wrong.
    GOOD_QUIZ = [(stop_start + 10000, "green-sea-turtle-name", 2), (stop_start + 40000, "pressure-10m", 1),
                 (stop_start + 70000, "ascent-rate", 0)]

    def append_after_surface(log):
        log["samplesCm"] += [30, 30]

    return [
        case("a realistic dive is accepted"),
        case("an old client's rules version is rejected outright", lambda l: l.update(rulesVersion=3)),
        case("free-text handles are rejected", lambda l: l.update(handle="xX_Diver_Xx")),
        case("handles must use the listed words", lambda l: l.update(handle="AngryShark42")),
        case("handle numbers are two digits from 10", lambda l: l.update(handle="SilentGrouper7")),
        case("a single sample is not a dive", lambda l: l.update(samplesCm=[300]), reclaim=False),
        case("logs longer than a full cylinder are rejected",
             lambda l: l.update(samplesCm=[300] * (V["maxSamples"] + 1))),
        case("every dive starts at the same depth", lambda l: l["samplesCm"].__setitem__(0, 420)),
        case("deeper than the reef floor", lambda l: l["samplesCm"].__setitem__(80, V["maxDepthCm"] + 1)),
        case("teleporting is faster than any diver can swim", lambda l: l["samplesCm"].__setitem__(60, 1500 - V["maxStepCm"] - 1)),
        case("samples after surfacing are rejected", append_after_surface),
        case("a dive must end at the surface or out of air", lambda l: l.update(samplesCm=l["samplesCm"][:-5])),
        case("a fast ascent hidden from the score", rocket),
        case("a fast ascent, honestly claimed, is accepted with its penalty", rocket, reclaim=True),
        case("air use that doesn't match the depth", lambda l: l["claimed"].update(airBar=l["claimed"]["airBar"] + 20)),
        case("claiming to surface after running out of air", lambda l: l["claimed"].update(endReason="outOfAir")),
        case("an inflated score", lambda l: l["claimed"].update(score=l["claimed"]["score"] + 100)),
        case("a subject beyond visibility", set_photo(1, distanceCm=V["maxSubjectDistanceCm"] + 1), reclaim=True),
        case("a framing offset outside the frame", set_photo(1, centerOffsetPermille=1001), reclaim=True),
        case("a photo after the dive ended", set_photo(6, tMs=history[-1]["tMs"] + 1), reclaim=True),
        case("a photo before the strobe recycled", set_photo(3, tMs=150000 + C["photo"]["recycleGameMs"] - 1), reclaim=True),
        case("photos out of order", lambda l: l["photos"].reverse(), reclaim=True),
        case("a creature that isn't on this reef", set_photo(3, instanceId="whale-shark-0", speciesId="whale-shark")),
        case("the wrong species for an instance", set_photo(1, speciesId="hawksbill-turtle")),
        case("the manta outside its spawn windows", set_photo(4, tMs=200000), reclaim=True),
        case("the manta just after its window, within tolerance",
             lambda l: (set_photo(4, tMs=480000 + V["presenceToleranceMs"] - 1)(l),
                        set_photo(5, tMs=480000 + V["presenceToleranceMs"] - 1 + C["photo"]["recycleGameMs"])(l)),
             reclaim=True),
        case("the manta at the end of its window plus tolerance is gone",
             lambda l: (set_photo(4, tMs=480000 + V["presenceToleranceMs"])(l),
                        set_photo(5, tMs=480000 + V["presenceToleranceMs"] + C["photo"]["recycleGameMs"])(l)),
             reclaim=True),
        case("the eagle ray before the stop timer reached the bonus", set_photo(6, tMs=bonus_ms - 3000), reclaim=True),
        case("the eagle ray on a dive that skipped the stop", skip_stop, reclaim=True),
        case("a reef resident can be photographed any time", set_photo(5, instanceId="grouper-2", speciesId="brown-marbled-grouper"), reclaim=True),
        case("a resident that doesn't exist on this reef", set_photo(5, instanceId="grouper-3", speciesId="brown-marbled-grouper"), reclaim=True),
        case("the shark outside its patrol windows", set_photo(5, instanceId="shark-0", speciesId="whitetip-reef-shark", tMs=306000), reclaim=True),
        case("the shark during its patrol", set_photo(5, instanceId="shark-0", speciesId="whitetip-reef-shark", tMs=shark_ms), reclaim=True),
        case("a full roll of film is accepted", roll(C["photo"]["maxShots"]), reclaim=True),
        case("more photos than the roll holds", roll(C["photo"]["maxShots"] + 1), reclaim=True),
        case("a complete logbook earns the logbook and speed bonus", full_logbook, reclaim=True),
        case("quiz answers during the stop earn the quiz bonus", quiz(*GOOD_QUIZ), reclaim=True),
        case("a quiz answer at the very start and end of the stop counts",
             quiz((stop_start, "pressure-10m", 1), (stop_done, "safety-stop-depth", 0)), reclaim=True),
        case("a quiz answer before the stop started", quiz((stop_start - 1, "pressure-10m", 1)), reclaim=True),
        case("a quiz answer after the stop was completed", quiz((stop_done + 1, "pressure-10m", 1)), reclaim=True),
        case("a quiz on a dive that skipped the stop",
             lambda l: (skip_stop(l), quiz((300000, "pressure-10m", 1))(l)), reclaim=True),
        case("a question about a species that wasn't photographed",
             quiz((stop_start + 10000, "hawksbill-turtle-diet", 0)), reclaim=True),
        case("a question about a species photographed but worth nothing",
             lambda l: (set_photo(1, distanceCm=900)(l), quiz((stop_start + 10000, "green-sea-turtle-name", 2))(l)),
             reclaim=True),
        case("the same question twice",
             quiz((stop_start + 10000, "pressure-10m", 1), (stop_start + 20000, "pressure-10m", 1)), reclaim=True),
        case("a question that doesn't exist", quiz((stop_start + 10000, "flat-earth", 0)), reclaim=True),
        case("a choice that doesn't exist", quiz((stop_start + 10000, "pressure-10m", 3)), reclaim=True),
        case("more answers than the quiz allows",
             quiz(*GOOD_QUIZ, (stop_start + 90000, "safety-stop-why", 1)), reclaim=True),
        case("a quiz bonus claimed for a wrong answer",
             lambda l: (quiz((stop_start + 10000, "pressure-10m", 0))(l),
                        l["claimed"].update(score=l["claimed"]["score"] + C["quiz"]["correctBonus"]))),
        case("several tamperings are all reported",
             lambda l: (l.update(handle="Hacker99"), set_photo(4, tMs=100000)(l),
                        l["claimed"].update(score=9999, airBar=200.0)), reclaim=False),
    ]


def build():
    files = {}
    files["prng/mulberry32.json"] = {
        "description": "mulberry32 raw uint32 outputs; both TS and C# must reproduce these exactly",
        "cases": [{"seed": s, "first": [r.next_uint() for r in [Mulberry32(s)] for _ in range(8)]} for s in [0, 1, 42, 20261201, 4294967295]],
    }
    dive_cases = []
    for c in DIVE_CASES:
        st = run_dive(expand_profile(c["profile"]), c.get("initialAirBar", C["air"]["startBar"]))
        exp = {k: v for k, v in st.items() if k != "recent"}
        exp["stopSkipped"] = st["endReason"] == "surfaced" and st["stopRequired"] and not st["stopCompleted"]
        dive_cases.append({**c, "expect": exp})
    files["dive/profiles.json"] = {
        "description": "Dive model step() fixtures. Profiles expand per RULES.md § Dive model. Expected values computed by an independent Python reference of the spec.",
        "cases": dive_cases,
    }
    files["spawns/tables.json"] = {
        "description": "Spawn tables per seed (RULES.md § Spawn table), generated by spec/reference/reference.py.",
        "cases": [{"seed": s, "table": spawn_table(s)} for s in SPAWN_SEEDS],
    }
    for c in SCORING_CASES:
        if c["reefSpecies"] is None:
            c["reefSpecies"] = reef_species(20261201)
    files["scoring/cases.json"] = {
        "description": "Photo and dive scoring (RULES.md § Photo scoring, § Dive score), generated by spec/reference/reference.py.",
        "cases": [{**c, "expect": score_dive(c["photos"], c["dive"], c["reefSpecies"], c["quiz"])} for c in SCORING_CASES],
    }
    files["daily/seeds.json"] = {
        "description": "Daily challenge seeds (RULES.md § Daily challenge), generated by spec/reference/reference.py.",
        "cases": [{"date": f"{y:04d}-{m:02d}-{d:02d}", "seed": daily_seed(y, m, d)}
                  for (y, m, d) in [(2026, 1, 1), (2026, 12, 1), (2026, 12, 2), (2027, 2, 28), (2028, 2, 29), (2099, 12, 31)]],
    }
    files["validation/cases.json"] = {
        "description": "Dive-log validation (RULES.md § Dive-log validation), generated by spec/reference/reference.py. "
                       "Each case is a full submitted log; expect.total is null when no score could be computed.",
        "cases": [{**c, "expect": validate(c["log"])} for c in validation_cases()],
    }
    out = {}
    for k, v in files.items():
        text = json.dumps(v, indent=2) + "\n"
        if k.startswith("validation/"):
            # Keep thousands of depth samples on one line each, so the file stays reviewable.
            text = re.sub(r'"samplesCm": \[[^\]]*\]',
                          lambda m: '"samplesCm": [' + ", ".join(re.findall(r"-?\d+", m.group(0))) + "]", text)
        out[k] = text
    return out


if __name__ == "__main__":
    check = "--check" in sys.argv
    stale = []
    for rel, text in build().items():
        path = SPEC / "fixtures" / rel
        if check:
            if not path.exists() or path.read_text() != text:
                stale.append(rel)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)
            print("wrote", rel)
    if stale:
        sys.exit("Fixtures out of date (run spec/reference/reference.py): " + ", ".join(stale))
