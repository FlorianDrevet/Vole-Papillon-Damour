using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Vole_Papillon_Damour.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddMediaCatalogStock : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "MediaEditions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<byte>(type: "tinyint", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false, collation: "Latin1_General_100_CI_AI"),
                    ReleaseYear = table.Column<int>(type: "int", nullable: true),
                    DiscCount = table.Column<int>(type: "int", nullable: true),
                    Distributor = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Languages = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Subtitles = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Region = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    Speed = table.Column<byte>(type: "tinyint", nullable: true),
                    Diameter = table.Column<byte>(type: "tinyint", nullable: true),
                    Material = table.Column<byte>(type: "tinyint", nullable: true),
                    OtherRpm = table.Column<decimal>(type: "decimal(8,3)", precision: 8, scale: 3, nullable: true),
                    OtherDiameterMm = table.Column<int>(type: "int", nullable: true),
                    OtherMaterial = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Artist = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true, collation: "Latin1_General_100_CI_AI"),
                    Label = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    CatalogueNumber = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true, collation: "Latin1_General_100_CI_AI"),
                    Country = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    EditionType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Colour = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    OtherTitle = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Provenance = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Publication = table.Column<byte>(type: "tinyint", nullable: false),
                    CreatedBy = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedBy = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaEditions", x => x.Id);
                    table.CheckConstraint("CK_MediaEditions_Format", "([Kind] = 1 AND [Speed] IS NULL AND [Diameter] IS NULL AND [Material] IS NULL) OR ([Kind] = 2 AND [Speed] IS NOT NULL AND [Diameter] IS NOT NULL AND [Material] IS NOT NULL AND [Speed] BETWEEN 0 AND 5 AND [Diameter] BETWEEN 0 AND 4 AND [Material] BETWEEN 0 AND 3)");
                    table.CheckConstraint("CK_MediaEditions_Kind", "[Kind] IN (1, 2)");
                    table.CheckConstraint("CK_MediaEditions_Physical", "([DiscCount] IS NULL OR [DiscCount] > 0) AND ([ReleaseYear] IS NULL OR [ReleaseYear] BETWEEN 1 AND 9999)");
                    table.CheckConstraint("CK_MediaEditions_Publication", "[Publication] IN (0, 1, 2)");
                    table.ForeignKey(
                        name: "FK_MediaEditions_Users_CreatedBy",
                        column: x => x.CreatedBy,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaEditions_Users_UpdatedBy",
                        column: x => x.UpdatedBy,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MediaIdentifiers",
                columns: table => new
                {
                    EditionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Gtin = table.Column<string>(type: "char(13)", unicode: false, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaIdentifiers", x => new { x.EditionId, x.Gtin });
                    table.ForeignKey(
                        name: "FK_MediaIdentifiers_MediaEditions_EditionId",
                        column: x => x.EditionId,
                        principalTable: "MediaEditions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MediaMovements",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<byte>(type: "tinyint", nullable: false),
                    EditionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Type = table.Column<byte>(type: "tinyint", nullable: false),
                    Quantity = table.Column<int>(type: "int", nullable: false),
                    RequestedQuantity = table.Column<int>(type: "int", nullable: true),
                    Author = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OccurredAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ScanSessionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    FairId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CheckoutPassageId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    RelatedMovementId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaMovements", x => x.Id);
                    table.CheckConstraint("CK_MediaMovements_Kind", "[Kind] IN (1, 2)");
                    table.CheckConstraint("CK_MediaMovements_Quantity", "([Type] = 1 AND [Quantity] > 0) OR ([Type] IN (2, 5) AND [Quantity] < 0) OR ([Type] = 3) OR ([Type] = 4 AND [Quantity] <= 0) OR ([Type] = 6 AND [Quantity] >= 0)");
                    table.ForeignKey(
                        name: "FK_MediaMovements_AssoEvents_FairId",
                        column: x => x.FairId,
                        principalTable: "AssoEvents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaMovements_CheckoutPassages_CheckoutPassageId",
                        column: x => x.CheckoutPassageId,
                        principalTable: "CheckoutPassages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaMovements_MediaEditions_EditionId",
                        column: x => x.EditionId,
                        principalTable: "MediaEditions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaMovements_MediaMovements_RelatedMovementId",
                        column: x => x.RelatedMovementId,
                        principalTable: "MediaMovements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaMovements_ScanSessions_ScanSessionId",
                        column: x => x.ScanSessionId,
                        principalTable: "ScanSessions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaMovements_Users_Author",
                        column: x => x.Author,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MediaStocks",
                columns: table => new
                {
                    EditionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Quantity = table.Column<int>(type: "int", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaStocks", x => x.EditionId);
                    table.CheckConstraint("CK_MediaStocks_Quantity", "[Quantity] >= 0");
                    table.ForeignKey(
                        name: "FK_MediaStocks_MediaEditions_EditionId",
                        column: x => x.EditionId,
                        principalTable: "MediaEditions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MediaDiscrepancies",
                columns: table => new
                {
                    SaleMovementId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<byte>(type: "tinyint", nullable: false),
                    OriginalQuantity = table.Column<int>(type: "int", nullable: false),
                    RemainingQuantity = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    ResolvedEditionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ReconciliationMovementId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaDiscrepancies", x => x.SaleMovementId);
                    table.CheckConstraint("CK_MediaDiscrepancies_Quantity", "[OriginalQuantity] > 0 AND [RemainingQuantity] >= 0 AND [RemainingQuantity] <= [OriginalQuantity]");
                    table.ForeignKey(
                        name: "FK_MediaDiscrepancies_MediaEditions_ResolvedEditionId",
                        column: x => x.ResolvedEditionId,
                        principalTable: "MediaEditions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaDiscrepancies_MediaMovements_ReconciliationMovementId",
                        column: x => x.ReconciliationMovementId,
                        principalTable: "MediaMovements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaDiscrepancies_MediaMovements_SaleMovementId",
                        column: x => x.SaleMovementId,
                        principalTable: "MediaMovements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MediaDiscrepancies_ReconciliationMovementId",
                table: "MediaDiscrepancies",
                column: "ReconciliationMovementId");

            migrationBuilder.CreateIndex(
                name: "IX_MediaDiscrepancies_ResolvedEditionId",
                table: "MediaDiscrepancies",
                column: "ResolvedEditionId");

            migrationBuilder.CreateIndex(
                name: "IX_MediaDiscrepancies_Status_SaleMovementId",
                table: "MediaDiscrepancies",
                columns: new[] { "Status", "SaleMovementId" });

            migrationBuilder.CreateIndex(
                name: "IX_MediaEditions_Artist_Id",
                table: "MediaEditions",
                columns: new[] { "Artist", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_MediaEditions_CatalogueNumber_Id",
                table: "MediaEditions",
                columns: new[] { "CatalogueNumber", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_MediaEditions_CreatedBy",
                table: "MediaEditions",
                column: "CreatedBy");

            migrationBuilder.CreateIndex(
                name: "IX_MediaEditions_Title_Id",
                table: "MediaEditions",
                columns: new[] { "Title", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_MediaEditions_UpdatedBy",
                table: "MediaEditions",
                column: "UpdatedBy");

            migrationBuilder.CreateIndex(
                name: "IX_MediaIdentifiers_Gtin",
                table: "MediaIdentifiers",
                column: "Gtin");

            migrationBuilder.CreateIndex(
                name: "IX_MediaMovements_Author",
                table: "MediaMovements",
                column: "Author");

            migrationBuilder.CreateIndex(
                name: "IX_MediaMovements_CheckoutPassageId",
                table: "MediaMovements",
                column: "CheckoutPassageId");

            migrationBuilder.CreateIndex(
                name: "IX_MediaMovements_EditionId_OccurredAt",
                table: "MediaMovements",
                columns: new[] { "EditionId", "OccurredAt" });

            migrationBuilder.CreateIndex(
                name: "IX_MediaMovements_FairId_OccurredAt_Id",
                table: "MediaMovements",
                columns: new[] { "FairId", "OccurredAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_MediaMovements_OccurredAt_Id",
                table: "MediaMovements",
                columns: new[] { "OccurredAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_MediaMovements_RelatedMovementId_Type",
                table: "MediaMovements",
                columns: new[] { "RelatedMovementId", "Type" },
                unique: true,
                filter: "[RelatedMovementId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_MediaMovements_ScanSessionId_OccurredAt",
                table: "MediaMovements",
                columns: new[] { "ScanSessionId", "OccurredAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MediaDiscrepancies");

            migrationBuilder.DropTable(
                name: "MediaIdentifiers");

            migrationBuilder.DropTable(
                name: "MediaStocks");

            migrationBuilder.DropTable(
                name: "MediaMovements");

            migrationBuilder.DropTable(
                name: "MediaEditions");
        }
    }
}
