namespace SafetyStop.Domain;

/// <summary>
/// Deterministic PRNG shared with the TypeScript client (web/src/lib/sim/prng.ts).
/// Both sides must produce bit-identical output for the same seed; this is verified
/// against spec/fixtures/prng/mulberry32.json in both test suites.
/// </summary>
/// <remarks>
/// C# <c>uint</c> arithmetic wraps on overflow by default (outside a <c>checked</c> block),
/// which is exactly what JS's <c>Math.imul</c> and <c>&gt;&gt;&gt; 0</c> emulate. That is why the port
/// is almost character-for-character the same as the TS version.
/// </remarks>
public sealed class Mulberry32(uint seed)
{
    // Primary constructor (C# 12): `seed` is captured like a TS constructor parameter
    // property, but we copy it into a mutable field because the state advances.
    private uint _state = seed;

    /// <summary>Next raw 32-bit value.</summary>
    public uint NextUInt()
    {
        _state += 0x6D2B79F5;
        uint t = _state;
        t = (t ^ (t >> 15)) * (t | 1);
        t ^= t + (t ^ (t >> 7)) * (t | 61);
        return t ^ (t >> 14);
    }

    /// <summary>Next double in [0, 1), identical to the TS <c>mulberry32()</c> output.</summary>
    public double NextDouble() => NextUInt() / 4294967296.0;
}
