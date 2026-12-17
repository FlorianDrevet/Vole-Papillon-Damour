using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Vole_Papillon_Damour.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddIsbndbOtherIsbnRelations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "BookIsbndbOtherIsbnRelations",
                columns: table => new
                {
                    SourceIsbn = table.Column<string>(type: "char(13)", unicode: false, nullable: false),
                    RelatedIsbn = table.Column<string>(type: "char(13)", unicode: false, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BookIsbndbOtherIsbnRelations", x => new { x.SourceIsbn, x.RelatedIsbn });
                    table.ForeignKey(
                        name: "FK_BookIsbndbOtherIsbnRelations_BookIsbndbRecords_SourceIsbn",
                        column: x => x.SourceIsbn,
                        principalTable: "BookIsbndbRecords",
                        principalColumn: "Isbn13",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BookIsbndbOtherIsbnRelations_RelatedIsbn_SourceIsbn",
                table: "BookIsbndbOtherIsbnRelations",
                columns: new[] { "RelatedIsbn", "SourceIsbn" });

            // Match BookCode/Scan normalization during the one-time backfill. The
            // input is parsed as JSON so malformed provider payloads remain harmless.
            migrationBuilder.Sql(
                """
                DECLARE @RemoveChars nvarchar(32) =
                    N'- ' + NCHAR(9) + NCHAR(10) + NCHAR(11) + NCHAR(12) + NCHAR(13) +
                    NCHAR(133) + NCHAR(160) + NCHAR(5760) + NCHAR(8192) + NCHAR(8193) +
                    NCHAR(8194) + NCHAR(8195) + NCHAR(8196) + NCHAR(8197) + NCHAR(8198) +
                    NCHAR(8199) + NCHAR(8200) + NCHAR(8201) + NCHAR(8202) + NCHAR(8232) +
                    NCHAR(8233) + NCHAR(8239) + NCHAR(8287) + NCHAR(12288);
                DECLARE @ReplacementChars nvarchar(32) = REPLICATE(NCHAR(65535), DATALENGTH(@RemoveChars) / 2);

                WITH OtherIsbns AS
                (
                    SELECT record.Isbn13 AS SourceIsbn, property.[value] AS Isbn
                    FROM dbo.BookIsbndbRecords AS record
                    CROSS APPLY OPENJSON(
                        CASE WHEN ISJSON(record.OtherIsbns) = 1 THEN record.OtherIsbns ELSE N'[]' END)
                        AS item
                    CROSS APPLY OPENJSON(
                        CASE WHEN item.[type] = 5 THEN item.[value] ELSE N'{}' END)
                        AS property
                    WHERE item.[type] = 5
                      AND property.[key] COLLATE Latin1_General_100_BIN2 = N'isbn'
                      AND property.[type] = 1
                )
                INSERT INTO dbo.BookIsbndbOtherIsbnRelations (SourceIsbn, RelatedIsbn)
                SELECT DISTINCT source.SourceIsbn, normalized.RelatedIsbn
                FROM OtherIsbns AS source
                CROSS APPLY
                (
                    VALUES
                    (
                        UPPER(REPLACE(
                            TRANSLATE(COALESCE(source.Isbn, N''), @RemoveChars, @ReplacementChars)
                                COLLATE Latin1_General_100_BIN2,
                            NCHAR(65535),
                            N''))
                    )
                ) AS normalized(RelatedIsbn)
                CROSS APPLY
                (
                    VALUES
                    (
                        UNICODE(SUBSTRING(normalized.RelatedIsbn, 1, 1)) - 48 +
                        (UNICODE(SUBSTRING(normalized.RelatedIsbn, 2, 1)) - 48) * 3 +
                        UNICODE(SUBSTRING(normalized.RelatedIsbn, 3, 1)) - 48 +
                        (UNICODE(SUBSTRING(normalized.RelatedIsbn, 4, 1)) - 48) * 3 +
                        UNICODE(SUBSTRING(normalized.RelatedIsbn, 5, 1)) - 48 +
                        (UNICODE(SUBSTRING(normalized.RelatedIsbn, 6, 1)) - 48) * 3 +
                        UNICODE(SUBSTRING(normalized.RelatedIsbn, 7, 1)) - 48 +
                        (UNICODE(SUBSTRING(normalized.RelatedIsbn, 8, 1)) - 48) * 3 +
                        UNICODE(SUBSTRING(normalized.RelatedIsbn, 9, 1)) - 48 +
                        (UNICODE(SUBSTRING(normalized.RelatedIsbn, 10, 1)) - 48) * 3 +
                        UNICODE(SUBSTRING(normalized.RelatedIsbn, 11, 1)) - 48 +
                        (UNICODE(SUBSTRING(normalized.RelatedIsbn, 12, 1)) - 48) * 3
                    )
                ) AS weighted(WeightedSum)
                WHERE DATALENGTH(normalized.RelatedIsbn) = 26
                  AND normalized.RelatedIsbn COLLATE Latin1_General_100_BIN2 NOT LIKE N'%[^0-9]%'
                  AND
                  (
                    SUBSTRING(normalized.RelatedIsbn, 1, 3) COLLATE Latin1_General_100_BIN2 IN (N'978', N'979') OR
                    SUBSTRING(normalized.RelatedIsbn, 1, 1) COLLATE Latin1_General_100_BIN2 = N'2'
                  )
                  AND (10 - (weighted.WeightedSum % 10)) % 10 =
                      UNICODE(SUBSTRING(normalized.RelatedIsbn, 13, 1)) - 48
                  AND normalized.RelatedIsbn COLLATE Latin1_General_100_BIN2 <>
                      source.SourceIsbn COLLATE Latin1_General_100_BIN2
                  AND CHARINDEX(
                      NCHAR(65535),
                      COALESCE(source.Isbn, N'') COLLATE Latin1_General_100_BIN2) = 0;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BookIsbndbOtherIsbnRelations");
        }
    }
}
