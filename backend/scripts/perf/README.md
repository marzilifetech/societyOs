# Load tests

The measuring half of [ARCHITECTURE.md](../../../docs/guidelines/ARCHITECTURE.md)
§8: k6 scenarios for the four journeys that carry the load, run against a
**local** stack limited to production's size. Never against production. The
scenarios write gate entries and SOS alerts at 500 virtual users.
`k6/target.mjs` refuses any marzitech.in host, and any other host not named
in `LOAD_ALLOW_HOST`.

| Scenario                | What one virtual user does                                                                           | Default VUs |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ----------- |
| `k6/resident-home.js`   | opens Home (six reads at once), reads for 5–15 s                                                     | 400         |
| `k6/staff-gate.js`      | guard Home, logs a visitor at the gate, checks twice at 5 s, the resident answers, the guard sees it | 60          |
| `k6/admin-dashboard.js` | every dashboard panel at once, then a minute open                                                    | 20          |
| `k6/sos.js`             | a resident raises an SOS, responders list it, a guard acknowledges, an admin resolves                | 20          |
| `k6/all.js`             | all four together, 500 VUs                                                                           | 500         |

**Pass mark:** p95 under 1.5 s and under 1% of requests failing, per run
(`THRESHOLDS` in `k6/target.mjs`).

## Running one

Everything runs from this directory. `load-env.cjs` sets the environment for
the server and the seed alike. It refuses to run beside a `.env` (the server
would load its real credentials), blanks every push, payment, storage and
error-report credential, and uses Redis database 9.

```bash
cd backend/scripts/perf

# 1. A throwaway database (the name must end in _load, _test or _e2e).
createdb societyos_load_test
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/societyos_load_test \
  npx prisma db push --skip-generate --schema ../../prisma/schema.prisma

# 2. Seed it: TRUNCATES EVERY TABLE, then writes .load-tokens.local.json.
npx ts-node seed-load.ts

# 3. The server: the production image, limited to the instance's 2 CPUs and
#    2 GB, logging to a file. Build from the repository root.
docker build -f ../../Dockerfile -t societyos-backend:load ../../..
docker run --rm --cpus 2 --memory 2g -p 3100:3100 \
  -e LOAD_DATABASE_URL=postgresql://postgres:postgres@host.docker.internal:5432/societyos_load_test \
  -e LOAD_REDIS_URL=redis://host.docker.internal:6379/9 \
  -w /repo/backend/scripts/perf societyos-backend:load \
  node -r ./load-env.cjs ../../dist/main.container.js > load-server.log
#    (Without Docker: cd ../.. && pnpm build && cd scripts/perf &&
#    node -r ./load-env.cjs ../../dist/main.container.js > load-server.log —
#    unlimited, so faster than the instance; say so when quoting numbers.)

# 4. A scenario (k6 from Homebrew, or the grafana/k6 image).
cd k6 && k6 run all.js

# 5. Per-route p50/p95/p99 from the server's side.
cd .. && npx ts-node latency-report.ts load-server.log
```

`LOAD_DATABASE_URL`, `LOAD_REDIS_URL` and `LOAD_PORT` (default 3100) override
the defaults. `VUS` and `HOLD` change a single scenario's load; `HOLD=10m`
makes `all.js` a soak.

Postgres and Redis run on the host. On the instance they share the box with
the API, so a local run that passes is necessary, not sufficient. Re-seed
before each run: a run leaves thousands of gate entries behind.

## What the numbers are for

They answer the questions ARCHITECTURE.md asks before any rewrite: which
routes miss p95 < 1.5 s at this load, whether the cost is the database or the
process (the server's `runtime` log line every minute has event-loop delay
and memory), and whether a fix moved it. Quote the scenario, VUs, hold time
and CPU limit with any number.
