using SafetyStop.Domain;

namespace SafetyStop.Tests.Domain;

/// <summary>The embedded spec files load and are internally consistent.</summary>
public class SpecTests
{
    [Fact]
    public void Rules_load_from_the_embedded_constants()
    {
        var rules = Rules.Current;
        Assert.Equal(8, rules.Version);
        Assert.Equal(36, rules.Photo.MaxShots);
        Assert.Equal(3, rules.Quiz.MaxAnswers);
        Assert.Equal(3000, rules.Time.SampleIntervalGameMs);
        Assert.Equal(["bluestripe-snapper", "blue-green-chromis", "bigeye-trevally"], rules.Spawns.SchoolSpecies);
    }

    [Fact]
    public void Species_points_follow_rarity()
    {
        var pointsByRarity = new Dictionary<Rarity, int>
        {
            [Rarity.Common] = 10,
            [Rarity.Uncommon] = 30,
            [Rarity.Rare] = 60,
            [Rarity.Legendary] = 150,
        };
        Assert.Equal(19, SpeciesCatalog.All.Count);
        Assert.All(SpeciesCatalog.All, s => Assert.Equal(pointsByRarity[s.Rarity], s.Points));
    }

    [Fact]
    public void Every_species_has_a_field_guide_entry()
    {
        Assert.All(SpeciesCatalog.All, s =>
        {
            Assert.False(string.IsNullOrWhiteSpace(s.Fact));
            Assert.False(string.IsNullOrWhiteSpace(s.ScientificName));
            Assert.True(s.DepthMinM < s.DepthMaxM);
        });
    }

    [Fact]
    public void The_quiz_bank_loads_and_only_names_known_species()
    {
        Assert.NotEmpty(QuizBank.All);
        foreach (var q in QuizBank.All)
        {
            Assert.InRange(q.Answer, 0, q.Choices.Count - 1);
            if (q.SpeciesId is { } id) Assert.True(SpeciesCatalog.ById.ContainsKey(id), q.Id);
        }
    }
}
