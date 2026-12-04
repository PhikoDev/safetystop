using System.Collections.Frozen;

namespace SafetyStop.Domain;

/// <summary>A question from spec/quiz.json (spec/RULES.md § Safety-stop quiz).</summary>
/// <param name="SpeciesId">The species it's about (earned by photographing it), or null for a diving question.</param>
/// <param name="Answer">Index of the correct choice.</param>
public sealed record QuizQuestion(
    string Id,
    string? SpeciesId,
    string Question,
    IReadOnlyList<string> Choices,
    int Answer,
    string Explain);

/// <summary>One answer in the dive log: given at game time <paramref name="TMs"/>, during the stop.</summary>
public sealed record QuizAnswer(int TMs, string QuestionId, int Choice);

/// <summary>spec/quiz.json, the questions shared with the client.</summary>
public static class QuizBank
{
    private sealed record File(IReadOnlyList<QuizQuestion> Questions);

    public static IReadOnlyList<QuizQuestion> All { get; } = SpecJson.LoadEmbedded<File>("quiz.json").Questions;

    public static FrozenDictionary<string, QuizQuestion> ById { get; } = All.ToFrozenDictionary(q => q.Id);

    /// <summary>An unknown question is never correct (validation rejects it before scoring).</summary>
    public static bool IsCorrect(QuizAnswer a) =>
        ById.TryGetValue(a.QuestionId, out var q) && q.Answer == a.Choice;
}
