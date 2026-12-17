using ErrorOr;
using MediatR;
using Vole_Papillon_Damour.Application.Books.Common;

namespace Vole_Papillon_Damour.Application.Books.Queries.GetScanCatalogBook;

public sealed record GetScanCatalogBookQuery(string Code, bool IncludeRelated = false)
    : IRequest<ErrorOr<ScanCatalogBookLookupResult>>;
