using SafetyStop.Domain;

namespace SafetyStop.Tests.Domain;

public class DiverHandleTests
{
    [Theory]
    [InlineData("SilentGrouper42")]
    [InlineData("TidalSweetlips10")]
    [InlineData("NimbleParrotfish99")]
    public void Accepts_handles_built_from_the_word_lists(string handle) =>
        Assert.True(DiverHandle.IsValid(handle));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("SilentGrouper")]          // no number
    [InlineData("SilentGrouper7")]         // one digit
    [InlineData("SilentGrouper100")]       // three digits
    [InlineData("SilentGrouper09")]        // leading zero
    [InlineData("silentgrouper42")]        // casing matters
    [InlineData("GrouperSilent42")]        // word order
    [InlineData("AngryShark42")]           // words not on the lists
    [InlineData("Silent Grouper 42")]
    [InlineData("SilentGrouper42\n")]      // `$` would have let this through; `\z` doesn't
    [InlineData("SilentGrouper٤٢")]        // Arabic-Indic digits
    [InlineData("<script>alert(1)</script>")]
    public void Rejects_anything_else(string? handle) =>
        Assert.False(DiverHandle.IsValid(handle));

    [Fact]
    public void Generated_handles_are_always_valid()
    {
        var random = new Random(42); // seeded, so a failure is reproducible
        for (var i = 0; i < 2000; i++)
        {
            var handle = DiverHandle.Generate(random);
            Assert.True(DiverHandle.IsValid(handle), handle);
        }
    }
}
