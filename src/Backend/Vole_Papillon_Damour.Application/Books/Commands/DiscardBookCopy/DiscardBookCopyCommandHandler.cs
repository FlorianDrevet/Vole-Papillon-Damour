using ErrorOr;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Vole_Papillon_Damour.Application.Books.Common;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.NotFoundReports.Common;
using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.BookMovementAggregate;
using Vole_Papillon_Damour.Domain.BookMovementAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.Common.Errors;

namespace Vole_Papillon_Damour.Application.Books.Commands.DiscardBookCopy;

public sealed class DiscardBookCopyCommandHandler(
    IProjectDbContext dbContext,
    IDateTimeProvider dateTimeProvider,
    INotFoundReportLapser notFoundReportLapser)
    : IRequestHandler<DiscardBookCopyCommand, ErrorOr<DiscardBookCopyResult>>
{
    private const string DiscardNote = "Exemplaire jeté depuis la recherche du catalogue.";

    public async Task<ErrorOr<DiscardBookCopyResult>> Handle(
        DiscardBookCopyCommand command,
        CancellationToken cancellationToken)
    {
        if (!BookCode.TryCreate(command.Isbn, out var isbn13))
        {
            return Errors.Book.InvalidIsbn(command.Isbn);
        }

        if (command.VolunteerId is null || command.VolunteerId.Value == Guid.Empty)
        {
            return Error.Validation("Book.InvalidVolunteerId", "A volunteer identifier is required.");
        }

        if (command.ClientGestureId == Guid.Empty)
        {
            return Error.Validation("Book.InvalidClientGestureId", "A client gesture identifier is required.");
        }

        var occurredAt = dateTimeProvider.UtcNow;
        if (occurredAt.Kind != DateTimeKind.Utc)
        {
            return Errors.Book.InvalidScanTimestamp();
        }

        var canonicalIsbn13 = isbn13;

        try
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

            var book = await dbContext.Books
                .SingleOrDefaultAsync(candidate => candidate.Id == isbn13, cancellationToken);
            if (book?.RedirectedToIsbn13 is { } redirectedToIsbn13)
            {
                canonicalIsbn13 = redirectedToIsbn13;
                book = await dbContext.Books
                    .SingleOrDefaultAsync(candidate => candidate.Id == canonicalIsbn13, cancellationToken);
                if (book is null)
                {
                    return Errors.Book.RedirectTargetNotFound(canonicalIsbn13.Value);
                }
            }

            if (book is null)
            {
                return Errors.Book.NotFound(canonicalIsbn13.Value);
            }

            var existingMovement = await dbContext.BookMovements
                .SingleOrDefaultAsync(
                    movement => movement.ClientGestureId == command.ClientGestureId,
                    cancellationToken);
            if (existingMovement is not null)
            {
                var existingResult = await BuildExistingResultAsync(
                    existingMovement,
                    canonicalIsbn13,
                    cancellationToken);
                if (existingResult.IsError)
                {
                    return existingResult.Errors;
                }

                await transaction.CommitAsync(cancellationToken);
                return existingResult.Value;
            }

            if (book.QuantityAvailable <= 0)
            {
                return Errors.Book.NoAvailableStockToDiscard();
            }

            book.DiscardAvailableCopy(occurredAt);
            var movement = BookMovement.Create(
                BookMovementId.CreateUnique(),
                canonicalIsbn13,
                BookMovementType.Discard,
                quantity: -1,
                occurredAt,
                receivedAt: occurredAt,
                clockSuspect: false,
                scanSessionId: null,
                command.VolunteerId,
                assoEventsId: null,
                DiscardNote,
                command.ClientGestureId);
            dbContext.BookMovements.Add(movement);

            if (book.QuantityAvailable == 0)
            {
                await notFoundReportLapser.LapseIfUnavailableAsync(
                    canonicalIsbn13,
                    occurredAt,
                    cancellationToken);
            }

            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return new DiscardBookCopyResult(
                canonicalIsbn13.Value,
                book.QuantityAvailable,
                movement.Id.Value,
                AlreadyProcessed: false);
        }
        catch (DbUpdateConcurrencyException)
        {
            dbContext.ChangeTracker.Clear();
            var winningMovement = await dbContext.BookMovements
                .AsNoTracking()
                .SingleOrDefaultAsync(
                    movement => movement.ClientGestureId == command.ClientGestureId,
                    cancellationToken);
            if (winningMovement is not null)
            {
                var existingResult = await BuildExistingResultAsync(
                    winningMovement,
                    canonicalIsbn13,
                    cancellationToken);
                return existingResult.IsError ? existingResult.Errors : existingResult.Value;
            }

            var currentBook = await dbContext.Books
                .AsNoTracking()
                .SingleOrDefaultAsync(candidate => candidate.Id == canonicalIsbn13, cancellationToken);
            return currentBook is null
                ? Errors.Book.NotFound(canonicalIsbn13.Value)
                : currentBook.QuantityAvailable <= 0
                    ? Errors.Book.NoAvailableStockToDiscard()
                    : Errors.Book.StockChangedDuringDiscard();
        }
        catch (DbUpdateException)
        {
            dbContext.ChangeTracker.Clear();
            var winningMovement = await dbContext.BookMovements
                .AsNoTracking()
                .SingleOrDefaultAsync(
                    movement => movement.ClientGestureId == command.ClientGestureId,
                    cancellationToken);
            if (winningMovement is null)
            {
                throw;
            }

            var existingResult = await BuildExistingResultAsync(
                winningMovement,
                canonicalIsbn13,
                cancellationToken);
            return existingResult.IsError ? existingResult.Errors : existingResult.Value;
        }
    }

    private async Task<ErrorOr<DiscardBookCopyResult>> BuildExistingResultAsync(
        BookMovement movement,
        BookCode isbn13,
        CancellationToken cancellationToken)
    {
        if (movement.Type != BookMovementType.Discard || movement.Isbn13 != isbn13)
        {
            return Errors.Book.ClientGestureAlreadyUsed(movement.ClientGestureId!.Value);
        }

        var book = await dbContext.Books
            .AsNoTracking()
            .SingleOrDefaultAsync(candidate => candidate.Id == isbn13, cancellationToken);
        if (book is null)
        {
            return Error.Unexpected(
                "Book.DiscardMovementWithoutBook",
                "The idempotent discard points to a missing book.");
        }

        return new DiscardBookCopyResult(
            isbn13.Value,
            book.QuantityAvailable,
            movement.Id.Value,
            AlreadyProcessed: true);
    }
}
