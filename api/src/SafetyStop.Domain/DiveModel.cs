using System.Collections.Immutable;

namespace SafetyStop.Domain;

public enum AscentLevel { Ok, Caution, Violation }

public enum EndReason { Surfaced, OutOfAir }

/// <summary>The four facts about a dive that scoring needs (TS: <c>Pick&lt;DiveState, ...&gt;</c>).</summary>
/// <remarks>
/// TS types are structural, so any object with these fields fits. C# interfaces are
/// nominal: a type only fits if it declares <c>: IDiveOutcome</c>, as DiveState does.
/// </remarks>
public interface IDiveOutcome
{
    EndReason? EndReason { get; }
    int AscentViolations { get; }
    bool StopRequired { get; }
    bool StopCompleted { get; }
    /// <summary>Game-ms at the end of the dive: the logbook's speed bonus counts from it.</summary>
    int TMs { get; }
}

/// <summary>Dive model state (spec/RULES.md § Dive model § State).</summary>
public sealed record DiveState(
    int TMs,
    int DepthCm,
    ImmutableArray<int> RecentDepthsCm,
    double AirBar,
    int MaxDepthCm,
    double AscentRate,
    AscentLevel AscentLevel,
    int AscentViolations,
    bool StopRequired,
    int StopElapsedMs,
    bool StopCompleted,
    EndReason? EndReason) : IDiveOutcome
{
    // A property named like its type ("Color Color") is legal C#; the compiler resolves
    // `EndReason.Surfaced` to the enum member because the property has no such member.
    public bool Ended => EndReason is not null;

    public bool StopSkipped => EndReason == Domain.EndReason.Surfaced && StopRequired && !StopCompleted;
}

/// <summary>
/// The dive model as pure functions, a line-by-line port of web/src/lib/sim/dive.ts.
/// A <c>static class</c> is C#'s module of free functions: it can't be instantiated and
/// holds no state.
/// </summary>
public static class DiveModel
{
    public static DiveState Start(int firstDepthCm, double? initialAirBar = null)
    {
        GuardDepth(firstDepthCm);
        return new DiveState(
            TMs: 0,
            DepthCm: firstDepthCm,
            RecentDepthsCm: [firstDepthCm], // collection expression (C# 12), like a TS array literal
            AirBar: initialAirBar ?? Rules.Current.Air.StartBar,
            MaxDepthCm: firstDepthCm,
            AscentRate: 0,
            AscentLevel: AscentLevel.Ok,
            AscentViolations: 0,
            StopRequired: false,
            StopElapsedMs: 0,
            StopCompleted: false,
            EndReason: null);
    }

    /// <summary>Ambient pressure in bar at a depth in metres.</summary>
    public static double PressureAt(double depthM) =>
        Rules.Current.Pressure.SurfaceBar + Rules.Current.Pressure.BarPerMetre * depthM;

    public static DiveState Step(DiveState s, int depthCm)
    {
        if (s.Ended) throw new InvalidOperationException("Cannot step a dive that has ended.");
        GuardDepth(depthCm);
        var rules = Rules.Current;
        var (ascent, stop, air) = (rules.Ascent, rules.SafetyStop, rules.Air); // tuple deconstruction
        int dt = rules.Time.SampleIntervalGameMs;

        // 1. Time
        int tMs = s.TMs + dt;

        // 2. Air (trapezoid). Watch the literals: in C#, int / int is *integer* division,
        // so `(a + b) / 200` would silently truncate. `200.0` makes it a double division,
        // which is what JS always does. Same operation order as TS → bit-identical doubles.
        double meanDepthM = (s.DepthCm + depthCm) / 200.0;
        double pressureBar = PressureAt(meanDepthM);
        double usedBar = air.SacLitresPerMinute / air.CylinderLitres * pressureBar * (dt / 60000.0);
        double airBar = s.AirBar - usedBar;

        // 3. Depth bookkeeping. ImmutableArray.Add returns a new array, like TS's spread.
        var recent = s.RecentDepthsCm.Add(depthCm);
        if (recent.Length > ascent.WindowSamples + 1) recent = recent.RemoveAt(0);
        int maxDepthCm = Math.Max(s.MaxDepthCm, depthCm);

        // 4. Ascent rate over the window, m per game minute, positive = up
        int n = recent.Length - 1;
        double ascentRate = n == 0 ? 0 : (recent[0] - recent[n]) / 100.0 / (n * dt / 60000.0);
        var ascentLevel =
            ascentRate > ascent.ViolationMetresPerMinute ? AscentLevel.Violation
            : ascentRate > ascent.CautionMetresPerMinute ? AscentLevel.Caution
            : AscentLevel.Ok;
        int ascentViolations = s.AscentViolations
            + (ascentLevel == AscentLevel.Violation && s.AscentLevel != AscentLevel.Violation ? 1 : 0);

        // 5. Safety stop: the timer pauses outside the band and never resets
        bool stopRequired = s.StopRequired || maxDepthCm >= stop.RequiredAfterMaxDepthCm;
        int stopElapsedMs = s.StopElapsedMs;
        bool stopCompleted = s.StopCompleted;
        if (stopRequired && !stopCompleted && InStopBand(depthCm))
        {
            stopElapsedMs += dt;
            if (stopElapsedMs >= stop.RequiredGameMs) stopCompleted = true;
        }

        // 6. End
        EndReason? endReason = null;
        if (airBar <= 0)
        {
            airBar = 0;
            endReason = EndReason.OutOfAir;
        }
        else if (depthCm <= rules.Surface.SurfacedAtDepthCm)
        {
            endReason = EndReason.Surfaced;
        }

        // `with` copies a record and changes the named properties: TS's `{ ...s, tMs }`.
        return s with
        {
            TMs = tMs,
            DepthCm = depthCm,
            RecentDepthsCm = recent,
            AirBar = airBar,
            MaxDepthCm = maxDepthCm,
            AscentRate = ascentRate,
            AscentLevel = ascentLevel,
            AscentViolations = ascentViolations,
            StopRequired = stopRequired,
            StopElapsedMs = stopElapsedMs,
            StopCompleted = stopCompleted,
            EndReason = endReason,
        };
    }

    public static bool InStopBand(int depthCm) =>
        depthCm >= Rules.Current.SafetyStop.MinDepthCm && depthCm <= Rules.Current.SafetyStop.MaxDepthCm;

    private static void GuardDepth(int depthCm) =>
        ArgumentOutOfRangeException.ThrowIfNegative(depthCm);
}
