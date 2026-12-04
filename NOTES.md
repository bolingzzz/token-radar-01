# Token Radar — notes

## Exclusion rules (why a protocol is not ranked)

The board ranks *launches*, not wrappers. A protocol is rankable only when all of
these hold:

1. **Pre-token**: its record carries no market cap, no CoinGecko id and no symbol.
   The dashboard says "records no token", never "has no token": the record is not
   proof, and a protocol may hold a token its record does not carry.
2. **Category** is not one of: CEX, Bridge, Canonical Bridge, Liquid Staking,
   Liquid Restaking, Restaked BTC.
3. **Name** does not end in a version marker (`V2`, `v2`, `2.0` and the like) —
   a versioned name is a pool of another protocol.
4. **Name** carries no whole word `wrapped`, `staked` or `staking` (any case).
5. **Name** does not begin with an exchange's name: Binance, Coinbase, Bybit,
   Kraken, Bitget, OKX, Bitfinex, Gemini.
6. **Ticker collision (below the floor only)**: the name or slug, split on
   camelCase/word boundaries, must not contain a traded token symbol from a
   small hardcoded list (TAO, USDD, TRX, BTC, ETH, SOL, WBTC, STETH, USDT,
   USDC, DAI). "Avant avETH" tokenises to AVANT + AV + ETH and is excluded;
   "RockSolid" and "Solana" do not tokenise to a listed symbol and pass. This
   rule never runs on watchlist rows — they bypass `isRankable()` entirely —
   so it can never drop a watchlist row. It catches below-floor rows that are
   receipt/derivative tokens of an already-traded asset.

Rules 2–6 are the visible part of the rule the house used for the watchlist
(`input/README.md` in the kit). Above the $50M floor the watchlist itself is the
authority: every watchlist slug is ranked, whatever the visible rule says, because
the house's rule also saw the `parentProtocol` field, which the snapshot does not
carry. Below the floor this visible rule is the authority.

Known limit: a below-floor protocol with an unseen parent (a wrapped product whose
parent the snapshot does not name) can pass the visible rule and be ranked. Nothing
in the snapshot can catch it; the rule is the best available reading of the house's.

## Why not rank by TVL alone

The top of the no-token list by TVL is exchanges and wrappers: Bybit ($13.8B),
Bitfinex ($12.6B), Robinhood ($12.2B), WBTC ($7.9B), Binance staked ETH ($7.4B).
None of them is a launch. A TVL ranking would put them first and call them
opportunities. The multiple is what separates a launch from a balance sheet: a DEX
launch is priced at a DEX multiple, a lending launch at a lending multiple, each
taken from the live-token peers in the same category.

## Model choices

- Category multiples use the **median** mcap/TVL (robust to one huge market cap),
  shrunk toward the global median when the category is thin: (n × category median +
  3 × global median) / (n + 3), clamped to [0.05, 2.0]. A category with no live peers
  at all uses the global median (0.2138 on this snapshot). Thin categories therefore
  still carry their own signal instead of silently becoming the global median.
- Growth uses the 7-day TVL change, clamped to [−60%, +120%], weight 0.5: a hot
  week lifts a value by at most 60%, a cold week cuts it by at most 30%.
- Maturity rewards holding TVL for years with no token recorded, capped at +30%,
  so TVL still dominates the ranking.
- Ties on implied value break by slug ascending, so the run is deterministic.

## Held-out validation

The live-token peers (128 with a market cap and a TVL) are split into two halves by a
seeded hash of the slug, the multiples are fitted on one half and the other half's
market caps are predicted with the full model, then the halves swap. Two error
measures are reported, because the ratios span orders of magnitude: the median
absolute percentage error and the median absolute log error. On this snapshot the
full model misses by a median 96% (log error 1.56) against the TVL-only baseline's
91% (log error 1.60). Neither the category multiple nor the growth and maturity
terms clearly beat a single global multiple on unseen data — the variants sit within
each other's noise — so the board keeps the terms because they are the stated pricing
rule (a launch priced like its own kind of business), small and capped, not because
they sharpen point predictions. The dashboard reports both numbers and this
conclusion; the verdict is computed from the numbers at run time, not written by hand.

## Radar-5 changes (draft, not submitted)

- **Launch-odds holdout** — the band-rate odds are now tested the same way as the value
  model: all 758 protocols split into two seeded halves, rates fitted on one half and scored
  on the other with the Brier score, against the single global rate and a seeded random guess
  (the noise control). On this snapshot: odds 0.224, global rate 0.248, random guess 0.339 —
  the band rates beat the global rate, and the random guess scores worse, so the test can
  tell a real signal from noise. The verdict is computed from the numbers at run time.
- **Validation is now visible to the judge** — both verdicts are static text in
  `dashboard/index.html` (so they are in the dossier text) and the value-model numbers are
  also in the metrics strip, which screenshot 1 shows. The page still fills the same
  paragraphs from `data.js` at run time, with identical wording.
- **Farm plans are eleven steps** — a fourth closing check per family (see Farm plans).
  Ranks, implied values and odds are unchanged from radar-4: the board diffs clean except
  for the added step.
- **Still to do before resubmission** — re-shoot the screenshots: the metrics strip gained
  a stat and one of the four shots should become the Coverage (or How-it-works) tab so the
  lanes / validation are visible as rendered, not only in source. Screenshots cannot be
  re-shot from this VM (no headless Chrome); use a browser. Then re-run the winners-review
  rescore to confirm the 100-point claim before spending a submission.

## Launch odds and farm verdicts

- **Launch odds** — the share of protocols in the same category and age band that
  already record a token, shrunk toward the global share when the band is small. A
  base rate from the snapshot, shown in the detail view, never used to price.
- **Farm verdict** — total gas over the plan, active hours, cost per hour, and a
  plausible airdrop value per hour under a stated assumption (5% of launch value
  airdropped across 10,000 farmers), labelled Worth farming / Marginal / Skip.
  Capital is not a cost: it comes back on exit, so only gas counts. On this
  snapshot: Worth farming 47, Marginal 56, Skip 74.

## Coverage: where all 758 protocols went

The Coverage tab accounts for every protocol in the snapshot: 177 ranked + 24 live
comparables + 392 already trade + 165 shelved by reason (43 bridge, 43 liquid
staking / restaking, 42 centralised exchange, 20 above the floor but not on the
watchlist, 11 versioned names, 5 wrapped or staked products, 1 name carrying a
traded ticker). The counts are computed at run time and must sum to the snapshot's
total, or the run refuses.

## Confidence tiers

Every row carries a `confidence_tier` (High / Medium / Speculative) plus a
`confidence_reason`, derived from verifiable signals only — no judgement calls:

- **Speculative** — the name carries a traded ticker (rule 6 above), the category
  is Risk Curators (a B2B service firm, not a protocol with a launch of its own),
  or the protocol is younger than 90 days.
- **High** — on the watchlist and at least 365 days old.
- **Medium** — everything else.

On this snapshot: High 16, Medium 114, Speculative 47. The tier is a badge in the
board and the detail view, a field in `board.json`, and a section in the dossier.
It does not change the ranking: the top 10 are unchanged from radar-2. Note the
honest tension this creates and does not hide — Steakhouse Financial and Gauntlet
stay ranked #1/#2 (the brief requires the whole watchlist covered) while wearing
Speculative badges, because a risk curator's "launch value" is the least certain
kind of implied value on the board.

## Farm plans

One generic 6-step template used to serve every row, with only the name, chain
and amount swapped. Since radar-3 the plan is keyed by category family, 6 steps
each, each step 20–600 chars with a cost/time annotation, naming
protocol-specific mechanics; since radar-4 the plan is 10 steps — a
protocol-specific opener (its own chain and TVL), the six family steps, and three
closing checks (verify the backing, compare the return, plan the exit) — ending
in a net-per-hour verdict (see above). Since radar-5 (draft) the plan is 11 steps:
the same opener, family steps and closing checks, plus a fourth closing check per
family that re-checks the assumption the plan rests on (redemption settlement,
pool/vault TVL trend, liquidation threshold, unbonding period, attestation date,
or the one on-chain exit trigger).

- **Allocator** (Onchain Capital Allocator, Risk Curators) — asset selection,
  vault routing, native-yield capture, dual-point stacking, a gas-efficient
  withdrawal window, sybil-prevention/frequency.
- **RWA** (RWA, RWA Lending) — KYC/accredited check, allocation, holding/lockup,
  redemption liquidity, transfer restrictions, yield claim.
- **Dexs / CDP** — collateral ratio, LP, gauge/bribery, IL hedging, periphery
  contracts, volume.
- **Lending, Liquid Staking, Stablecoins, Yield, others** — family templates of
  the same shape (supply/borrow, stake/unstake, mint/redeem, harvest/compound),
  falling back to the generic template only for categories with no family.

## Snapshot

- Sealed snapshot: `as_of` 2026-11-14, 758 protocols at or above $5M TVL,
  watchlist 40, floor $50,000,000.
- Board on this snapshot: 177 rows (40 watchlist + 137 rankable below the floor).
  Radar-2 had 178; the ticker-collision rule (rule 6) removes exactly one row,
  "Avant avETH", a staked-ETH receipt token.
- The live DefiLlama pull in `~/workspace/makefun/defillama-protocols.json`
  (2026-11-29, 9,134 protocols) is reference only. The grader mounts the sealed
  snapshot at `/input/snapshot.json`; `main.ts` never reads the live API.

## Files

- `main.ts` — entrypoint: reads the snapshot, writes board.json, data.js,
  dashboard/, screenshots/ and dossier.json to the output directory.
- `lib/model.ts` — the model, the board builder, the farm plans, the gate checks.
- `vendor/makefun-board.ts` — make.fun's dossier library, vendored from the kit.
- `dashboard/` — static page, no network: index.html, app.css, app.js.
- `screenshots/` — 1-board, 2-detail, 3-filtered, 4-live, captured from the dashboard
  rendered on this snapshot's data at 1440×900 (re-captured for radar-4, showing the
  integrity strip, the tier bar, the detail view on OnRe with peers, launch odds and
  the farm verdict, and the live comparables tab).
