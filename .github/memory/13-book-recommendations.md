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
- No algorithm change or Azure resource change was made during the 2026-12-11 triage. The scan-close filter was delivered by [PR #442](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/442), merged 2026-12-12; PR #440 contains the Catalog SSR safeguard. Raising Worker/API limits is a paid option and was declined for this deployment; the Worker recomputation remains a follow-up to profile.

## 2026-12-14 DEV recommendation-worker optimization

- The audit in `audits/audit-14-12-2026.md` records 26/26 failed `ProcessBookRecommendations`
  requests on 2026-12-14 (p95 153.16 s, max 631.21 s), 22 recent Worker exits with code 137,
  and a prior 99% memory peak. These signals make memory pressure likely but do not prove the
  cause of each failed request; stage timings remain a follow-up.
- The recommendation queue now sends one profile-refresh command for the ISBNs in a batch,
  reads candidate profiles and summary-update books in batches, and reports provider read
  failures by ISBN. Provider calls remain sequential because rate limits have not been
  verified.
- Incremental neighbor computation merges scores for changed candidates with existing top-K
  rows when exact; it fully rescans changed queries and query rows that already contain a
  changed candidate. Differential tests compare its effective result with a full recompute.
- The Application suite passes 893/893 and the post-rebase Graphify update rebuilt 43,101 nodes /
  144,768 links / 936 communities. Stryker 5.1 produced no report after 11 idle minutes and was stopped; no
  mutation score is available. The pinned SDK 10.0.404 is absent, so local checks used
  installed SDK 10.0.301 with `global.json` restored afterward.
- No algorithm weights, SQL schema, SQL view/procedure, Azure capacity or concurrency changed.
  The generation does not persist a scoring/top-K version, so run a full rebuild after future
  changes to those rules until version metadata is added. The separate profile tracking fix
  is still in PR #443; measure its impact separately.
- The complementary batch/query and incremental top-K changes are in [PR #447](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/447), merged on 2026-12-14.

## 2026-12-22 Worker recovery and split recomputation (lots 1 and 2)

- Hourly `RecommendationsRecovery` timer (minute 30) runs `RecoverRecommendationJobsCommand`. It
  requeues in-progress jobs whose run outlived a 60 min lease (`BookRecommendationJob.ReleaseExpiredLease`),
  pending jobs older than 2 h, and failed jobs with attempts left (1 h backoff). A job whose every
  attempt stopped is marked Failed (`GaveUp`), not retried. Each run touches at most 2000 jobs,
  saves before publishing, and logs a warning for jobs stuck over 24 h or exhausted.
- The sweep is off by default: `Recommendations:RecoveryEnabled` (`RecommendationOptions`). With it
  off, the sweep only reports. Keep it off until the compact recomputation is deployed and measured:
  about 1,900 blocked books would otherwise run the current heavy recomputation again.
- Compact table `BookSimilarityFeatures` (migration `AddBookSimilarityFeatures`): one row per found notice
  with the features the neighbour computation needs, the notice fetch time it was built from, and
  `NeighborsPending`. A row is rebuilt from the notice JSON when its fetch time differs from the profile's, so
  every `RecordNotice` must carry a new fetch time. `BookNeighborCatalog` (shared reader) rebuilds in chunks of 500.
- `RecomputeBookNeighborsCommand` (embedding step, used by `ProcessBookRecommendations`) refreshes text and
  embedding of the requested books and of the books sharing their work, reads notice JSON and summaries only for
  those work groups, then sets `NeighborsPending` on the requested and re-embedded books. It no longer computes
  neighbours, so a job becomes Ready after embedding.
- `RecomputeBookNeighborPassCommand` (Worker timer `RecommendationsNeighborPass`, minutes 15 and 45) computes the
  pending books as one new generation: incremental over the pending books, or the whole catalogue when every book
  is pending. It then clears flags stamped before it started (`UpdatedAt <= startedAt`). A flag set during a pass
  survives it. Expect up to 30 minutes between a job Ready and its neighbours.
- Flags are set and cleared with `ExecuteUpdate`, not with tracked entities: a tracked copy went stale and
  silently dropped a write in tests.
- `NeighborComputer.ComputeForBooks` builds a candidate only when its score enters the top-K heap.
- Equivalence: `RecomputeBookNeighborsEquivalenceTests` runs the former handler (copied from main under
  `Application.tests/Recommendations/Legacy`) and the new embedding step followed by the pass, on identical
  databases, over full and incremental runs. It compares neighbours, written rows, embedded texts and stored profiles.
- Not done: stage timings, reading the poison queue, the Azure alert rule, and any measurement on Azure. Nothing
  is deployed. Deploy order: Books runtime (API and Worker, with migrations) before relying on the pass timer.
