// Token radar model "radar-2" (comps-calibrated): one sealed snapshot in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds the
// pre-token protocols below the watchlist floor that pass the same exclusion rule the house used for
// the watchlist. A protocol is pre-token when its record carries no token (no market cap, no
// CoinGecko id, no symbol). Live-token protocols are never ranked as launches: they are the market's
// own comparables, shown apart with their market values.
//
// Implied value is derived only from the snapshot's own figures, never from a list of names:
//
//   multiple   = median mcap/TVL of the live-token protocols in the same category
//                (at least 3 peers; otherwise the median across all live-token protocols),
//                clamped to [0.05, 2.0]
//   base       = tvl_usd * multiple
//   growth     = clamp(change_7d, -60, +120) per cent; growthMult = 1 + (growth / 100) * 0.5
//   maturity   = 0.7 + 0.3 * min(age_days, 1460) / 1460   (age unknown: 365 days)
//   implied    = max(1, round(base * growthMult * maturity))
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
  min_peers: number;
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
  min_peers: 3,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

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
  model: {
    multiple: number;
    multiple_peers: number;
    multiple_source: 'category' | 'global';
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
  growth_multiplier: number;
  maturity_multiplier: number;
  on_watchlist: boolean;
  confidence_tier: ConfidenceTier;
  confidence_reason: string;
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
 * The valuation multiples: for every category with at least `minPeers` live-token protocols that
 * carry both a market cap and a TVL, the median of their mcap/TVL; plus the median across all
 * live-token protocols, used wherever a category has too few peers. Multiples are clamped so one
 * outlier market cap can never price a whole category.
 */
export function buildMultiples(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { byCategory: Map<string, { multiple: number; peers: number }>; global: number } {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const m = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(m) || m <= 0) continue;
    all.push(m);
    if (p.category !== null) {
      const list = byCat.get(p.category) ?? [];
      list.push(m);
      byCat.set(p.category, list);
    }
  }
  const clamp = (x: number): number =>
    Math.min(model.multiple_cap, Math.max(model.multiple_floor, x));
  const globalRaw = median([...all].sort((a, b) => a - b));
  const global = clamp(globalRaw ?? 0.25);
  const byCategory = new Map<string, { multiple: number; peers: number }>();
  for (const [cat, list] of byCat) {
    if (list.length < model.min_peers) continue;
    const m = median([...list].sort((a, b) => a - b));
    if (m !== null) byCategory.set(cat, { multiple: clamp(m), peers: list.length });
  }
  return { byCategory, global };
}

/** The multiple one protocol is priced at: its category's, or the global one when it has too few peers. */
export function multipleFor(
  protocol: SnapshotProtocol,
  multiples: { byCategory: Map<string, { multiple: number; peers: number }>; global: number },
): { multiple: number; peers: number; source: 'category' | 'global' } {
  if (protocol.category !== null) {
    const hit = multiples.byCategory.get(protocol.category);
    if (hit !== undefined) return { multiple: hit.multiple, peers: hit.peers, source: 'category' };
  }
  return { multiple: multiples.global, peers: 0, source: 'global' };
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
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const { multiple, peers, source } = multipleFor(protocol, multiples);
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
  return { implied, multiple, peers, source, growthPct, growthMult, maturityMult, age };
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

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const multiples = buildMultiples(snapshot, model);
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
      model: {
        multiple: round4(s.multiple),
        multiple_peers: s.peers,
        multiple_source: s.source,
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
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is keyed by
 * the protocol's category family, so an allocator's plan talks about vaults and point stacking, an
 * RWA plan about KYC and redemptions, and a DEX plan about liquidity and gauges — the steps name
 * the mechanics of that kind of protocol, never the same sentences with only the name swapped.
 * Amounts scale with the protocol's TVL; hold times are longer for younger protocols. Every step is
 * derived from the protocol's own record (category, chains, TVL, age), never from a hand-written
 * list of names, so the same plan shape fits any protocol the snapshot names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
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
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    on_watchlist: onWatchlist,
    confidence_tier: row.confidence_tier,
    confidence_reason: row.confidence_reason,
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
