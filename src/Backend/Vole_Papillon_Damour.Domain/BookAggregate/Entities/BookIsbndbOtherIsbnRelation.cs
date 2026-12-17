using Vole_Papillon_Damour.Domain.BookAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.BookAggregate.Entities;

/// <summary>
/// A directional ISBNdb other-ISBN link. Reads treat links as bidirectional; storing
/// their source preserves exactly which notice supplied each alias.
/// </summary>
public sealed class BookIsbndbOtherIsbnRelation
{
    private BookIsbndbOtherIsbnRelation()
    {
    }

    public BookIsbndbOtherIsbnRelation(BookCode sourceIsbn, BookCode relatedIsbn)
    {
        SourceIsbn = sourceIsbn;
        RelatedIsbn = relatedIsbn;
    }

    public BookCode SourceIsbn { get; private set; }
    public BookCode RelatedIsbn { get; private set; }
}
