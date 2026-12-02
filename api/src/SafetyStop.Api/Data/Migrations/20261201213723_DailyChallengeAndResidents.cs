using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace SafetyStop.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class DailyChallengeAndResidents : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "challenge_date",
                table: "dives",
                type: "date",
                nullable: true);

            migrationBuilder.InsertData(
                table: "species",
                columns: new[] { "id", "behaviour", "depth_max_m", "depth_min_m", "fact", "name", "points", "rarity", "scientific_name" },
                values: new object[,]
                {
                    { "brown-marbled-grouper", "hover", 60, 1, "An ambush hunter that hangs almost motionless beside coral heads. It starts life as a female and can change to male later.", "Brown-marbled grouper", 30, "Uncommon", "Epinephelus fuscoguttatus" },
                    { "giant-clam", "sessile", 20, 1, "The largest living bivalve. Algae living in its colourful mantle photosynthesise and share their sugars with the clam.", "Giant clam", 10, "Common", "Tridacna gigas" },
                    { "giant-moray", "moray", 50, 1, "Its constant gaping isn't a threat: it opens and closes its mouth to pump water over its gills. A second set of jaws in its throat pulls prey in.", "Giant moray", 30, "Uncommon", "Gymnothorax javanicus" },
                    { "great-barracuda", "hover", 100, 1, "Curious rather than dangerous: it often shadows divers from a distance, holding still, then catches prey with short, explosive bursts of speed.", "Great barracuda", 30, "Uncommon", "Sphyraena barracuda" },
                    { "long-spined-sea-urchin", "sessile", 40, 0, "Its hollow, needle-sharp spines are many times longer than its body. By grazing algae it keeps young corals from being smothered.", "Long-spined sea urchin", 10, "Common", "Diadema setosum" },
                    { "magnificent-sea-anemone", "sessile", 25, 1, "A favourite host of clownfish, which a special coat of mucus protects from its stinging tentacles.", "Magnificent sea anemone", 10, "Common", "Heteractis magnifica" },
                    { "moon-jellyfish", "drift", 50, 0, "The four rings visible through its bell are its reproductive organs. It has no brain, heart or bones.", "Moon jellyfish", 30, "Uncommon", "Aurelia aurita" },
                    { "red-knobbed-sea-star", "sessile", 30, 0, "Feeds by pushing its stomach out through its mouth and digesting its prey outside its body.", "Red-knobbed sea star", 10, "Common", "Protoreaster linckii" },
                    { "spotted-reef-crab", "crab", 30, 1, "Hides in crevices by day and forages at night. Its heavy claws are strong enough to crack snail shells.", "Spotted reef crab", 10, "Common", "Carpilius maculatus" },
                    { "threadfin-butterflyfish", "pair", 30, 1, "Usually seen in pairs that stay together for years. The dark spot near the tail is thought to confuse predators about which end is the head.", "Threadfin butterflyfish", 10, "Common", "Chaetodon auriga" },
                    { "whitetip-reef-shark", "patrol", 100, 1, "Unlike most sharks it can rest motionless on the bottom, pumping water over its gills instead of swimming to breathe.", "Whitetip reef shark", 60, "Rare", "Triaenodon obesus" }
                });

            migrationBuilder.CreateIndex(
                name: "ix_dives_challenge_date_score_created_at",
                table: "dives",
                columns: new[] { "challenge_date", "score", "created_at" },
                descending: new[] { false, true, false });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_dives_challenge_date_score_created_at",
                table: "dives");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "brown-marbled-grouper");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "giant-clam");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "giant-moray");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "great-barracuda");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "long-spined-sea-urchin");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "magnificent-sea-anemone");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "moon-jellyfish");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "red-knobbed-sea-star");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "spotted-reef-crab");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "threadfin-butterflyfish");

            migrationBuilder.DeleteData(
                table: "species",
                keyColumn: "id",
                keyValue: "whitetip-reef-shark");

            migrationBuilder.DropColumn(
                name: "challenge_date",
                table: "dives");
        }
    }
}
