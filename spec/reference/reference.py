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
import sys
from pathlib import Path

SPEC = Path(__file__).resolve().parent.parent
C = json.loads((SPEC / "constants.json").read_text())
SPECIES = {s["id"]: s for s in json.loads((SPEC / "species.json").read_text())["species"]}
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


def run_dive(samples, air0):
    dt = C["time"]["sampleIntervalGameMs"]
    W, S, A = C["ascent"]["windowSamples"], C["safetyStop"], C["air"]
    st = dict(tMs=0, depthCm=samples[0], recent=[samples[0]], airBar=float(air0),
              maxDepthCm=samples[0], ascentRate=0.0, ascentLevel="ok", ascentViolations=0,
              stopRequired=False, stopElapsedMs=0, stopCompleted=False, endReason=None)
    for d in samples[1:]:
        assert st["endReason"] is None, "stepped an ended dive"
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
    return out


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


def score_dive(photos, dive):
    sc = C["score"]
    per_photo, best, last_t = [], {}, None
    for e in photos:
        accepted = last_t is None or e["tMs"] - last_t >= C["photo"]["recycleGameMs"]
        pts = photo_points(e)
        per_photo.append({"points": pts, "accepted": accepted})
        if accepted:
            last_t = e["tMs"]
            best[e["instanceId"]] = max(best.get(e["instanceId"], 0), pts)
    photo_total = sum(best.values())
    ascent_penalty = sc["ascentViolationPenalty"] * dive["ascentViolations"]
    if dive["endReason"] == "surfaced" and dive["stopCompleted"]:
        stop_adj = sc["stopCompletedBonus"]
    elif dive["endReason"] == "surfaced" and dive["stopRequired"]:
        stop_adj = -sc["stopSkippedPenalty"]
    else:
        stop_adj = 0
    subtotal = max(0, photo_total - ascent_penalty + stop_adj)
    total = trunc_div(subtotal, sc["outOfAirDivisor"]) if dive["endReason"] == "outOfAir" else subtotal
    return {"photos": per_photo, "photoTotal": photo_total, "ascentPenalty": ascent_penalty,
            "stopAdjustment": stop_adj, "outOfAirPenalty": subtotal - total, "total": total}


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

SPAWN_SEEDS = [0, 1, 42, 20261201, 20261202, 4294967295]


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
    files["scoring/cases.json"] = {
        "description": "Photo and dive scoring (RULES.md § Photo scoring, § Dive score), generated by spec/reference/reference.py.",
        "cases": [{**c, "expect": score_dive(c["photos"], c["dive"])} for c in SCORING_CASES],
    }
    return {k: json.dumps(v, indent=2) + "\n" for k, v in files.items()}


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
