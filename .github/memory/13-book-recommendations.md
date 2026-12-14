# 13 - Book Recommendations

## Public similar-book suggestions

- `src/Backend/Vole_Papillon_Damour.Infrastructure/Services/Recommendations/RecommendationOptions.cs`
  supplies the defaults for the recommendation API: `SimilarMinScore = 0.50`,
  `SimilarMinCount = 1`, and `SimilarMaxCount = 20`. `Recommendations:Enabled` still gates
  recommendation reads and computation; check `NEXT.md` and the activation runbook before
  assuming a deployment is active.
- `GetSimilarBooksQueryHandler` reads the current neighbor generation, filters by score,
  canonical public visibility, and available or announced stock, then applies the minimum and
  maximum counts.
- Incremental recomputation is requested by `ProcessBookRecommendationsCommandHandler` and
  persisted by `SqlBookNeighborWriter`. It now locks the singleton generation row and
  transactionally replaces only affected ISBN lists in the active generation; a full rebuild
  still writes a new generation and switches the active pointer. This avoids copying every
  unchanged neighbor row for each queue batch and serializes concurrent incremental writes.
- During ISBNdb catch-up, the handler creates a missing per-book job and enqueues every
  processed found/absent ISBN after its page commits when recommendations are enabled. The
  separate catalog backfill is still required to queue books that catch-up has not processed.
- The 2026-10-25 production telemetry showed failures on the former `INSERT ... SELECT`
  generation-copy command, but did not retain the underlying SQL Server error code. The copy
  path has been removed; a SQL Server integration run is still needed to verify the write
  against a live SQL Server provider.
- Catalog renders the public list in
  `src/Catalog/src/app/features/book-detail/similar-books/`. One returned book is enough to
  show the section. Multiple items use a horizontal, snap-scrolling track; accessible previous
  and next buttons appear only while more content is available in that direction. The scroll
  uses the Catalog's global reduced-motion rule.
- Member recommendations are composed on request from favorites, purchases, selection and
  the active `BookNeighbors` generation. `GetMyRecommendationsQueryHandler` now derives the
  `UserId` directly from the authenticated external ID and does not synchronize the Entra
  display name on this read path; member identity is still synchronized by the existing
  account/favorite write flows.
- The current behavior is specified in `docs/recommandations-livres/07-specification.md`.
  Component regressions live in `similar-books.component.spec.ts`; backend defaults and query
  behavior are covered by the Infrastructure and Application recommendation test projects.
- `Book.Summary` is ISBN-level bibliographic data and the public book detail reads it directly. `WorkGrouping` receives summaries keyed by ISBN and prefers that value, with a legacy-profile fallback. `RefreshBookSimilarityProfilesCommandHandler` copies a fetched legacy summary into an empty `Book.Summary` and clears summary fields before persisting refreshed `NoticeJson`; profile refresh remains gated by `Recommendations:Enabled`.
- Production recommendations performance follow-up: `GetMyRecommendationsQueryHandler` no longer calls `MemberIdentityService.EnsureAsync` on reads, avoiding profile/Entra synchronization in the homepage request. Personalized output is still composed at read time from precomputed `BookNeighbors` and member activity. Application tests pass 886/886. The related performance changes are in [PR #427](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/427), merged 2026-11-23; deployment state was not confirmed in the 2026-12-11 DEV review.

## 2026-12-11 DEV recommendation-worker latency

- Seven-day App Insights data recorded 144 `ProcessBookRecommendations` invocations, p95 235.8 s, max 311.8 s, with 142 marked failed. On 2026-12-11 13:20–13:40 UTC, Worker memory reached 99% of its 0.5 GiB limit and CPU reached 93.8% of its 0.25 vCPU limit; the Worker later exited with code 137. Instrumented dependency duration explains only a small portion of the longest invocation.
- `RecomputeBookNeighborsCommandHandler` loads visible books and all found similarity profiles, deserializes each notice and computes incremental neighbor changes across the eligible corpus. That full-corpus traversal is the leading code-level optimization candidate; profile timings and prove equivalent neighbor output before changing it.
- [PR #440](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/440) deployed the API/Worker image on 2026-12-14 without changing capacity. At 09:02:15 UTC, `ProcessBookRecommendations` failed after 95.6 s when the isolated .NET worker exited with code 137; Worker memory peaked at 99% and CPU approached its 0.25 vCPU limit. SQL and outbound dependency time account for only a few seconds, so local full-corpus processing is the leading cause. Follow-up [PR #443](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/443) adds `AsNoTracking()` for profile reads and attaches only profiles that need updates; it awaits review and a deployed telemetry check. API and Worker remain at 0.25 vCPU / 0.5 GiB because the user declined the paid increase. The earlier full-corpus traversal/deserialization and pairwise compute still merit profiling.
