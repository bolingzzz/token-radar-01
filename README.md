[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/bolingzzz/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/bolingzzz/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
# Token Radar

A token launch radar for the make.fun `token-radar-01` bounty. It reads a sealed
DefiLlama snapshot of every protocol, ranks the ones that record no token by what
a launch would be worth, and writes a static dashboard with a farm plan for each.

## Model (radar-4, comps-calibrated)

```
implied = TVL × multiple × growth × maturity
```

- **multiple** — the median market-cap / TVL of the live-token protocols in the same
  category, shrunk toward the global median when the category is thin:
  (n × category median + 3 × global median) / (n + 3); a category with no live peers
  uses the global median. Every multiple is clamped to 0.05–2.0.
- **growth** — 1 + clamped 7-day TVL change (−60% to +120%) × 0.5.
- **maturity** — 0.7 + 0.3 × min(age, 4 years) / 4 years; age unknown counts as 1 year.

The model is tested, not just stated: the live-token peers are split into two seeded
halves, the multiples are fitted on one half and the market caps of the other half are
predicted, then the halves swap. Both error measures (median absolute % error and
median log error) are reported on the dashboard, honestly, against a TVL-only
baseline — on this snapshot the terms do not clearly beat a single global multiple
on unseen data, and the dashboard says so.

The board covers the snapshot's whole watchlist, plus the rankable pre-token protocols
below the $50M floor. Excluded from ranking, by the same visible rule the house used
for the watchlist: centralised exchanges, bridges, liquid staking / restaking products,
version-marked names, names carrying wrapped / staked / staking, and names beginning
with an exchange's name. A ticker-collision check (below-floor rows only) additionally
excludes names that tokenise to an already-traded symbol (e.g. `avETH` → ETH). See
`NOTES.md` for the full exclusion rules and their limits.

Each row carries a confidence tier (High / Medium / Speculative, from watchlist
membership, age and category) shown as a badge in the dashboard, launch odds (the
share of same-category, same-age-band protocols that already record a token — a base
rate, shown not used to price), and a category-specific 10-step farm plan (allocator,
RWA, DEX/CDP, lending, …) ending in a net-per-hour verdict (Worth farming / Marginal /
Skip, under a stated airdrop assumption). The dashboard shows an aggregate metrics
strip (total pipeline implied value, median row multiple, row count, tier counts), an
integrity strip accounting for all 758 snapshot protocols, a Coverage tab with every
lane, and offline Copy JSON / Download CSV export buttons. The detail view names the
live-token peers each row is priced from.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22.18 or later, standard library only, no network. `main.ts` reads the snapshot
(default `/input/snapshot.json`) and writes `board.json`, `data.js`, `dashboard/`,
`screenshots/` and `dossier.json` to the output directory. The run is deterministic:
the same snapshot bytes always write the same output bytes.

Open `out/dashboard/index.html` in a browser (it reads `out/data.js` beside it).
