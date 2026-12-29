using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Vole_Papillon_Damour.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddMediaPilotAndSync : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_MediaMovements_Quantity",
                table: "MediaMovements");

            migrationBuilder.CreateTable(
                name: "MediaCatalogChanges",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EditionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Stamp = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaCatalogChanges", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MediaCatalogChanges_MediaEditions_EditionId",
                        column: x => x.EditionId,
                        principalTable: "MediaEditions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MediaPilots",
                columns: table => new
                {
                    FairId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NoticesEnabled = table.Column<bool>(type: "bit", nullable: false),
                    PublicEnabled = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false),
                    UpdatedBy = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaPilots", x => x.FairId);
                    table.ForeignKey(
                        name: "FK_MediaPilots_AssoEvents_FairId",
                        column: x => x.FairId,
                        principalTable: "AssoEvents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MediaPilots_Users_UpdatedBy",
                        column: x => x.UpdatedBy,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MediaPilotWindows",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    FairId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OpenedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ClosedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaPilotWindows", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MediaPilotWindows_MediaPilots_FairId",
                        column: x => x.FairId,
                        principalTable: "MediaPilots",
                        principalColumn: "FairId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MediaScanReceipts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WindowId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Fingerprint = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    EditionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Deducted = table.Column<int>(type: "int", nullable: false),
                    Missing = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MediaScanReceipts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MediaScanReceipts_MediaPilotWindows_WindowId",
                        column: x => x.WindowId,
                        principalTable: "MediaPilotWindows",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_MediaMovements_Quantity",
                table: "MediaMovements",
                sql: "([Type] = 1 AND [Quantity] > 0) OR ([Type] IN (2, 5) AND [Quantity] < 0) OR ([Type] = 3) OR ([Type] = 4 AND [Quantity] <= 0) OR ([Type] = 6 AND [Quantity] >= 0) OR ([Type] = 7 AND [Quantity] > 0)");

            migrationBuilder.Sql("INSERT INTO [MediaCatalogChanges] ([EditionId]) SELECT [Id] FROM [MediaEditions]");

            migrationBuilder.CreateIndex(
                name: "IX_MediaCatalogChanges_EditionId",
                table: "MediaCatalogChanges",
                column: "EditionId");

            migrationBuilder.CreateIndex(
                name: "IX_MediaCatalogChanges_Stamp",
                table: "MediaCatalogChanges",
                column: "Stamp");

            migrationBuilder.CreateIndex(
                name: "IX_MediaPilots_UpdatedBy",
                table: "MediaPilots",
                column: "UpdatedBy");

            migrationBuilder.CreateIndex(
                name: "IX_MediaPilotWindows_FairId",
                table: "MediaPilotWindows",
                column: "FairId",
                unique: true,
                filter: "[ClosedAt] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_MediaScanReceipts_WindowId",
                table: "MediaScanReceipts",
                column: "WindowId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM [MediaMovements] WHERE [Type] = 7) THROW 50000, 'Les mouvements de médias doivent être conservés.', 1;");
            migrationBuilder.DropTable(
                name: "MediaCatalogChanges");

            migrationBuilder.DropTable(
                name: "MediaScanReceipts");

            migrationBuilder.DropTable(
                name: "MediaPilotWindows");

            migrationBuilder.DropTable(
                name: "MediaPilots");

            migrationBuilder.DropCheckConstraint(
                name: "CK_MediaMovements_Quantity",
                table: "MediaMovements");

            migrationBuilder.AddCheckConstraint(
                name: "CK_MediaMovements_Quantity",
                table: "MediaMovements",
                sql: "([Type] = 1 AND [Quantity] > 0) OR ([Type] IN (2, 5) AND [Quantity] < 0) OR ([Type] = 3) OR ([Type] = 4 AND [Quantity] <= 0) OR ([Type] = 6 AND [Quantity] >= 0)");
        }
    }
}
