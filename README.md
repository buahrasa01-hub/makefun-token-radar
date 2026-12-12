# Token Radar — expected value = peer odds x Huber value (walk-forward x2.09, odds Brier 0.153 / AUC 0.845 held out twice), all 758 accounted for, 198 ranked, costed farm verdicts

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
- `screenshots/` — four renders of the page: the ranked board first, a protocol detail drawer with its full costed farm plan, the FARM-filtered board with model evidence below it, and the model & validation view.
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

## The model (radar-10.0)

Expected value, fitted and held out twice (5-fold + walk-forward) on the snapshot alone; no name special-cased.

```
conditional = exp(8.780 + 0.416 x ln TVL)          Huber IRLS log-log, 94 board-like priced comps
            x category residual multiplier (shrunk n=12) x missing-listing-date adjustment
peer odds   = logistic(age, age^2, log TVL, 7d growth, category token rate, Ethereum-primary,
              major-alt-chain-primary, own-chain, size^2; ridge lambda 0.5) on 518 peers
expected    = conditional x peer odds               board ranks by expected value
rank range  = 10-90th percentile over 200 bootstrap refits of the value model (seeded, deterministic)
farm $/h    = (odds x 7.5% pool x share - gas - T-bill carry hurdle) / hours on $1,000 held 84 days,
              gas = Ethereum $18/~6 tx else $4/~6 tx, carry = 4.3% risk-free net of ~3% deposit
              yield on supplied capital, where
              share = 0.5 x min($1k/TVL, 0.1%) + 0.5 / eligible wallets (TVL/$10k, floored
              5,000, capped 200,000): half the pool by capital, half by activity. The plan
              steps state the same $1,000 and 84 days. Verdict FARM >= $10/h, WATCH >= $0/h
```

**Training sets.** Priced comps must resemble the board: bridge, canonical-bridge, liquid-staking,
liquid-restaking, restaked-BTC and CEX tokens are priced in another regime and never rank, so they
do not train the value curve (94 comps of 128 with a usable cap). Odds peers are the protocols that could
rank (pre-token, standing on their own) or already record a token, with a listing date (518 peers,
327 record a token, base rate 0.631). Watchlist membership is never a feature: the watchlist is
pre-token by construction, so it would leak the label.

**Held-out evidence (all recomputed at run time, rates in-fold — no leakage):** value median miss
**x3.63** 5-fold, **x3.44** leave-one-out, **x2.09** expanding walk-forward by listing date
(second half, n=36), vs flat 0.20xTVL x5.00 5-fold. Peer odds **AUC 0.845, Brier 0.153** 5-fold
(n=518); walk-forward AUC 0.737, Brier 0.206 — held out twice. **Term ablation:** every value term
(flat, Huber size, category, missing-date, slug-hash placebo) and every odds term (base rate, age,
age squared, size, growth, category rate, Ethereum-primary, major-alt-chain, own-chain, size
squared, placebo) is added in order and scored 5-fold held-out; the placebos
are rejected. **Protocol accounting:** all 758 protocols in exactly one of nine groups (40 watchlist +
20 off-list at/above the $50M floor + 138 early below it + 94 priced comps + 322 token-recorded
non-comps + 144 set aside), with a board checksum, named never-ranked giants, and a full
758-row ledger. **Validation:** odds
calibration by held-out decile, a model-vs-actual cap scatter over the 94 comps, farm sensitivity
across drop shares, and board aggregates by category and chain. **Integrity strip:** 758
protocols, 342 pre-token, 94 priced comps usable, 113 missing `listed_at`, 4 missing `change_7d`,
0 duplicate slugs, watchlist covered 40/40.

- **Coverage.** Watchlist (40) plus every other pre-token protocol that is not a product of one that
  trades: 20 off-list at/above the floor and 138 early below it, 198 ranked in all. The exclusion
  categories follow the kit's watchlist rule exactly, so Cross Chain Bridge (Circle Gateway) ranks.
- **Set aside.** Live tokens and wrapped/staked/bridged/versioned products, listed under the board.

## The farm plan

Each row carries 7–8 steps, each with a cost and a time, derived from the protocol's own record
(category, first chain, TVL, age). The middle steps come from a per-category playbook, so a lending plan
(supply / borrow / repay) differs from a DEX plan (LP / route a swap), an RWA plan (mint after KYC),
a curator plan (vault shares), a staking plan and a bridge's "do not park capital here" note. Cost and
hold figures scale with the protocol's TVL and age; nothing is a slogan reused for every row.

## The page

`dashboard/index.html` + `app.css` + `app.js` render four tabs — **Board** (rank range, protocol,
TVL, 7d, no-token age, peer odds, conditional value, expected value with P25-P75 and P10-P90 ranges,
costed farm verdict with drop/fees breakdown, net/hour), **Ledger** (all 758 protocols with disposition
and reason), **Live tokens / priced comps** (cap/TVL, model cap, actual/model residual, set-aside
products), and **Model & validation** (formula, category/chain multiples, scatter, calibration,
sensitivity, integrity, aggregates). The board filters by search, category, chain, minimum TVL, segment,
tier and verdict, sorts, exports CSV/JSON, and carries a farm sandbox (deposit, drop-share and horizon
sliders) that recomputes every verdict live. A detail drawer per protocol shows its arithmetic and farm
plan; deep links: `#row-<slug>`, `?detail=<slug>`, `?view=ledger|live|model`.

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
