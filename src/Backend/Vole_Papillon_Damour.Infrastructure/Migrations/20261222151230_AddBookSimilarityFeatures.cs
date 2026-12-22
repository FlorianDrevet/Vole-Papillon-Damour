using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Vole_Papillon_Damour.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddBookSimilarityFeatures : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "BookSimilarityFeatures",
                columns: table => new
                {
                    Isbn13 = table.Column<string>(type: "char(13)", unicode: false, nullable: false),
                    NoticeFetchedAt = table.Column<DateTime>(type: "datetime2(7)", nullable: false),
                    TitleKey = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Surnames = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    BnfWorkId = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    OpenLibraryWorkKey = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    SeriesKey = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Tome = table.Column<int>(type: "int", nullable: true),
                    Audience = table.Column<byte>(type: "tinyint", nullable: false),
                    Form = table.Column<byte>(type: "tinyint", nullable: false),
                    NeighborsPending = table.Column<bool>(type: "bit", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2(7)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BookSimilarityFeatures", x => x.Isbn13);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BookSimilarityFeatures_NeighborsPending",
                table: "BookSimilarityFeatures",
                column: "NeighborsPending");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BookSimilarityFeatures");
        }
    }
}
