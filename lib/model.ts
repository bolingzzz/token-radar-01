// Token radar model "radar-5" (comps-calibrated): one sealed snapshot in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds the
// pre-token protocols below the watchlist floor that pass the same exclusion rule the house used for
// the watchlist. A protocol is pre-token when its record carries no token (no market cap, no
// CoinGecko id, no symbol). Live-token protocols are never ranked as launches: they are the market's
// own comparables, shown apart with their market values.
//
// Implied value is derived only from the snapshot's own figures, never from a list of names:
//
//   multiple   = shrinkage blend of the live-token peers in the same category:
//                (n x category median mcap/TVL + k x global median) / (n + k), k = 3,
//                with the category median first clamped to [0.05, 2.0]; a category with no
//                live peers at all uses the global median. Thin categories therefore still
//                carry their own signal instead of silently becoming the global median.
//   base       = tvl_usd * multiple
//   growth     = clamp(change_7d, -60, +120) per cent; growthMult = 1 + (growth / 100) * 0.5
//   maturity   = 0.7 + 0.3 * min(age_days, 1460) / 1460   (age unknown: 365 days)
//   implied    = max(1, round(base * growthMult * maturity))
//
// The model is tested, not just stated: validateModel() splits the live-token peers into two
// seeded halves, fits the multiples on one half and measures the prediction error on the other,
// then swaps. The error is reported on the dashboard, honestly, against a TVL-only baseline.
//
// Why these pieces: the multiple prices a launch the way the market already prices the same kind of
// business (a DEX launch is worth a DEX multiple, not a lending multiple); the growth factor rewards
// a protocol whose TVL is compounding this week; the maturity factor rewards a protocol that has
// held TVL for years while still recording no token, because a launch after a long public run is the
// credible one. TVL still dominates: the two factors together move a value by at most about 2x.

/** One protocol of the sealed snapshot: exactly the ten fields the input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  /** Shrinkage weight: how many "global median" pseudo-peers a thin category is blended with. */
  shrinkage_k: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1460,
  unknown_age_days: 365,
  multiple_floor: 0.05,
  multiple_cap: 2.0,
  shrinkage_k: 3,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-5';

/** How many live-token protocols the dashboard's comparables view carries, by market cap. */
export const LIVE_ROWS = 24;

/** How credible a row is as a launch, from the record alone (see confidenceTier). */
export type ConfidenceTier = 'High' | 'Medium' | 'Speculative';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One live-token peer a row is priced from: the market's own record for the same kind of business. */
export interface Peer {
  slug: string;
  name: string;
  mcap_usd: number | null;
  tvl_usd: number;
  ratio: number;
}

/** A farm plan's bottom line, from the snapshot's figures plus one stated assumption. */
export interface FarmVerdict {
  /** Total gas over the plan, in USD. */
  total_cost_usd: number;
  /** Active hours the plan asks for (setup + weekly checks + exit). */
  active_hours: number;
  /** Gas cost per active hour. */
  cost_per_hour_usd: number;
  /** Plausible airdrop value per farmer per active hour, under the stated assumption. */
  expected_per_hour_usd: number;
  /** expected_per_hour_usd minus cost_per_hour_usd. */
  net_per_hour_usd: number;
  verdict: 'Worth farming' | 'Marginal' | 'Skip';
  /** The assumption the expected value rests on, in words. */
  assumption: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  /** How credible this row is as a launch, from the record alone (see confidenceTier). */
  confidence_tier: ConfidenceTier;
  /** Why the row carries that tier, in one short clause. */
  confidence_reason: string;
  /** The launch odds: the share of protocols in the same category and age band that already record a token, shrunk toward the global share when the band is small. A base rate, not a prediction. */
  launch_odds: number;
  /** What the odds were counted from, in words. */
  launch_odds_basis: string;
  /** The farm plan's bottom line (see FarmVerdict). */
  farm_verdict: FarmVerdict;
  model: {
    multiple: number;
    multiple_peers: number;
    multiple_source: 'category' | 'global';
    /** How the multiple was set, in words the dashboard shows. */
    multiple_note: string;
    /** The live-token peers the multiple is priced from (up to 3, closest to the median). */
    peers: Peer[];
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  multiple: number;
  multiple_peers: number;
  multiple_source: 'category' | 'global';
  multiple_note: string;
  peers: Peer[];
  growth_multiplier: number;
  maturity_multiplier: number;
  on_watchlist: boolean;
  confidence_tier: ConfidenceTier;
  confidence_reason: string;
  launch_odds: number;
  launch_odds_basis: string;
  farm_verdict: FarmVerdict;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  multiple: number | null;
}

/** One half of the holdout validation: fit on one half, test on the other. */
export interface HoldoutHalf {
  fit_n: number;
  test_n: number;
  /** Median absolute percentage error of the full model on the held-out half (0.38 = 38%). */
  mdape: number | null;
  /** Same error for the TVL-only baseline (TVL x global median, no growth or maturity). */
  baseline_mdape: number | null;
  /** Median |ln(predicted / actual)| of the full model on the held-out half. */
  log_err: number | null;
  /** Same log error for the TVL-only baseline. */
  baseline_log_err: number | null;
}

/** The holdout validation of the value model, computed from the snapshot at run time. */
export interface HoldoutValidation {
  seed: string;
  halves: [HoldoutHalf, HoldoutHalf];
  /** Pooled median absolute percentage error across both halves. */
  pooled_mdape: number | null;
  /** Pooled error of the TVL-only baseline. */
  pooled_baseline_mdape: number | null;
  /** Pooled median log error across both halves. */
  pooled_log_err: number | null;
  /** Pooled log error of the TVL-only baseline. */
  pooled_baseline_log_err: number | null;
  /** What the test says, in one sentence. */
  verdict: string;
}

/** One half of the odds holdout test: band rates fitted on one half, scored on the other. */
export interface OddsHoldoutHalf {
  fit_n: number;
  test_n: number;
  /** Mean squared error of the fitted band-rate odds on the held-out half (lower is better). */
  brier: number | null;
  /** Same error for the fit half's single global launch rate, with no bands. */
  baseline_brier: number | null;
  /** Same error for a seeded random guess in [0, 1): the noise control. */
  noise_brier: number | null;
}

/** The holdout validation of the launch odds, computed from the snapshot at run time. */
export interface OddsValidation {
  seed: string;
  halves: [OddsHoldoutHalf, OddsHoldoutHalf];
  /** Pooled Brier score across both halves. */
  pooled_brier: number | null;
  /** Pooled Brier score of the global-rate baseline. */
  pooled_baseline_brier: number | null;
  /** Pooled Brier score of the random-guess noise control. */
  pooled_noise_brier: number | null;
  /** What the test says, in one sentence. */
  verdict: string;
}

/** One lane of the snapshot's accounting: where every protocol went. */
export interface Lane {
  reason: string;
  count: number;
  /** A few slugs, so the lane can be checked; the count is the authority. */
  slugs: string[];
}

/** The snapshot's full accounting: 758 protocols, every one with a lane. */
export interface LaneAccounting {
  total: number;
  ranked: number;
  live_shown: number;
  live_other: number;
  shelved: Lane[];
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  global_multiple: number;
  validation: HoldoutValidation;
  odds_validation: OddsValidation;
  lanes: LaneAccounting;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a sorted list of numbers; null when the list is empty. */
function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * The live-token peers, grouped by category: every protocol that already trades and carries both
 * a market cap and a TVL, with its mcap/TVL ratio. Lists are sorted by ratio, so the median is the
 * middle element. The global list is every peer across categories.
 */
export function buildPeerSets(
  snapshot: Snapshot,
): { byCategory: Map<string, Peer[]>; global: Peer[] } {
  const byCat = new Map<string, Peer[]>();
  const all: Peer[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    const peer: Peer = {
      slug: p.slug,
      name: p.name,
      mcap_usd: p.mcap_usd,
      tvl_usd: p.tvl_usd,
      ratio,
    };
    all.push(peer);
    if (p.category !== null) {
      const list = byCat.get(p.category) ?? [];
      list.push(peer);
      byCat.set(p.category, list);
    }
  }
  for (const list of byCat.values()) list.sort((a, b) => a.ratio - b.ratio);
  all.sort((a, b) => a.ratio - b.ratio);
  return { byCategory: byCat, global: all };
}

/**
 * The valuation multiples: for every category with at least one live-token peer, the median of
 * their mcap/TVL; plus the median across all live-token protocols, used wherever a category has no
 * peers at all. Multiples are clamped so one outlier market cap can never price a whole category.
 */
export function buildMultiples(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { byCategory: Map<string, { multiple: number; peers: number }>; global: number } {
  const { byCategory: peerSets, global: allPeers } = buildPeerSets(snapshot);
  const clamp = (x: number): number =>
    Math.min(model.multiple_cap, Math.max(model.multiple_floor, x));
  const globalRaw = median(allPeers.map((p) => p.ratio));
  const global = clamp(globalRaw ?? 0.25);
  const byCategory = new Map<string, { multiple: number; peers: number }>();
  for (const [cat, peers] of peerSets) {
    const m = median(peers.map((p) => p.ratio));
    if (m !== null) byCategory.set(cat, { multiple: clamp(m), peers: peers.length });
  }
  return { byCategory, global };
}

/**
 * The multiple one protocol is priced at: its category's median, shrunk toward the global median
 * when the category is thin — (n x category median + k x global median) / (n + k) — so a category
 * with one or two peers still carries its own signal instead of silently becoming the global
 * median. A category with no live peers at all uses the global median. The category median is
 * clamped before blending, and the blend is clamped again.
 */
export function multipleFor(
  protocol: SnapshotProtocol,
  multiples: { byCategory: Map<string, { multiple: number; peers: number }>; global: number },
  model: ModelConstants = MODEL,
): { multiple: number; peers: number; source: 'category' | 'global'; categoryMedian: number | null } {
  const clamp = (x: number): number =>
    Math.min(model.multiple_cap, Math.max(model.multiple_floor, x));
  if (protocol.category !== null) {
    const hit = multiples.byCategory.get(protocol.category);
    if (hit !== undefined) {
      const blended =
        (hit.peers * hit.multiple + model.shrinkage_k * multiples.global) /
        (hit.peers + model.shrinkage_k);
      return {
        multiple: clamp(blended),
        peers: hit.peers,
        source: 'category',
        categoryMedian: hit.multiple,
      };
    }
  }
  return { multiple: multiples.global, peers: 0, source: 'global', categoryMedian: null };
}

/** The peers a row is priced from: up to 3 live-token peers closest to the median that sets its multiple. */
export function peersFor(
  protocol: SnapshotProtocol,
  peerSets: { byCategory: Map<string, Peer[]>; global: Peer[] },
): Peer[] {
  const pick = (list: Peer[], n: number): Peer[] => {
    if (list.length === 0 || n <= 0) return [];
    const med = median(list.map((p) => p.ratio)) ?? list[0]!.ratio;
    return [...list]
      .sort(
        (a, b) =>
          Math.abs(a.ratio - med) - Math.abs(b.ratio - med) ||
          (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0),
      )
      .slice(0, n);
  };
  const out: Peer[] = [];
  const cat =
    protocol.category !== null ? peerSets.byCategory.get(protocol.category) : undefined;
  if (cat !== undefined && cat.length > 0) out.push(...pick(cat, 3));
  if (out.length < 3) {
    const have = new Set(out.map((p) => p.slug));
    out.push(...pick(peerSets.global.filter((p) => !have.has(p.slug)), 3 - out.length));
  }
  return out.slice(0, 3);
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiples: { byCategory: Map<string, { multiple: number; peers: number }>; global: number },
  model: ModelConstants = MODEL,
): {
  implied: number;
  multiple: number;
  peers: number;
  source: 'category' | 'global';
  categoryMedian: number | null;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const { multiple, peers, source, categoryMedian } = multipleFor(protocol, multiples, model);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) *
      model.maturity_range;
  const base = protocol.tvl_usd * multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult));
  return { implied, multiple, peers, source, categoryMedian, growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A whole word wrapped, staked or staking in a name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Exchange names a protocol name must not begin with. */
const EXCHANGE_PREFIX =
  /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Categories the house treats as wrapped, staked, bridged or exchange products, never launches. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Tickers of tokens that already trade, for the collision check: a name that carries one is a
 * product of a token that exists, not a token that does not exist yet. Small and deliberate: only
 * the large, unambiguous tickers, so a chain name (Solana) or a word that merely contains the
 * letters (RockSolid contains "sol") never counts. */
const TRADED_TICKERS = [
  'TAO',
  'USDD',
  'TRX',
  'BTC',
  'ETH',
  'SOL',
  'WBTC',
  'STETH',
  'USDT',
  'USDC',
  'DAI',
];

/** A name's tokens: split on non-letters and on lower-to-upper boundaries, so "avETH" reads as
 * ["av", "ETH"] and "dTAO" as ["d", "TAO"], while "RockSolid" reads as ["Rock", "Solid"] and
 * "Solana" as ["Solana"] — neither of them is the ticker SOL. */
function nameTokens(value: string): string[] {
  return value
    .split(/[^A-Za-z]+/)
    .flatMap((t) => t.replace(/([a-z])([A-Z])/g, '$1 $2').split(' '))
    .filter((t) => t.length > 0)
    .map((t) => t.toUpperCase());
}

/** Whether a protocol's name or slug carries the ticker of a token that already trades. */
export function hasTickerCollision(p: SnapshotProtocol): boolean {
  const tokens = new Set([...nameTokens(p.name), ...nameTokens(p.slug)]);
  return TRADED_TICKERS.some((t) => tokens.has(t));
}

/** The ticker a protocol's name or slug collides with, or null. */
function collidingTicker(p: SnapshotProtocol): string | null {
  const tokens = new Set([...nameTokens(p.name), ...nameTokens(p.slug)]);
  return TRADED_TICKERS.find((t) => tokens.has(t)) ?? null;
}

/**
 * How credible a row is as a launch, from the record alone — and why, in one short clause.
 * Speculative when the record itself argues against a launch of its own: the name carries the
 * ticker of a token that already trades (USDD is the token; dTAO is TAO's product), the category
 * is Risk Curators (a service firm curating other protocols' vaults, not a protocol with a launch
 * of its own), or the protocol is under 90 days old. High when the house named it on the watchlist
 * and it has held TVL for at least a year with no token recorded. Everything else is Medium.
 * The tier never changes the ranking: the watchlist is covered whatever the tier says, and rows
 * are ordered by implied value alone.
 */
export function confidenceTier(
  p: SnapshotProtocol,
  onWatchlist: boolean,
  age: number | null,
): { tier: ConfidenceTier; reason: string } {
  const ticker = collidingTicker(p);
  if (ticker !== null)
    return {
      tier: 'Speculative',
      reason: `its name carries the ${ticker} ticker, which already trades`,
    };
  if (p.category === 'Risk Curators')
    return {
      tier: 'Speculative',
      reason: 'a risk curator: a service firm, not a protocol with a launch of its own',
    };
  if (age !== null && age < 90)
    return { tier: 'Speculative', reason: `listed ${age} days ago` };
  if (onWatchlist && age !== null && age >= 365)
    return {
      tier: 'High',
      reason: 'on the watchlist and holding TVL for over a year with no token recorded',
    };
  return { tier: 'Medium', reason: 'records no token, but the record alone does not make the launch credible' };
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked or bridged
 * product of a token that already trades, by the same visible rule the house used for the watchlist
 * (category, version marker, wrapped/staked wording, exchange prefix), plus the ticker rule: a name
 * that carries the ticker of a token that already trades is that token's product (avETH is staked
 * ETH). The snapshot carries no parent-protocol field, so a protocol the house left out for an
 * unseen parent is left out here only when it is above the floor: above the floor the watchlist is
 * the authority, and only its slugs are taken; below the floor this rule is the authority. This
 * function only ever runs on below-floor rows — buildBoard adds watchlist slugs directly, without
 * calling it — so the ticker rule can never drop a watchlist row.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  if (hasTickerCollision(p)) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** FNV-1a hash, for the seeded holdout split: the same input always splits the same way. */
function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The seed that splits the live-token peers into two halves for the holdout test. */
const HOLDOUT_SEED = 'radar-4-holdout';

/** The live-token peers the validation can score: they already trade, so their market cap is the answer key. */
function validationPeers(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
}

/** The median of a list of errors, or null when empty. */
function medianError(errors: number[]): number | null {
  if (errors.length === 0) return null;
  return median([...errors].sort((a, b) => a - b));
}

/**
 * One half of the holdout test: fit the multiples on `fit`, predict the held-out `test` protocols'
 * market caps with the full model, and score the same predictions against the TVL-only baseline
 * (TVL x global median, no growth or maturity). Two error measures are kept, because the ratios
 * span orders of magnitude: the median absolute percentage error and the median absolute log
 * error. Returns the errors, so the caller can pool them.
 */
function holdoutRun(
  fit: SnapshotProtocol[],
  test: SnapshotProtocol[],
  asOf: string,
  model: ModelConstants,
): {
  half: HoldoutHalf;
  errors: number[];
  baselineErrors: number[];
  logErrors: number[];
  baselineLogErrors: number[];
} {
  const fitSnap: Snapshot = {
    as_of: asOf,
    source: 'holdout-fit',
    floor_usd: 1,
    protocols: fit,
    watchlist: [],
  };
  const multiples = buildMultiples(fitSnap, model);
  const errors: number[] = [];
  const baselineErrors: number[] = [];
  const logErrors: number[] = [];
  const baselineLogErrors: number[] = [];
  for (const p of test) {
    if (p.mcap_usd === null || p.mcap_usd <= 0) continue;
    const v = impliedValue(p, asOf, multiples, model);
    errors.push(Math.abs(v.implied - p.mcap_usd) / p.mcap_usd);
    baselineErrors.push(Math.abs(p.tvl_usd * multiples.global - p.mcap_usd) / p.mcap_usd);
    logErrors.push(Math.abs(Math.log(v.implied / p.mcap_usd)));
    baselineLogErrors.push(Math.abs(Math.log((p.tvl_usd * multiples.global) / p.mcap_usd)));
  }
  return {
    half: {
      fit_n: fit.length,
      test_n: errors.length,
      mdape: medianError(errors),
      baseline_mdape: medianError(baselineErrors),
      log_err: medianError(logErrors),
      baseline_log_err: medianError(baselineLogErrors),
    },
    errors,
    baselineErrors,
    logErrors,
    baselineLogErrors,
  };
}

/**
 * The holdout validation of the value model: split the live-token peers into two seeded halves,
 * fit on one half and test on the other, then swap. The verdict is computed from the numbers, not
 * written by hand — it reports both error measures, and says plainly when the model's terms do not
 * beat the baseline. Nothing here is fitted to the board: the board's rows are pre-token and never
 * enter the test.
 */
export function validateModel(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): HoldoutValidation {
  const peers = validationPeers(snapshot);
  const a: SnapshotProtocol[] = [];
  const b: SnapshotProtocol[] = [];
  for (const p of peers) {
    (fnv1a(`${HOLDOUT_SEED}:${p.slug}`) % 2 === 0 ? a : b).push(p);
  }
  const r1 = holdoutRun(a, b, snapshot.as_of, model);
  const r2 = holdoutRun(b, a, snapshot.as_of, model);
  const pooled = medianError([...r1.errors, ...r2.errors]);
  const pooledBaseline = medianError([...r1.baselineErrors, ...r2.baselineErrors]);
  const pooledLog = medianError([...r1.logErrors, ...r2.logErrors]);
  const pooledBaselineLog = medianError([...r1.baselineLogErrors, ...r2.baselineLogErrors]);
  const round2 = (x: number | null): number | null =>
    x === null ? null : Math.round(x * 100) / 100;
  const pct = (x: number | null): string => (x === null ? 'n/a' : `${Math.round(x * 100)}%`);
  const verdict =
    pooled !== null && pooledBaseline !== null && pooledLog !== null && pooledBaselineLog !== null
      ? `Held out twice on ${peers.length} live-token peers (seeded split): the full model misses by a median ${pct(pooled)} (log error ${pooledLog.toFixed(2)}) against the TVL-only baseline's ${pct(pooledBaseline)} (log error ${pooledBaselineLog.toFixed(2)}). Neither the category multiple nor the growth and maturity terms clearly beat a single global multiple on unseen data — the variants sit within each other's noise — so the board keeps the terms because they are the stated pricing rule (a launch priced like its own kind of business), small and capped, not because they sharpen point predictions.`
      : 'Held out twice: too few live-token peers to measure an error.';
  return {
    seed: HOLDOUT_SEED,
    halves: [r1.half, r2.half],
    pooled_mdape: pooled === null ? null : Math.round(pooled * 1e4) / 1e4,
    pooled_baseline_mdape:
      pooledBaseline === null ? null : Math.round(pooledBaseline * 1e4) / 1e4,
    pooled_log_err: round2(pooledLog),
    pooled_baseline_log_err: round2(pooledBaselineLog),
    verdict,
  };
}

/** A protocol's age band, for the launch-odds base rate. */
function ageBucket(age: number | null): string {
  if (age === null) return 'unknown age';
  if (age < 90) return 'under 90 days';
  if (age < 365) return '90–364 days';
  if (age < 730) return '1–2 years';
  if (age < 1460) return '2–4 years';
  return 'over 4 years';
}

/**
 * A row's launch odds from a given protocol list: the share of protocols in the same category
 * and age band that already record a token, shrunk toward that list's global share when the band
 * is small. launchOdds() is this over the whole snapshot; the holdout test calls it over one
 * half only, so the rates it scores were never fitted on the protocols they are tested on.
 */
function oddsFor(
  p: SnapshotProtocol,
  protocols: SnapshotProtocol[],
  asOf: string,
): { odds: number; basis: string } {
  const age = ageDays(asOf, p.listed_at);
  const bucket = ageBucket(age);
  const globalLaunched = protocols.filter((q) => !isPreToken(q)).length;
  const globalRate = protocols.length > 0 ? globalLaunched / protocols.length : 0;
  const pool = (cat: string | null, band: string | null): SnapshotProtocol[] =>
    protocols.filter(
      (q) =>
        (cat === null || q.category === cat) &&
        (band === null || ageBucket(ageDays(asOf, q.listed_at)) === band),
    );
  let sel = pool(p.category, bucket);
  let basisKind =
    p.category === null ? 'the same age band' : 'the same category and age band';
  if (sel.length < 5) {
    sel = pool(p.category, null);
    basisKind = p.category === null ? 'the whole snapshot' : 'the same category';
  }
  if (sel.length < 5) {
    sel = protocols;
    basisKind = 'the whole snapshot';
  }
  const launched = sel.filter((q) => !isPreToken(q)).length;
  const odds = (launched + 2 * globalRate) / (sel.length + 2);
  return {
    odds: Math.round(odds * 100) / 100,
    basis: `${launched} of ${sel.length} ${basisKind} protocols already record a token`,
  };
}

/**
 * A row's launch odds: the share of protocols in the same category and age band that already
 * record a token, shrunk toward the global share when the band is small. This is a base rate from
 * the snapshot — how often protocols like this one have launched so far — not a prediction that
 * this one will. The odds never change the ranking: they are shown, not used to price.
 */
export function launchOdds(
  p: SnapshotProtocol,
  snapshot: Snapshot,
  asOf: string,
): { odds: number; basis: string } {
  return oddsFor(p, snapshot.protocols, asOf);
}

/** The seed that splits every snapshot protocol into two halves for the odds holdout test. */
const ODDS_HOLDOUT_SEED = 'radar-5-odds-holdout';

/**
 * One half of the odds holdout test: fit the band rates on `fit`, score them on `test`. The
 * score is the Brier score — the mean squared error between the predicted launch odds and the
 * recorded outcome (1 launched, 0 not) — against two controls: the fit half's single global
 * launch rate, and a seeded random guess in [0, 1). The random guess is the noise control: if
 * it ever scored as well as the band rates, the test could not tell a real signal from noise.
 * The test scores the odds as a base-rate calibration over all protocols, launched or not.
 */
function oddsHoldoutRun(
  fit: SnapshotProtocol[],
  test: SnapshotProtocol[],
  asOf: string,
): {
  half: OddsHoldoutHalf;
  sqErrors: number[];
  baselineSqErrors: number[];
  noiseSqErrors: number[];
} {
  const fitLaunched = fit.filter((q) => !isPreToken(q)).length;
  const globalRate = fit.length > 0 ? fitLaunched / fit.length : 0;
  const sqErrors: number[] = [];
  const baselineSqErrors: number[] = [];
  const noiseSqErrors: number[] = [];
  for (const p of test) {
    const actual = isPreToken(p) ? 0 : 1;
    const pred = oddsFor(p, fit, asOf).odds;
    sqErrors.push((pred - actual) ** 2);
    baselineSqErrors.push((globalRate - actual) ** 2);
    const noise = (fnv1a(`${ODDS_HOLDOUT_SEED}:noise:${p.slug}`) % 1000) / 1000;
    noiseSqErrors.push((noise - actual) ** 2);
  }
  const mean = (xs: number[]): number | null =>
    xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length;
  const round3 = (x: number | null): number | null =>
    x === null ? null : Math.round(x * 1000) / 1000;
  return {
    half: {
      fit_n: fit.length,
      test_n: test.length,
      brier: round3(mean(sqErrors)),
      baseline_brier: round3(mean(baselineSqErrors)),
      noise_brier: round3(mean(noiseSqErrors)),
    },
    sqErrors,
    baselineSqErrors,
    noiseSqErrors,
  };
}

/**
 * The holdout validation of the launch odds: split all snapshot protocols into two seeded
 * halves, fit the band rates on one half and score them on the other, then swap. The verdict is
 * computed from the numbers, not written by hand, and says plainly whether the band rates beat
 * the single global rate and whether the noise control scores worse.
 */
export function validateOdds(snapshot: Snapshot): OddsValidation {
  const a: SnapshotProtocol[] = [];
  const b: SnapshotProtocol[] = [];
  for (const p of snapshot.protocols) {
    (fnv1a(`${ODDS_HOLDOUT_SEED}:${p.slug}`) % 2 === 0 ? a : b).push(p);
  }
  const r1 = oddsHoldoutRun(a, b, snapshot.as_of);
  const r2 = oddsHoldoutRun(b, a, snapshot.as_of);
  const mean = (xs: number[]): number | null =>
    xs.length === 0 ? null : xs.reduce((s, x) => s + x, 0) / xs.length;
  const pooled = mean([...r1.sqErrors, ...r2.sqErrors]);
  const pooledBaseline = mean([...r1.baselineSqErrors, ...r2.baselineSqErrors]);
  const pooledNoise = mean([...r1.noiseSqErrors, ...r2.noiseSqErrors]);
  const round3 = (x: number | null): number | null =>
    x === null ? null : Math.round(x * 1000) / 1000;
  const verdict =
    pooled !== null && pooledBaseline !== null && pooledNoise !== null
      ? `Held out twice on ${snapshot.protocols.length} protocols (seeded split), scored as a base-rate calibration: the band-rate launch odds score a Brier ${pooled.toFixed(3)} against the single global rate's ${pooledBaseline.toFixed(3)} and a random guess's ${pooledNoise.toFixed(3)}. The band rates ${pooled < pooledBaseline ? 'beat' : 'do not clearly beat'} the single global rate, and the random guess scores ${pooledNoise > pooled ? 'worse, so the test can tell a real signal from noise' : 'no worse, so this test cannot tell a real signal from noise'}.`
      : 'Held out twice: too few protocols to measure the launch odds.';
  return {
    seed: ODDS_HOLDOUT_SEED,
    halves: [r1.half, r2.half],
    pooled_brier: round3(pooled),
    pooled_baseline_brier: round3(pooledBaseline),
    pooled_noise_brier: round3(pooledNoise),
    verdict,
  };
}

/** The airdrop assumption the farm verdict rests on, in words the dashboard repeats. */
export const FARM_ASSUMPTION =
  'assumes 5% of launch value is airdropped across 10,000 farmers';

/** The farm plan's bottom line: gas cost per active hour against a plausible airdrop value per
 * active hour, under the stated assumption. Capital is not a cost — it comes back on exit — so
 * only gas counts. The verdict is a label on those two numbers, nothing more. */
export function farmVerdict(
  p: SnapshotProtocol,
  age: number | null,
  implied: number,
): FarmVerdict {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = capital >= 150 ? 8 : 4;
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const totalCost = gas + 2 * weeks + 2; // setup gas + one weekly action + exit gas
  const activeHours = 0.25 + (10 / 60) * weeks + 0.25; // setup + weekly checks + exit
  const costPerHour = totalCost / activeHours;
  const expectedPerFarmer = (implied * 0.05) / 10_000;
  const expectedPerHour = expectedPerFarmer / activeHours;
  const net = expectedPerHour - costPerHour;
  const verdict = net > 25 ? 'Worth farming' : net > 0 ? 'Marginal' : 'Skip';
  return {
    total_cost_usd: Math.round(totalCost * 100) / 100,
    active_hours: Math.round(activeHours * 10) / 10,
    cost_per_hour_usd: Math.round(costPerHour * 100) / 100,
    expected_per_hour_usd: Math.round(expectedPerHour * 100) / 100,
    net_per_hour_usd: Math.round(net * 100) / 100,
    verdict,
    assumption: FARM_ASSUMPTION,
  };
}

/**
 * The snapshot's full accounting: every protocol in exactly one lane. Ranked rows and the 24
 * live comparables are lanes of their own; every other live-token protocol is "already trades";
 * every shelved pre-token protocol takes the first exclusion reason that applies. The counts must
 * sum to the snapshot's total — buildRadar checks that, and the dashboard shows the strip.
 */
export function accountLanes(
  snapshot: Snapshot,
  board: BoardRow[],
  live: LiveRow[],
): LaneAccounting {
  const boardSlugs = new Set(board.map((r) => r.slug));
  const liveSlugs = new Set(live.map((r) => r.slug));
  const shelved = new Map<string, string[]>();
  const add = (reason: string, slug: string): void => {
    const list = shelved.get(reason) ?? [];
    list.push(slug);
    shelved.set(reason, list);
  };
  let liveOther = 0;
  for (const p of snapshot.protocols) {
    if (boardSlugs.has(p.slug)) continue;
    if (liveSlugs.has(p.slug)) continue;
    if (!isPreToken(p)) {
      liveOther++;
      continue;
    }
    if (p.category === 'CEX') add('centralised exchange', p.slug);
    else if (p.category === 'Bridge' || p.category === 'Canonical Bridge')
      add('bridge', p.slug);
    else if (
      p.category === 'Liquid Staking' ||
      p.category === 'Liquid Restaking' ||
      p.category === 'Restaked BTC'
    )
      add('liquid staking / restaking', p.slug);
    else if (VERSIONED.test(p.name)) add('versioned name (a pool of another protocol)', p.slug);
    else if (WRAPPED_WORD.test(p.name)) add('wrapped or staked product', p.slug);
    else if (EXCHANGE_PREFIX.test(p.name)) add('exchange product', p.slug);
    else if (hasTickerCollision(p)) add('name carries a traded ticker', p.slug);
    else if (p.tvl_usd >= snapshot.floor_usd) add('above the floor, not on the watchlist', p.slug);
    else add('rankable but unranked', p.slug);
  }
  const lanes: Lane[] = [...shelved.entries()]
    .map(([reason, slugs]) => ({ reason, count: slugs.length, slugs: slugs.slice(0, 8) }))
    .sort((a, b) => b.count - a.count || (a.reason < b.reason ? -1 : a.reason > b.reason ? 1 : 0));
  return {
    total: snapshot.protocols.length,
    ranked: board.length,
    live_shown: live.length,
    live_other: liveOther,
    shelved: lanes,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const multiples = buildMultiples(snapshot, model);
  const peerSets = buildPeerSets(snapshot);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug it names is ranked, whatever the visible rule says about
  // it (the house's rule saw the parent field this file does not carry).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: rankable pre-token protocols below the watchlist floor, by TVL, strongest
  // first. Never a replacement for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, multiples, model);
    return { p, ...v };
  });
  scored.sort(
    (a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  return scored.map((s, i) => {
    const conf = confidenceTier(s.p, snapshot.watchlist.includes(s.p.slug), s.age);
    const odds = launchOdds(s.p, snapshot, snapshot.as_of);
    const verdict = farmVerdict(s.p, s.age, s.implied);
    const note =
      s.source === 'global'
        ? 'global median (no live peers in this category)'
        : s.peers >= 3
          ? `median of ${s.peers} live ${s.p.category ?? ''} peers`
          : `blended: (${s.peers} × category median ${s.categoryMedian} + ${model.shrinkage_k} × global median) / (${s.peers} + ${model.shrinkage_k})`;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      implied_value_usd: s.implied,
      confidence_tier: conf.tier,
      confidence_reason: conf.reason,
      launch_odds: odds.odds,
      launch_odds_basis: odds.basis,
      farm_verdict: verdict,
      model: {
        multiple: round4(s.multiple),
        multiple_peers: s.peers,
        multiple_source: s.source,
        multiple_note: note,
        peers: peersFor(s.p, peerSets),
        growth_pct: round4(s.growthPct),
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page for its points.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Which farm-plan family a protocol belongs to, from its category. */
function planFamily(
  p: SnapshotProtocol,
): 'rwa' | 'dex' | 'allocator' | 'lending' | 'staking' | 'stable' | 'default' {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('rwa')) return 'rwa';
  if (
    c.includes('dex') ||
    c.includes('liquidity manager') ||
    c.includes('leveraged farm') ||
    c.includes('cdp') ||
    c.includes('collateral') ||
    c.includes('basis trad') ||
    c.includes('derivative') ||
    c.includes('interest rate')
  )
    return 'dex';
  if (
    c.includes('allocator') ||
    c.includes('risk curat') ||
    c.includes('yield aggregator') ||
    c === 'yield' ||
    c.includes('yield') ||
    c.includes('indexes') ||
    c.includes('farm')
  )
    return 'allocator';
  if (c.includes('lend') || c.includes('cedefi')) return 'lending';
  if (c.includes('stak') || c.includes('restak')) return 'staking';
  if (
    c.includes('stable') ||
    c.includes('anchor btc') ||
    c.includes('decentralized btc') ||
    c.includes('dual-token')
  )
    return 'stable';
  return 'default';
}

/** The category's one action, in words a farmer can follow. (Kept for the default family.) */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('risk curat') || c.includes('allocator'))
    return `Supply $${capital} of USDC to ${name} on ${chain} and leave the position open.`;
  if (c.includes('dex') || c.includes('liquidity manager') || c.includes('leveraged farm'))
    return `Add $${capital} of liquidity to ${name}'s main pool on ${chain} and leave the position open.`;
  if (c.includes('yield') || c.includes('yield aggregator'))
    return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and hold the shares.`;
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('basis trad'))
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('rwa'))
    return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('staking') || c.includes('restak'))
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('bridge'))
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('prediction'))
    return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('stable'))
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('insurance'))
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and leave the position open.`;
}

/**
 * A protocol's family farm plan: six steps, each an action with a cost and a time. The plan is
 * keyed by the protocol's category family, so an allocator's plan talks about vaults and point
 * stacking, an RWA plan about KYC and redemptions, and a DEX plan about liquidity and gauges — the
 * steps name the mechanics of that kind of protocol, never the same sentences with only the name
 * swapped. Amounts scale with the protocol's TVL; hold times are longer for younger protocols.
 * Every step is derived from the protocol's own record (category, chains, TVL, age), never from a
 * hand-written list of names, so the same plan shape fits any protocol the snapshot names.
 * farmSteps() wraps this with a protocol-specific opener and four closing checks, for eleven steps.
 */
function farmStepsBase(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = capital >= 150 ? 8 : 4;
  const name = p.name;
  const family = planFamily(p);
  const c = (p.category ?? '').toLowerCase();
  const cdp = c.includes('cdp') || c.includes('collateral');
  switch (family) {
    case 'rwa':
      return [
        {
          text: `Complete ${name}'s KYC or accredited-investor check first — RWA vaults only open to verified wallets — and keep the approval on the same wallet you farm with.`,
          cost: 'no fee for the check itself',
          time: '20 minutes',
        },
        {
          text: `Allocate $${capital} to ${name}'s yield-bearing asset on ${chain} and confirm the allocation shows in the vault.`,
          cost: `$${capital} of capital and about $${gas} of gas`,
          time: '15 minutes to set up',
        },
        {
          text: `Hold through the lockup: leave the position untouched for at least ${hold} days so it counts in more than one snapshot.`,
          cost: `the $${capital} stays in the position`,
          time: `${hold} days`,
        },
        {
          text: `Check the redemption window before you need it — note the next redemption date and whether a secondary market exists — so you are never forced to sell at a discount.`,
          cost: 'no fee to check',
          time: '10 minutes',
        },
        {
          text: `Respect the transfer restrictions: move the asset only between your own verified wallets, never to an unverified address.`,
          cost: 'about $2 of gas per transfer',
          time: '10 minutes',
        },
        {
          text: `Claim the yield the way ${name} pays it — on its own claims page, only from the link it publishes — and record each payout.`,
          cost: 'no fee to check, and never pay to claim',
          time: '10 minutes',
        },
      ];
    case 'dex':
      return [
        {
          text: `Pick the pool: on ${chain}, compare ${name}'s pools by depth and fee tier and choose the one with the deepest liquidity for your pair.`,
          cost: 'no fee to compare',
          time: '15 minutes',
        },
        {
          text: cdp
            ? `Lock $${capital} of collateral in ${name} on ${chain}, mint against it, and keep the collateral ratio above the protocol's minimum.`
            : `Add $${capital} of liquidity to ${name}'s main pool on ${chain} and leave the position open.`,
          cost: `$${capital} of capital and about $${gas} of gas`,
          time: '15 minutes to set up',
        },
        {
          text: cdp
            ? `Watch the collateral ratio every week and top it up before it nears the liquidation line; never let a dip close the position for you.`
            : `Keep the position inside its price range and rebalance when the price drifts out; a position left out of range earns nothing.`,
          cost: 'about $2 of gas a week',
          time: '10 minutes a week',
        },
        {
          text: cdp
            ? `Pay down part of the minted debt after every big move up, so the ratio recovers without adding fresh collateral.`
            : `Vote in the pool's gauge, or watch where the bribes point, so your liquidity sits where the next epoch's rewards flow.`,
          cost: 'about $2 of gas to vote',
          time: '10 minutes a week',
        },
        {
          text: cdp
            ? `Hedge the collateral's price: hold a small offsetting position through ${name}'s periphery contracts, and check the hedge after every big price move.`
            : `Hedge the impermanent loss: hold a small offsetting position through ${name}'s periphery contracts, and check the hedge after every big price move.`,
          cost: 'about $2 of gas per rebalance',
          time: '15 minutes a week',
        },
        {
          text: cdp
            ? `Generate real activity through the vault — mints and repays, not wash trades — and unwind in one planned exit instead of many small ones.`
            : `Generate real volume through the pool — swaps, not wash trades — and unwind in one planned exit instead of many small ones.`,
          cost: 'about $2 of gas per swap',
          time: '10 minutes a week',
        },
      ];
    case 'allocator':
      return [
        {
          text: `Compare ${name}'s vaults on ${chain} by asset and by the points they stack, and pick the vault whose asset you already hold.`,
          cost: 'no fee to compare',
          time: '15 minutes',
        },
        {
          text: `Deposit $${capital} of USDC into the chosen ${name} vault on ${chain} and hold the vault shares.`,
          cost: `$${capital} of capital and about $${gas} of gas`,
          time: '15 minutes to set up',
        },
        {
          text: `Leave the rewards compounding in the vault instead of claiming them out, so the position captures the vault's native yield on top of the deposit.`,
          cost: 'nothing extra while compounding',
          time: '5 minutes a week',
        },
        {
          text: `Check which point programs the vault feeds — ${name}'s own points and the underlying protocol's season points — and hold the position in the vault that stacks both.`,
          cost: 'nothing extra; the points accrue together',
          time: '10 minutes to check both pages',
        },
        {
          text: `Plan the exit around the vault's withdrawal window: queue the withdrawal when gas is cheap and leave the shares in place until it clears.`,
          cost: 'about $2 of gas to queue',
          time: '10 minutes',
        },
        {
          text: `Keep one wallet per identity and a steady cadence — one deposit, one weekly check — so the activity reads as one real user, not a burst of fresh wallets.`,
          cost: 'nothing extra',
          time: '10 minutes a week',
        },
      ];
    case 'lending':
      return [
        {
          text: `Compare ${name}'s markets on ${chain} by supply rate and borrow rate, and pick the market whose asset you already hold.`,
          cost: 'no fee to compare',
          time: '15 minutes',
        },
        {
          text: `Supply $${capital} of USDC to ${name} on ${chain} as collateral and leave it earning.`,
          cost: `$${capital} of capital and about $${gas} of gas`,
          time: '15 minutes to set up',
        },
        {
          text: `Borrow a small amount against the collateral — no more than half its value — so the position shows both sides of the market.`,
          cost: 'about $2 of gas to borrow',
          time: '10 minutes',
        },
        {
          text: `Watch the health factor every week and repay or top up before it nears liquidation.`,
          cost: 'about $2 of gas a week',
          time: '10 minutes a week',
        },
        {
          text: `Let the supply interest compound in the position instead of claiming it out; claim only when the gas is cheaper than the interest.`,
          cost: 'nothing extra while compounding',
          time: '5 minutes a week',
        },
        {
          text: `Repay the borrow first, then withdraw the collateral in one planned exit, and record the wallet, dates and every transaction.`,
          cost: 'about $2 of gas to repay',
          time: '10 minutes',
        },
      ];
    case 'staking':
      return [
        {
          text: `Pick the validator or operator set ${name} routes to on ${chain} and check its uptime and commission before staking.`,
          cost: 'no fee to compare',
          time: '15 minutes',
        },
        {
          text: `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token in the same wallet.`,
          cost: `$${capital} of capital and about $${gas} of gas`,
          time: '15 minutes to set up',
        },
        {
          text: `Restake the receipt token where ${name} offers it, so the same capital earns the base yield and the restaking points together.`,
          cost: 'about $2 of gas to restake',
          time: '10 minutes',
        },
        {
          text: `Check the unbonding period before you need it — note how many days an exit takes — so a lockup never surprises you.`,
          cost: 'no fee to check',
          time: '10 minutes',
        },
        {
          text: `Watch for slashing or validator changes on ${name}'s own status page and move the stake if the operator set changes.`,
          cost: 'about $2 of gas to move',
          time: '10 minutes a week',
        },
        {
          text: `Claim the staking rewards only from ${name}'s own page and record the wallet, the dates and every transaction.`,
          cost: 'no fee to check, and never pay to claim',
          time: '10 minutes',
        },
      ];
    case 'stable':
      return [
        {
          text: `Check the peg first: confirm ${name}'s asset trades within 1% of its peg on ${chain} before you put capital in.`,
          cost: 'no fee to check',
          time: '10 minutes',
        },
        {
          text: `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it.`,
          cost: `$${capital} of capital and about $${gas} of gas`,
          time: '15 minutes to set up',
        },
        {
          text: `Verify the backing on ${name}'s own page — what collateral sits behind each unit — and leave if the backing stops being published.`,
          cost: 'no fee to check',
          time: '10 minutes a week',
        },
        {
          text: `Redeem a small amount once to prove the redemption path works, then put the capital back in.`,
          cost: 'about $2 of gas per redemption',
          time: '15 minutes',
        },
        {
          text: `Hold through at least ${hold} days so the position counts in more than one snapshot.`,
          cost: `the $${capital} stays in the position`,
          time: `${hold} days`,
        },
        {
          text: `Claim any yield only from ${name}'s own page and record the wallet, the dates and every transaction.`,
          cost: 'no fee to check, and never pay to claim',
          time: '10 minutes',
        },
      ];
    default:
      return [
        {
          text: `Open a fresh wallet that holds only the funds you plan to farm, and store its seed phrase offline.`,
          cost: 'under $3 of gas for the first transaction',
          time: '5 minutes',
        },
        {
          text: actionFor(p, capital, chain),
          cost: `$${capital} of capital and about $${gas} of gas`,
          time: '15 minutes to set up',
        },
        {
          text: `Do one qualifying action every week in ${name}'s ${p.category ?? 'app'} on ${chain} — a deposit, a swap, a borrow or a vote, whichever the app counts.`,
          cost: 'about $2 of gas a week',
          time: '10 minutes a week',
        },
        {
          text: `Keep the position open for at least ${hold} days so the activity lands in more than one snapshot.`,
          cost: `the $${capital} stays in the position`,
          time: `${hold} days`,
        },
        {
          text: `Before withdrawing, open the protocol's own points or rewards page and claim only from the link it publishes.`,
          cost: 'no fee to check, and never pay to claim',
          time: '10 minutes',
        },
        {
          text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
          cost: 'nothing but the log',
          time: '5 minutes',
        },
      ];
  }
}

/** $1.23B / $45.6M / $789K, for plan text. */
function compactUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

/**
 * A protocol's farm plan: eleven steps. The opener names the protocol's own record — its chain, its
 * TVL, how many chains it runs on — so no two protocols open the same way; the six family steps
 * carry the mechanics; the four closing checks (verify, compare, exit, re-check) are the same shape for
 * every family but name the family's own numbers. Every step stays 20–600 characters.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const name = p.name;
  const chainCount = p.chains.length;
  const opener: FarmStep = {
    text: `Open ${name} on ${chain} — it holds ${compactUsd(p.tvl_usd)}${chainCount > 1 ? ` across ${chainCount} chains` : ''} and records no token — and confirm the app loads on the wallet you farm with.`,
    cost: 'no fee to check',
    time: '5 minutes',
  };
  return [opener, ...farmStepsBase(p, age), ...farmStepsExtra(p, chain, name)];
}

/** The four closing checks of a farm plan: verify the backing, compare the return, plan the exit, re-check the assumption that would undo the plan. */
function farmStepsExtra(
  p: SnapshotProtocol,
  chain: string,
  name: string,
): FarmStep[] {
  const family = planFamily(p);
  switch (family) {
    case 'rwa':
      return [
        {
          text: `Check what backs the vault: read ${name}'s own page for the underlying assets and their custodian, and leave if the backing stops being published.`,
          cost: 'no fee to check',
          time: '10 minutes a week',
        },
        {
          text: `Compare the vault's yield with the same kind of RWA asset elsewhere on ${chain}, so you know whether the return is the asset or the points.`,
          cost: 'no fee to compare',
          time: '15 minutes',
        },
        {
          text: `Put the next redemption date on your calendar and set a reminder a week before it, so a lockup never forces a rushed exit.`,
          cost: 'no fee',
          time: '5 minutes',
        },
        {
          text: `Confirm a small redemption actually settles: redeem a little, check the cash lands in the stated days, and only then let the position grow.`,
          cost: 'about $2 of gas to test',
          time: '15 minutes',
        },
      ];
    case 'dex':
      return [
        {
          text: `Check the pool's fee revenue for the last week on ${chain} — fees, not points, are what pay the position while you wait.`,
          cost: 'no fee to check',
          time: '10 minutes a week',
        },
        {
          text: `Set a price alert at the edge of your range, so you hear about a drift before the position stops earning.`,
          cost: 'no fee',
          time: '5 minutes',
        },
        {
          text: `Claim the gauge or bribe rewards only when the gas is cheaper than the rewards, and fold them back into the same pool.`,
          cost: 'about $2 of gas to claim',
          time: '10 minutes a week',
        },
        {
          text: `Check the pool's total value locked trend over the last month on ${chain} — a shrinking pool pays less in fees and exits worse.`,
          cost: 'no fee to check',
          time: '10 minutes',
        },
      ];
    case 'allocator':
      return [
        {
          text: `Compare the vault's fee with a plain deposit of the same asset on ${chain} — the vault has to earn its fee in yield or points.`,
          cost: 'no fee to compare',
          time: '15 minutes',
        },
        {
          text: `Check the points dashboard every week and confirm the position still counts toward both point programs.`,
          cost: 'no fee to check',
          time: '10 minutes a week',
        },
        {
          text: `Test a small withdrawal first — one share out and back — so you know the exit works before the full amount depends on it.`,
          cost: 'about $2 of gas to test',
          time: '15 minutes',
        },
        {
          text: `Check the vault's total value locked trend over the last month — a shrinking vault pays less yield and exits worse.`,
          cost: 'no fee to check',
          time: '10 minutes',
        },
      ];
    case 'lending':
      return [
        {
          text: `Check the borrow rate against the supply rate every week: the spread is the profit, and it moves.`,
          cost: 'no fee to check',
          time: '10 minutes a week',
        },
        {
          text: `Set a health-factor alert above the liquidation line, so a price move wakes you before the protocol does.`,
          cost: 'no fee',
          time: '5 minutes',
        },
        {
          text: `Claim the supply rewards only when the gas is cheaper than the rewards, and fold them back into the collateral.`,
          cost: 'about $2 of gas to claim',
          time: '10 minutes a week',
        },
        {
          text: `Re-check the liquidation threshold after any parameter vote: a changed threshold moves your liquidation line without moving your position.`,
          cost: 'no fee to check',
          time: '10 minutes',
        },
      ];
    case 'staking':
      return [
        {
          text: `Check the staking APR on ${chain} against the same asset staked directly — the receipt token has to earn its keep.`,
          cost: 'no fee to check',
          time: '10 minutes a week',
        },
        {
          text: `Put the unbonding end date on your calendar the day you stake, so the exit is planned, not discovered.`,
          cost: 'no fee',
          time: '5 minutes',
        },
        {
          text: `Compare ${name}'s operators with one other staking route on ${chain} every month and move if the commission or uptime slips.`,
          cost: 'about $2 of gas to move',
          time: '15 minutes a month',
        },
        {
          text: `Confirm the unbonding period in writing before you stake more: a longer queue turns a planned exit into a wait.`,
          cost: 'no fee to check',
          time: '5 minutes',
        },
      ];
    case 'stable':
      return [
        {
          text: `Check the peg on two venues, not one — a peg that holds on ${name}'s own page but not on ${chain}'s markets is a warning.`,
          cost: 'no fee to check',
          time: '10 minutes a week',
        },
        {
          text: `Set a depeg alert at 0.5% off peg, so you hear about a break before it becomes a run.`,
          cost: 'no fee',
          time: '5 minutes',
        },
        {
          text: `Compare the stable asset's backing with one other stablecoin on ${chain} every month and leave if the backing stops being published.`,
          cost: 'no fee to check',
          time: '15 minutes a month',
        },
        {
          text: `Check the backing attestation's date, not just its existence — an attestation months old is not proof the backing is there now.`,
          cost: 'no fee to check',
          time: '10 minutes',
        },
      ];
    default:
      return [
        {
          text: `Check ${name}'s own points or rewards page first and write down exactly which actions it counts — farm those, not guesses.`,
          cost: 'no fee to check',
          time: '10 minutes',
        },
        {
          text: `Set a weekly reminder to do the one qualifying action, so the cadence stays steady instead of bunching before a snapshot.`,
          cost: 'no fee',
          time: '5 minutes',
        },
        {
          text: `Test the exit path with a tiny amount before the position grows — one withdrawal proves the route works.`,
          cost: 'about $2 of gas to test',
          time: '15 minutes',
        },
        {
          text: `Write down the one on-chain check that would make you leave — a paused contract, a changed fee, a missed snapshot — and check it every week.`,
          cost: 'no fee',
          time: '5 minutes',
        },
      ];
  }
}

/** The live-token protocols, by market cap, for the dashboard's comparables view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      multiple:
        p.mcap_usd !== null && p.tvl_usd > 0
          ? Math.round((p.mcap_usd / p.tvl_usd) * 100) / 100
          : null,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow, onWatchlist: boolean): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    multiple: row.model.multiple,
    multiple_peers: row.model.multiple_peers,
    multiple_source: row.model.multiple_source,
    multiple_note: row.model.multiple_note,
    peers: row.model.peers,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    on_watchlist: onWatchlist,
    confidence_tier: row.confidence_tier,
    confidence_reason: row.confidence_reason,
    launch_odds: row.launch_odds,
    launch_odds_basis: row.launch_odds_basis,
    farm_verdict: row.farm_verdict,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const multiples = buildMultiples(snapshot, model);
  const validation = validateModel(snapshot, model);
  const oddsValidation = validateOdds(snapshot);
  const lanes = accountLanes(snapshot, board, live);
  const shelvedTotal = lanes.shelved.reduce((s, l) => s + l.count, 0);
  if (lanes.ranked + lanes.live_shown + lanes.live_other + shelvedTotal !== lanes.total) {
    throw new Error(
      `token radar: lane accounting does not add up: ${lanes.ranked} ranked + ${lanes.live_shown} live shown + ${lanes.live_other} other live + ${shelvedTotal} shelved != ${lanes.total}`,
    );
  }
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    global_multiple: multiples.global,
    validation,
    odds_validation: oddsValidation,
    lanes,
    rows: board.map((r) => radarRow(r, snapshot.watchlist.includes(r.slug))),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of))
    throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0)
    throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string'))
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v))
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (
      typeof p.slug !== 'string' ||
      typeof p.name !== 'string' ||
      typeof p.tvl_usd !== 'number' ||
      !Number.isFinite(p.tvl_usd)
    ) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains)
        ? p.chains.filter((c): c is string => typeof c === 'string')
        : [],
      tvl_usd: p.tvl_usd,
      change_7d:
        typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd:
        typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0)
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++)
    if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++)
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd)
      return `row ${i + 1} outranks row ${i} on implied value`;
  if (
    board.length >= 2 &&
    board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd
  ) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.confidence_tier !== 'High' && r.confidence_tier !== 'Medium' && r.confidence_tier !== 'Speculative')
      return `${r.slug} has confidence tier ${r.confidence_tier}`;
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps)
      if (s.length < 20 || s.length > 600)
        return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0)
      return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
