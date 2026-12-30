using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Vole_Papillon_Damour.Infrastructure.Persistence;

#nullable disable

namespace Vole_Papillon_Damour.Infrastructure.Migrations;

[DbContext(typeof(ProjectDbContext))]
[Migration("20261230120000_StandardMediaOperations")]
public partial class StandardMediaOperations : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        RemoveWindowRelationship(migrationBuilder);
        migrationBuilder.DropCheckConstraint("CK_MediaMovements_Quantity", "MediaMovements");
        migrationBuilder.AddCheckConstraint("CK_MediaMovements_Quantity", "MediaMovements",
            "([Type] = 1 AND [Quantity] > 0) OR ([Type] IN (2, 5) AND [Quantity] < 0) OR " +
            "([Type] = 3) OR ([Type] = 4 AND [Quantity] <= 0) OR ([Type] = 6 AND [Quantity] >= 0) OR " +
            "([Type] IN (7, 8, 9, 10) AND [Quantity] > 0)");
        migrationBuilder.AlterColumn<Guid>("WindowId", "MediaScanReceipts", type: "uniqueidentifier",
            nullable: true, oldClrType: typeof(Guid), oldType: "uniqueidentifier");
        RestoreWindowRelationship(migrationBuilder);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM MediaScanReceipts WHERE WindowId IS NULL) OR EXISTS (SELECT 1 FROM MediaMovements WHERE Type IN (8, 9, 10)) THROW 50000, 'Standard media operations prevent rollback.', 1;");
        RemoveWindowRelationship(migrationBuilder);
        migrationBuilder.AlterColumn<Guid>("WindowId", "MediaScanReceipts", type: "uniqueidentifier",
            nullable: false, oldClrType: typeof(Guid), oldType: "uniqueidentifier", oldNullable: true);
        RestoreWindowRelationship(migrationBuilder);
        migrationBuilder.DropCheckConstraint("CK_MediaMovements_Quantity", "MediaMovements");
        migrationBuilder.AddCheckConstraint("CK_MediaMovements_Quantity", "MediaMovements",
            "([Type] = 1 AND [Quantity] > 0) OR ([Type] IN (2, 5) AND [Quantity] < 0) OR " +
            "([Type] = 3) OR ([Type] = 4 AND [Quantity] <= 0) OR ([Type] = 6 AND [Quantity] >= 0) OR " +
            "([Type] = 7 AND [Quantity] > 0)");
    }

    private static void RemoveWindowRelationship(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey("FK_MediaScanReceipts_MediaPilotWindows_WindowId", "MediaScanReceipts");
        migrationBuilder.DropIndex("IX_MediaScanReceipts_WindowId", "MediaScanReceipts");
    }

    private static void RestoreWindowRelationship(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateIndex("IX_MediaScanReceipts_WindowId", "MediaScanReceipts", "WindowId");
        migrationBuilder.AddForeignKey("FK_MediaScanReceipts_MediaPilotWindows_WindowId", "MediaScanReceipts",
            "WindowId", "MediaPilotWindows", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
    }
}
