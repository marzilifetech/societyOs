# backend/test

## What is real

| Path                                     | What it does                                                                                                                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `support/env.ts`                         | Test env. **Refuses any database whose name does not end in `_e2e`/`_test`** — the suite truncates every table, and this machine has ~55 local databases including the live `societyos`.              |
| `support/app.ts`                         | Boots the **real** `AppModule` with the same URI versioning and `ValidationPipe` options as `src/main.container.ts`, so global guards, interceptors and the exception filter are genuinely exercised. |
| `support/seed.ts`                        | Two complete, independent societies. Two is the minimum that can prove isolation: with one society every query looks correctly scoped because there is no other tenant's data to leak.                |
| `support/routes.ts`                      | Reads the committed `contract/routes.snapshot.txt`, so suites are driven by the manifest and a new route is covered the moment it is emitted.                                                         |
| `support/tenancy-gaps.ts`                | The two **shrink-only** allowlists of known gaps.                                                                                                                                                     |
| `generated/cross-tenant.e2e-spec.ts`     | For every single-param `GET`, asks society A's admin for society B's row. A 200 is a leak.                                                                                                            |
| `generated/society-exposure.e2e-spec.ts` | Characterisation tests pinning the gaps found. `it.failing` = currently broken, flips to passing when fixed.                                                                                          |
| `boot.e2e-spec.ts`, `seed.e2e-spec.ts`   | Prove the harness and fixture themselves.                                                                                                                                                             |

## What is NOT real — the pre-existing `*.e2e-spec.ts` files

The 19 files that predate this harness (`multi-tenant-isolation`, `rbac`, `admin-scope`,
`visitor-gate`, …, 813 lines total) **do not test the application.** They define helper
closures inside themselves and assert against those. For example
`multi-tenant-isolation.e2e-spec.ts` builds a local `guarded()` function and checks that it
throws — it never constructs the app, never touches Prisma, and never reaches
`common/tenancy/tenant.extension.ts`. **It would pass with tenant isolation deleted entirely.**

They were also never wired into CI: `test:e2e` appeared in no workflow, so none of them had
ever run.

They are left in place for now because a few document real intent worth porting. They are
**not** evidence of anything. Do not cite them as coverage. Deleting them, once their intent
is ported into `generated/`, is tracked as the remaining Phase 0 item.
