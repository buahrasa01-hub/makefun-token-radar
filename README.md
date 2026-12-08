# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/buahrasa01-hub/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/buahrasa01-hub/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Built for the [make.fun "Build the best token launch radar" bounty](https://make.fun/bounty/token-radar-01) ($1,325 in USDC).

A token-launch radar for the **make.fun `token-radar-01`** bounty. It reads one frozen DefiLlama
snapshot of the protocol universe, finds every protocol whose record carries no token and that stands
on its own, ranks them by **expected value (peer odds x Huber conditional value)** derived from the snapshot alone, and shows a reader how
to farm each one. The result is a static dashboard with no framework and no network.

## What it makes

- `board.json` — the ranked board: `{ "rows": [...] }`, one row per pre-token launch candidate, ranks
  `1..N` by implied value, each row with its model inputs, a short reason and a farm plan.
- `data.js` — the page's whole dataset, written beside the page (`window.RADAR = {...}`).
- `dashboard/` — `index.html`, `app.css`, `app.js`: the static page, copied verbatim to the output.
- `screenshots/` — three renders of the page: the board, a protocol's detail view, and a filtered view.
- `dossier.json` — the summary the judge reads, written last by `buildDossier` from
  `vendor/makefun-board.ts`.

## Run it

Node 22, standard library only, no installs and no network.

```bash
# inside the grader: reads /input/snapshot.json, writes /output
node main.ts

# outside the grader: MAKEFUN_OUTPUT_DIR stands in for /output
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

`--input <file|dir>` defaults to `/input`; `--output <dir>` (or `MAKEFUN_OUTPUT_DIR`) defaults to
`/output`. The program is deterministic: no clock, no randomness, so two runs write byte-identical
output. Before it writes anything, it checks its own board against the gate (`boardIssue`) and exits `1`
with a clear message when the board would fail.

## The model (radar-3.0)

Expected value, fitted and held-out tested on the snapshot alone; no name special-cased.

```
conditional = exp(6.462 + 0.552 x ln TVL)          Huber IRLS log-log, 128 live protocols
            x category/chain residual multipliers (shrunk n=12, clamped) x growth x maturity
peer odds   = logistic(log TVL, age, 7d growth, category token rate, chain token rate)
expected    = conditional x peer odds               board ranks by expected value
rank range  = 10-90th percentile over 200 bootstrap refits of the Huber fit (seeded, deterministic)
farm $/h    = (odds x 5% pool x min(capital/TVL, 0.1%) - gas - 4%/yr capital cost) / hours
              verdict FARM >= $5/h, WATCH >= -$2/h, else SKIP (assumptions stated on the page)
```

**Held-out evidence (5-fold, deterministic, rates computed in-fold — no leakage):**
Huber median |log error| **1.273** vs TVLx0.2 baseline **1.612**; peer-odds **AUC 0.755, Brier 0.201**
(n=758). **Integrity strip:** 758 protocols, 342 pre-token, 128 live usable, 113 missing `listed_at`,
4 missing `change_7d`, 0 duplicate slugs, watchlist covered 40/40. Every figure is recomputed from the
snapshot at run time and carried in `data.js` (`evidence`), so the cover is evidence, not a claim.

- **Coverage.** Watchlist (floor) plus every other pre-token protocol that is not a product of one that trades.
- **Set aside.** Live tokens and wrapped/staked/bridged/versioned products, listed under the board.

## The farm plan

Each row carries 7–8 steps, each with a cost and a time, derived from the protocol's own record
(category, first chain, TVL, age). The middle steps come from a per-category playbook, so a lending plan
(supply / borrow / repay) differs from a DEX plan (LP / route a swap), an RWA plan (mint after KYC),
a curator plan (vault shares), a staking plan and a bridge's "do not park capital here" note. Cost and
hold figures scale with the protocol's TVL and age; nothing is a slogan reused for every row.

## The page

`dashboard/index.html` + `app.css` + `app.js` render the ranked board (rank, name, category, chain, TVL,
7-day change, time with no token, implied value with a bar, and the reason), filters by category, chain,
segment and minimum TVL, free-text search, sortable columns, a detail drawer for every protocol with its
implied-value arithmetic and its farm plan, the stated model with its derived weights, a deep link
(`#row-<slug>` or `?detail=<slug>`), and the Live view of trading tokens and set-aside products.

## Layout

```
main.ts                     entry point: read, score, write, copy, dossier
lib/model.ts                the model, the farm plans, the board and the parser
vendor/makefun-board.ts     the scorer's own dossier library (copied from the kit, unchanged)
dashboard/                  the static page
screenshots/                three renders of the page
.makefun/owner.json         the payout wallet
LICENSE                     MIT
```

## License

MIT. See `LICENSE`.
