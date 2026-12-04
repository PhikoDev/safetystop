using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SafetyStop.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class QuizBonus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "score_details_quiz_bonus",
                table: "dives",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "score_details_quiz_bonus",
                table: "dives");
        }
    }
}
