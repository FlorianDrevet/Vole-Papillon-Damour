using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Recommendations.Commands.RecomputeBookNeighbors;
using Vole_Papillon_Damour.Application.Recommendations.Similarity;
using Vole_Papillon_Damour.Application.tests.Recommendations.Legacy;
using Vole_Papillon_Damour.Domain.RecommendationAggregate;

namespace Vole_Papillon_Damour.Application.tests.Recommendations;

/// <summary>
/// Runs the former recomputation (copied from main) and the reduced one on identical databases and
/// requires the same neighbours, written rows, embedded texts and stored profile state after every run.
/// </summary>
public sealed class RecomputeBookNeighborsEquivalenceTests
{
    private static readonly DateTime Now = new(2026, 12, 22, 12, 0, 0, DateTimeKind.Utc);

    private static readonly string[] Titles =
        ["Les Ombres", "La Route", "Le Jardin", "Notre Histoire", "Le Dernier Hiver", "Terre Neuve", "Les Enfants", "Carnets"];

    private static readonly string[] Surnames = ["Martin", "Durand", "Leroy", "Moreau", "Bernard"];
    private static readonly string[] Publishers = ["Gallimard", "Kana", "Dargaud", "Castor"];
    private static readonly string[] Collections = ["Folio", "Jeunesse", "Poche"];
    private static readonly string[] Audiences = ["dès 8 ans", "dès 14 ans"];

    [Theory]
    [InlineData(7)]
    [InlineData(13)]
    [InlineData(2026)]
    public async Task ReducedRecomputation_MatchesTheFormerOne_ForFullAndIncrementalRuns(int seed)
    {
        var random = new Random(seed);
        var used = new HashSet<string>(StringComparer.Ordinal);
        var editions = Enumerable.Range(0, 120)
            .Select(_ => RandomEdition(random, RandomIsbn(random, used)))
            .ToArray();
        var hidden = editions.Select(_ => random.NextDouble() < 0.1).ToArray();

        await using var former = await RecommendationProfileFixture.CreateAsync();
        await using var reduced = await RecommendationProfileFixture.CreateAsync();
        for (var index = 0; index < editions.Length; index++)
        {
            await Seed(former, editions[index], hidden[index]);
            await Seed(reduced, editions[index], hidden[index]);
        }

        var formerWriter = new DbNeighborWriter(former.Context);
        var reducedWriter = new DbNeighborWriter(reduced.Context);
        await RunBothAndCompareAsync(former, reduced, formerWriter, reducedWriter, requested: null);
        (await former.Context.BookNeighbors.CountAsync()).Should().BeGreaterThan(100);

        for (var step = 0; step < 4; step++)
        {
            // Modify the notices of a few books in both databases the same way.
            for (var change = 0; change < 6; change++)
            {
                var index = random.Next(editions.Length);
                var edition = RandomEdition(random, editions[index].Isbn13);
                editions[index] = edition;
                // Each refresh of a notice records its own fetch time, as production does.
                var fetchedAt = Now.AddMinutes(step * 10 + change + 1);
                await RecordNotice(former, edition, fetchedAt);
                await RecordNotice(reduced, edition, fetchedAt);
            }

            var requested = Enumerable.Range(0, 1 + random.Next(6))
                .Select(_ => editions[random.Next(editions.Length)].Isbn13)
                .Distinct(StringComparer.Ordinal)
                .ToArray();
            await RunBothAndCompareAsync(former, reduced, formerWriter, reducedWriter, requested);
        }

        await CompareStoredStateAsync(former, reduced);
    }

    private static async Task RunBothAndCompareAsync(
        RecommendationProfileFixture former,
        RecommendationProfileFixture reduced,
        DbNeighborWriter formerWriter,
        DbNeighborWriter reducedWriter,
        IReadOnlyCollection<string>? requested)
    {
        var formerEmbeddings = new CapturingEmbeddingService(VectorFor);
        var reducedEmbeddings = new CapturingEmbeddingService(VectorFor);
        var formerHandler = new LegacyRecomputeBookNeighborsCommandHandler(
            former.Context,
            Settings(),
            formerEmbeddings,
            formerWriter,
            Clock());
        var reducedHandler = new RecomputeBookNeighborsCommandHandler(
            reduced.Context,
            Settings(),
            reducedEmbeddings,
            Clock());
        var reducedPass = new RecomputeBookNeighborPassCommandHandler(
            reduced.Context,
            Settings(),
            reducedWriter,
            Clock());

        var formerResult = await formerHandler.Handle(
            new RecomputeBookNeighborsCommand(requested),
            CancellationToken.None);
        var reducedResult = await reducedHandler.Handle(
            new RecomputeBookNeighborsCommand(requested),
            CancellationToken.None);
        var reducedNeighbors = await reducedPass.Handle(
            new RecomputeBookNeighborPassCommand(),
            CancellationToken.None);

        reducedResult.Books.Should().Be(formerResult.Books);
        reducedResult.Embedded.Should().Be(formerResult.Embedded);
        reducedNeighbors.Neighbors.Should().Be(formerResult.Neighbors);
        Normalize(reducedWriter.LastRows).Should().Equal(Normalize(formerWriter.LastRows));
        reducedEmbeddings.AllTexts.Order(StringComparer.Ordinal)
            .Should().Equal(formerEmbeddings.AllTexts.Order(StringComparer.Ordinal));
        await CompareStoredStateAsync(former, reduced);
    }

    private static async Task CompareStoredStateAsync(
        RecommendationProfileFixture former,
        RecommendationProfileFixture reduced)
    {
        var formerProfiles = await ProfileState(former);
        var reducedProfiles = await ProfileState(reduced);
        reducedProfiles.Should().Equal(formerProfiles);

        var formerNeighbors = await former.Context.BookNeighbors.AsNoTracking().ToListAsync();
        var reducedNeighbors = await reduced.Context.BookNeighbors.AsNoTracking().ToListAsync();
        Normalize(reducedNeighbors.Select(row => new BookNeighborRow(
                row.Isbn13,
                row.Rank,
                row.NeighborIsbn13,
                row.Score,
                row.Reason))
            .ToArray())
            .Should().Equal(Normalize(formerNeighbors.Select(row => new BookNeighborRow(
                row.Isbn13,
                row.Rank,
                row.NeighborIsbn13,
                row.Score,
                row.Reason)).ToArray()));
    }

    private static async Task<Dictionary<string, string>> ProfileState(RecommendationProfileFixture fixture)
    {
        var profiles = await fixture.Context.BookSimilarityProfiles.AsNoTracking().ToListAsync();
        return profiles.ToDictionary(
            profile => profile.Isbn13,
            profile => string.Join(
                "|",
                profile.ProfileTextHash,
                profile.EmbeddedTextHash,
                profile.Embedding is null ? "-" : Convert.ToBase64String(profile.Embedding)),
            StringComparer.Ordinal);
    }

    private static IEnumerable<string> Normalize(IReadOnlyCollection<BookNeighborRow> rows) =>
        rows.OrderBy(row => row.Isbn13, StringComparer.Ordinal)
            .ThenBy(row => row.Rank)
            .Select(row => $"{row.Isbn13}|{row.Rank}|{row.NeighborIsbn13}|{row.Score:R}|{row.Reason}");

    private static async Task Seed(RecommendationProfileFixture fixture, SimilarityEdition edition, bool hidden)
    {
        await fixture.AddBookAsync(edition.Isbn13, Now, hidden);
        await RecordNotice(fixture, edition, Now);
    }

    private static async Task RecordNotice(RecommendationProfileFixture fixture, SimilarityEdition edition, DateTime fetchedAt)
    {
        var profile = await fixture.Context.BookSimilarityProfiles
            .SingleOrDefaultAsync(candidate => candidate.Isbn13 == edition.Isbn13);
        if (profile is null)
        {
            profile = BookSimilarityProfile.Create(edition.Isbn13);
            fixture.Context.BookSimilarityProfiles.Add(profile);
        }

        profile.RecordNotice(JsonSerializer.Serialize(edition), true, fetchedAt);
        await fixture.Context.SaveChangesAsync();
    }

    private static IRecommendationSettings Settings()
    {
        var settings = Substitute.For<IRecommendationSettings>();
        settings.Enabled.Returns(true);
        settings.NeighborsPerBook.Returns(30);
        settings.EmbeddingModelVersion.Returns("model-v1");
        return settings;
    }

    private static IDateTimeProvider Clock()
    {
        var clock = Substitute.For<IDateTimeProvider>();
        clock.UtcNow.Returns(Now);
        return clock;
    }

    private static float[] VectorFor(string text)
    {
        var seed = BitConverter.ToInt32(SHA256.HashData(Encoding.UTF8.GetBytes(text)), 0);
        var random = new Random(seed);
        var vector = new float[BookSimilarityProfile.Dimensions];
        for (var index = 0; index < vector.Length; index++)
        {
            vector[index] = (float)(random.NextDouble() * 2 - 1);
        }

        return vector;
    }

    private static string RandomIsbn(Random random, HashSet<string> used)
    {
        while (true)
        {
            var digits = "978" + string.Concat(Enumerable.Range(0, 9).Select(_ => random.Next(10)));
            var sum = digits.Select((digit, index) => (digit - '0') * (index % 2 == 0 ? 1 : 3)).Sum();
            var isbn = digits + ((10 - sum % 10) % 10);
            if (used.Add(isbn))
            {
                return isbn;
            }
        }
    }

    private static SimilarityEdition RandomEdition(Random random, string isbn13)
    {
        var surname = Surnames[random.Next(Surnames.Length)];
        var title = Titles[random.Next(Titles.Length)];
        var series = random.NextDouble() < 0.4 ? "Saga " + random.Next(1, 4) : null;
        var tome = series is null ? (int?)null : random.Next(1, 4);
        var bnfWork = random.NextDouble() < 0.3 ? "bnf" + random.Next(6) : null;
        var openLibraryWork = random.NextDouble() < 0.2 ? "/works/OL" + random.Next(4) + "W" : null;
        var forms = random.NextDouble() < 0.5
            ? new[] { "Roman" }
            : random.NextDouble() < 0.5 ? new[] { "Bandes dessinées" } : Array.Empty<string>();
        var subjects = random.NextDouble() < 0.5 ? new[] { "Fiction" } : Array.Empty<string>();
        var dewey = random.NextDouble() < 0.5 ? "843" : random.NextDouble() < 0.5 ? "599" : null;
        var audience = random.NextDouble() < 0.4 ? Audiences[random.Next(Audiences.Length)] : null;
        var collection = random.NextDouble() < 0.6 ? Collections[random.Next(Collections.Length)] : null;
        var summary = random.NextDouble() < 0.5 ? LongText("Résumé " + title + " " + random.Next(3)) : null;
        var openLibraryDescription = random.NextDouble() < 0.2 ? LongText("Description " + random.Next(3)) : null;

        return new SimilarityEdition(
            isbn13,
            title,
            null,
            null,
            null,
            [$"Prénom {surname}"],
            [surname],
            Publishers[random.Next(Publishers.Length)],
            collection,
            series,
            tome,
            bnfWork,
            openLibraryWork,
            forms,
            subjects,
            audience,
            random.NextDouble() < 0.1,
            dewey,
            summary,
            openLibraryDescription);
    }

    private static string LongText(string opening) =>
        opening + ". Il traverse plusieurs villes et rencontre des personnages qui changent le cours de son voyage. " +
        "Le récit conserve une voix claire et décrit ses enjeux sans interrompre son déroulement.";
}

/// <summary>Persists generations the way production does, so the reduced path reads back what it wrote.</summary>
internal sealed class DbNeighborWriter(RecommendationProfileTestDbContext db) : IBookNeighborWriter
{
    public IReadOnlyCollection<BookNeighborRow> LastRows { get; private set; } = [];

    public async Task WriteGenerationAsync(
        Guid generationId,
        IReadOnlyCollection<BookNeighborRow> rows,
        int bookCount,
        DateTime computedAt,
        CancellationToken cancellationToken)
    {
        db.BookNeighbors.RemoveRange(await db.BookNeighbors.ToListAsync(cancellationToken));
        db.BookNeighbors.AddRange(rows.Select(row => ToEntity(generationId, row)));
        var generation = await CurrentGenerationAsync(cancellationToken);
        generation.Switch(generationId, bookCount, computedAt);
        await db.SaveChangesAsync(cancellationToken);
        LastRows = rows.ToArray();
    }

    public async Task<Guid> WriteIncrementalGenerationAsync(
        Guid generationId,
        IReadOnlyCollection<string> replacedIsbns,
        IReadOnlyCollection<BookNeighborRow> replacementRows,
        int bookCount,
        DateTime computedAt,
        CancellationToken cancellationToken)
    {
        var generation = await CurrentGenerationAsync(cancellationToken);
        var current = generation.CurrentGenerationId ?? generationId;
        var replaced = replacedIsbns.ToHashSet(StringComparer.Ordinal);
        var stale = (await db.BookNeighbors.ToListAsync(cancellationToken))
            .Where(row => replaced.Contains(row.Isbn13))
            .ToArray();
        db.BookNeighbors.RemoveRange(stale);
        db.BookNeighbors.AddRange(replacementRows.Select(row => ToEntity(current, row)));
        generation.Switch(current, bookCount, computedAt);
        await db.SaveChangesAsync(cancellationToken);
        LastRows = replacementRows.ToArray();
        return current;
    }

    private async Task<RecommendationGeneration> CurrentGenerationAsync(CancellationToken cancellationToken)
    {
        var generation = await db.RecommendationGenerations
            .SingleOrDefaultAsync(item => item.Id == 1, cancellationToken);
        if (generation is null)
        {
            generation = RecommendationGeneration.Singleton();
            db.RecommendationGenerations.Add(generation);
        }

        return generation;
    }

    private static BookNeighbor ToEntity(Guid generationId, BookNeighborRow row) =>
        new(generationId, row.Isbn13, row.Rank, row.NeighborIsbn13, row.Score, row.Reason);
}
