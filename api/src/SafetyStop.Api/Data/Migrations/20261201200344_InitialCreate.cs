using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace SafetyStop.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "dives",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    seed = table.Column<long>(type: "bigint", nullable: false),
                    handle = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    rules_version = table.Column<int>(type: "integer", nullable: false),
                    score = table.Column<int>(type: "integer", nullable: false),
                    duration_ms = table.Column<int>(type: "integer", nullable: false),
                    max_depth_cm = table.Column<int>(type: "integer", nullable: false),
                    end_reason = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    ascent_violations = table.Column<int>(type: "integer", nullable: false),
                    stop_required = table.Column<bool>(type: "boolean", nullable: false),
                    stop_completed = table.Column<bool>(type: "boolean", nullable: false),
                    air_bar = table.Column<double>(type: "double precision", nullable: false),
                    samples_cm = table.Column<int[]>(type: "integer[]", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    score_details_ascent_penalty = table.Column<int>(type: "integer", nullable: false),
                    score_details_out_of_air_penalty = table.Column<int>(type: "integer", nullable: false),
                    score_details_photo_total = table.Column<int>(type: "integer", nullable: false),
                    score_details_stop_adjustment = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_dives", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "species",
                columns: table => new
                {
                    id = table.Column<string>(type: "text", nullable: false),
                    name = table.Column<string>(type: "text", nullable: false),
                    scientific_name = table.Column<string>(type: "text", nullable: false),
                    rarity = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    points = table.Column<int>(type: "integer", nullable: false),
                    depth_min_m = table.Column<int>(type: "integer", nullable: false),
                    depth_max_m = table.Column<int>(type: "integer", nullable: false),
                    behaviour = table.Column<string>(type: "text", nullable: false),
                    fact = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_species", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "dive_photos",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    dive_id = table.Column<Guid>(type: "uuid", nullable: false),
                    index = table.Column<int>(type: "integer", nullable: false),
                    t_ms = table.Column<int>(type: "integer", nullable: false),
                    instance_id = table.Column<string>(type: "text", nullable: false),
                    species_id = table.Column<string>(type: "text", nullable: false),
                    distance_cm = table.Column<int>(type: "integer", nullable: false),
                    center_offset_permille = table.Column<int>(type: "integer", nullable: false),
                    state = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    points = table.Column<int>(type: "integer", nullable: false),
                    counted = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_dive_photos", x => x.id);
                    table.ForeignKey(
                        name: "fk_dive_photos_dives_dive_id",
                        column: x => x.dive_id,
                        principalTable: "dives",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_dive_photos_species_species_id",
                        column: x => x.species_id,
                        principalTable: "species",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.InsertData(
                table: "species",
                columns: new[] { "id", "behaviour", "depth_max_m", "depth_min_m", "fact", "name", "points", "rarity", "scientific_name" },
                values: new object[,]
                {
                    { "bigeye-trevally", "school", 90, 3, "By day it forms slowly circling schools of hundreds of fish; at night the school breaks up and the trevallies hunt alone.", "Bigeye trevally", 30, "Uncommon", "Caranx sexfasciatus" },
                    { "blue-green-chromis", "school", 20, 1, "Hovers in shimmering clouds above branching corals and dives into the branches for cover the moment a threat appears.", "Blue-green chromis", 10, "Common", "Chromis viridis" },
                    { "bluestripe-snapper", "school", 60, 3, "Forms dense daytime schools around reef structures. It was introduced to Hawaii in the 1950s and is now one of the most common fish there.", "Bluestripe snapper", 10, "Common", "Lutjanus kasmira" },
                    { "day-octopus", "octopus", 25, 0, "Hunts in daylight and can change both colour and skin texture in a fraction of a second to vanish against the reef.", "Day octopus", 60, "Rare", "Octopus cyanea" },
                    { "green-sea-turtle", "turtle", 40, 0, "Named for the greenish colour of its body fat, not its shell, a result of its adult diet of seagrass and algae.", "Green sea turtle", 30, "Uncommon", "Chelonia mydas" },
                    { "hawksbill-turtle", "turtle", 40, 0, "Feeds mostly on sponges, many of which are toxic to other animals, using its narrow, bird-like beak to reach into reef crevices.", "Hawksbill turtle", 60, "Rare", "Eretmochelys imbricata" },
                    { "reef-manta-ray", "manta", 60, 0, "Has one of the largest brain-to-body ratios of any fish. Individuals can be told apart by the unique spot pattern on their bellies.", "Reef manta ray", 150, "Legendary", "Mobula alfredi" },
                    { "spotted-eagle-ray", "safetyStopBonus", 60, 1, "Digs clams and snails out of the sand with its duck-bill snout and crushes their shells with plate-like teeth.", "Spotted eagle ray", 60, "Rare", "Aetobatus ocellatus" }
                });

            migrationBuilder.CreateIndex(
                name: "ix_dive_photos_dive_id",
                table: "dive_photos",
                column: "dive_id");

            migrationBuilder.CreateIndex(
                name: "ix_dive_photos_species_id",
                table: "dive_photos",
                column: "species_id");

            migrationBuilder.CreateIndex(
                name: "ix_dives_score_created_at",
                table: "dives",
                columns: new[] { "score", "created_at" },
                descending: new[] { true, false });

            migrationBuilder.CreateIndex(
                name: "ix_dives_seed_score_created_at",
                table: "dives",
                columns: new[] { "seed", "score", "created_at" },
                descending: new[] { false, true, false });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "dive_photos");

            migrationBuilder.DropTable(
                name: "dives");

            migrationBuilder.DropTable(
                name: "species");
        }
    }
}
