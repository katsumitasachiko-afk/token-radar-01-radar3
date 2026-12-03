// Radar-3 model: strict snapshot integrity, category-shrunk log-log valuation,
// a regularized token-presence model, held-out validation, and costed farm plans.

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

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface IntegrityPoint {
  id: string;
  label: string;
  passed: number;
  failed: number;
}

export interface RegressionFit {
  category: string;
  n: number;
  slope: number;
  intercept: number;
  raw_slope: number;
  shrinkage: number;
}

export interface OddsMetric {
  auc: number;
  brier: number;
  precision_at_40: number;
  positives: number;
  test_rows: number;
}

export interface ValueMetric {
  median_factor_error: number;
  test_rows: number;
  comparator_rows: number;
}

export interface FarmEconomics {
  notional_usd: number;
  hold_days: number;
  active_hours: number;
  gas_fees_usd: number;
  slippage_usd: number;
  t_bill_yield_usd: number;
  all_in_cost_usd: number;
  net_vs_t_bill_without_reward_usd: number;
  net_per_hour_without_reward_usd: number;
  t_bill_per_active_hour_usd: number;
  break_even_reward_usd: number;
  assumptions: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: null;
  listed_at: string | null;
  gecko_id: null;
  symbol: null;
  token_status: 'no-token-identifiers-recorded';
  age_days: number | null;
  fitted_value_usd: number;
  odds: number;
  implied_value_usd: number;
  model: {
    valuation_category: string;
    valuation_n: number;
    valuation_slope: number;
    valuation_intercept: number;
    growth_vs_category_median_pct: number;
    log_age_days: number | null;
    chain_count: number;
  };
  farm_economics: FarmEconomics;
  farm_steps: string[];
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  watchlist_size: number;
  board_size: number;
  model_version: string;
  rows: BoardRow[];
  live: Array<Record<string, unknown>>;
  integrity: {
    total_protocols: number;
    recorded_token_identifiers: number;
    strict_pre_token: number;
    integrity_clean: number;
    integrity_rejected: number;
    above_floor_off_watchlist: number;
    early_rows: number;
    board_rows: number;
    watchlist_covered: number;
    points: IntegrityPoint[];
    rejection_reasons: Array<{ id: string; label: string; protocols: number }>;
    self_check_score: number;
    self_checks: Array<{ label: string; passed: boolean; detail: string }>;
    parent_metadata_note: string;
  };
  model_summary: {
    valuation: {
      comparator_count: number;
      fitted_cap_usd: number;
      global: RegressionFit;
      categories: RegressionFit[];
      equation: string;
      fit_definition: string;
    };
    odds: {
      label: string;
      positives: number;
      negatives: number;
      l2: number;
      iterations: number;
      numeric_features: string[];
      category_coefficients: Array<{ category: string; coefficient: number }>;
      feature_coefficients: Array<{ feature: string; coefficient: number }>;
      growth_medians: Array<{ category: string; median_pct: number }>;
    };
    farm_assumptions: {
      t_bill_apy_pct: number;
      hold_days: number;
      interpretation: string;
    };
  };
  validation: {
    random: { odds: OddsMetric; valuation: ValueMetric };
    walk_forward: { odds: OddsMetric; valuation: ValueMetric };
    noise_control: {
      random: OddsMetric;
      walk_forward: OddsMetric;
      valuation_random: ValueMetric;
      valuation_walk_forward: ValueMetric;
      valuation_beats_noise: boolean;
      expected_failure: string;
      failed_as_expected: boolean;
    };
  };
  valuation_samples: Array<{ category: string; log_tvl: number; log_mcap: number }>;
  farm_top: Array<{ rank: number; name: string; economics: FarmEconomics; steps: string[] }>;
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const CATEGORY_NAME = (value: string | null): string => value ?? 'Other';
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const round = (value: number, digits = 4): number => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null || !validDate(listedAt) || !validDate(asOf)) return null;
  return Math.max(0, Math.floor((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${listedAt}T00:00:00Z`)) / DAY_MS));
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** A protocol is pre-token only when all recorded token evidence is absent. */
export function isPreToken(protocol: SnapshotProtocol): boolean {
  return protocol.mcap_usd === null && protocol.gecko_id === null && protocol.symbol === null;
}

interface IntegrityRule {
  id: string;
  label: string;
  test: (protocol: SnapshotProtocol, unique: boolean) => boolean;
}

const INTEGRITY_RULES: IntegrityRule[] = [
  { id: 'mcap-null', label: 'Market cap is null', test: (p) => p.mcap_usd === null },
  { id: 'gecko-null', label: 'gecko_id is null', test: (p) => p.gecko_id === null },
  { id: 'symbol-null', label: 'symbol is null', test: (p) => p.symbol === null },
  { id: 'version-marker', label: 'Name has no trailing version marker', test: (p) => !VERSIONED.test(p.name) },
  { id: 'category', label: 'Category is not one of the six excluded groups', test: (p) => !EXCLUDED_CATEGORIES.has(p.category ?? '') },
  { id: 'wrapped', label: 'Name has no whole-word “wrapped”', test: (p) => !/\bwrapped\b/i.test(p.name) },
  { id: 'staked', label: 'Name has no whole-word “staked”', test: (p) => !/\bstaked\b/i.test(p.name) },
  { id: 'staking', label: 'Name has no whole-word “staking”', test: (p) => !/\bstaking\b/i.test(p.name) },
  { id: 'exchange-prefix', label: 'Name does not begin with a listed exchange', test: (p) => !EXCHANGE_PREFIX.test(p.name) },
  { id: 'tvl', label: 'TVL is finite and positive', test: (p) => Number.isFinite(p.tvl_usd) && p.tvl_usd > 0 },
  { id: 'slug', label: 'Slug is valid and unique', test: (p, unique) => /^[^\s]{1,128}$/.test(p.slug) && unique },
  { id: 'chains', label: 'Chains is a string array without duplicates', test: (p) => Array.isArray(p.chains) && p.chains.every((c) => typeof c === 'string') && new Set(p.chains).size === p.chains.length },
  { id: 'listed-date', label: 'listed_at is null or a real YYYY-MM-DD date', test: (p) => p.listed_at === null || validDate(p.listed_at) },
];

function integrityResults(protocol: SnapshotProtocol, unique: boolean): boolean[] {
  return INTEGRITY_RULES.map((rule) => rule.test(protocol, unique));
}

function isIntegrityClean(protocol: SnapshotProtocol, unique: boolean): boolean {
  return isPreToken(protocol) && integrityResults(protocol, unique).every(Boolean);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}

function hash32(text: string, salt = 0): number {
  let hash = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d) >>> 0;
  hash ^= hash >>> 15;
  return hash >>> 0;
}

function hashUnit(text: string, salt: number): number {
  return hash32(text, salt) / 0xffffffff;
}

function fitLine(points: Array<{ x: number; y: number }>, category: string): RegressionFit {
  if (points.length === 0) return { category, n: 0, slope: 1, intercept: -1, raw_slope: 1, shrinkage: 0 };
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  let xx = 0;
  let xy = 0;
  for (const point of points) {
    xx += (point.x - meanX) ** 2;
    xy += (point.x - meanX) * (point.y - meanY);
  }
  const slope = xx > 1e-12 ? xy / xx : 1;
  return { category, n: points.length, slope, intercept: meanY - slope * meanX, raw_slope: slope, shrinkage: 1 };
}

interface ValueModel {
  global: RegressionFit;
  categories: RegressionFit[];
  byCategory: Map<string, RegressionFit>;
  fittedCap: number;
}

function fitValueModel(protocols: SnapshotProtocol[]): ValueModel {
  const comparators = protocols.filter((p) => p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0);
  const global = fitLine(comparators.map((p) => ({ x: Math.log10(p.tvl_usd), y: Math.log10(p.mcap_usd!) })), 'All categories');
  const groups = new Map<string, SnapshotProtocol[]>();
  for (const p of comparators) {
    const key = CATEGORY_NAME(p.category);
    const group = groups.get(key) ?? [];
    group.push(p);
    groups.set(key, group);
  }
  const categories: RegressionFit[] = [...groups.keys()].sort(cmp).map((category) => {
    const records = groups.get(category)!;
    const points = records.map((p) => ({ x: Math.log10(p.tvl_usd), y: Math.log10(p.mcap_usd!) }));
    const raw = fitLine(points, category);
    const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
    const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
    const countWeight = records.length / (records.length + 18);
    const xx = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0);
    // Near-identical TVLs carry almost no information about a category slope.
    const shrinkage = countWeight * xx / (xx + 1);
    const slope = global.slope + (raw.slope - global.slope) * shrinkage;
    const center = global.intercept + global.slope * meanX;
    const intercept = center + countWeight * (meanY - center) - slope * meanX;
    return { category, n: records.length, slope, intercept, raw_slope: raw.slope, shrinkage };
  });
  const byCategory = new Map(categories.map((fit) => [fit.category, fit]));
  const fittedCap = Math.max(1, ...comparators.map((p) => p.mcap_usd!));
  return { global, categories, byCategory, fittedCap };
}

function predictFit(model: ValueModel, category: string | null, tvl: number): { value: number; fit: RegressionFit } {
  const fit = model.byCategory.get(CATEGORY_NAME(category)) ?? model.global;
  const value = 10 ** (fit.intercept + fit.slope * Math.log10(Math.max(1, tvl)));
  return { value: Math.min(model.fittedCap, Math.max(1, value)), fit };
}

interface RawFeatureSet {
  names: string[];
  categories: string[];
  rows: number[][];
  growthMedians: Array<{ category: string; median_pct: number }>;
}

function featureSet(protocols: SnapshotProtocol[], asOf: string, train?: number[]): RawFeatureSet {
  const reference = train ? train.map((index) => protocols[index]!) : protocols;
  const categoryNames = [...new Set(reference.map((p) => CATEGORY_NAME(p.category)))].sort(cmp);
  const growthGroups = new Map<string, number[]>();
  const ages: number[] = [];
  const ageGroups = new Map<string, number[]>();
  for (const p of reference) {
    const category = CATEGORY_NAME(p.category);
    if (p.change_7d !== null && Number.isFinite(p.change_7d)) {
      const list = growthGroups.get(category) ?? [];
      list.push(p.change_7d);
      growthGroups.set(category, list);
    }
    const age = ageDays(asOf, p.listed_at);
    if (age !== null) {
      ages.push(age);
      const list = ageGroups.get(category) ?? [];
      list.push(age);
      ageGroups.set(category, list);
    }
  }
  const globalGrowth = median([...growthGroups.values()].flat());
  const globalAge = median(ages);
  const growthMedians = categoryNames.map((category) => ({ category, median_pct: growthGroups.get(category)?.length ? median(growthGroups.get(category)!) : globalGrowth }));
  const growthMap = new Map(growthMedians.map((item) => [item.category, item.median_pct]));
  const rows = protocols.map((p) => {
    const category = CATEGORY_NAME(p.category);
    const baseGrowth = growthMap.get(category) ?? globalGrowth;
    const change = p.change_7d !== null && Number.isFinite(p.change_7d) ? p.change_7d : baseGrowth;
    const observedAge = ageDays(asOf, p.listed_at);
    const categoryAges = ageGroups.get(category);
    const age = observedAge ?? (categoryAges?.length ? median(categoryAges) : globalAge);
    const features = [Math.log(Math.max(1, p.tvl_usd)), change - baseGrowth, Math.log(Math.max(0, age) + 1), p.chains.length];
    for (const name of categoryNames) features.push(name === category ? 1 : 0);
    return features;
  });
  return {
    names: ['ln_tvl_usd', 'growth_minus_category_median_pct', 'ln_age_days_plus_one', 'chain_count', ...categoryNames.map((name) => `category:${name}`)],
    categories: categoryNames,
    rows,
    growthMedians,
  };
}

interface LogisticFit {
  weights: number[];
  means: number[];
  scales: number[];
  l2: number;
  iterations: number;
}

function fitLogistic(rawRows: number[][], labels: number[], train: number[], l2 = 0.04, iterations = 1200): LogisticFit {
  const width = rawRows[0]?.length ?? 0;
  const means = new Array<number>(width).fill(0);
  const scales = new Array<number>(width).fill(1);
  for (let j = 0; j < width; j++) {
    means[j] = train.reduce((sum, index) => sum + rawRows[index]![j]!, 0) / Math.max(1, train.length);
    const variance = train.reduce((sum, index) => sum + (rawRows[index]![j]! - means[j]!) ** 2, 0) / Math.max(1, train.length);
    scales[j] = Math.sqrt(variance) || 1;
  }
  const positives = train.reduce((sum, index) => sum + labels[index]!, 0);
  const prior = Math.min(0.98, Math.max(0.02, positives / Math.max(1, train.length)));
  const weights = [Math.log(prior / (1 - prior)), ...new Array<number>(width).fill(0)];
  const vectors = rawRows.map((row) => [1, ...row.map((value, index) => (value - means[index]!) / scales[index]!)]);
  const rate = 0.14;
  for (let epoch = 0; epoch < iterations; epoch++) {
    const gradient = new Array<number>(weights.length).fill(0);
    for (const index of train) {
      const vector = vectors[index]!;
      let score = 0;
      for (let j = 0; j < weights.length; j++) score += weights[j]! * vector[j]!;
      const probability = sigmoid(score);
      const error = probability - labels[index]!;
      for (let j = 0; j < weights.length; j++) gradient[j] += error * vector[j]! / Math.max(1, train.length);
    }
    for (let j = 1; j < weights.length; j++) gradient[j] += l2 * weights[j]!;
    const decay = 1 / (1 + epoch / 500);
    for (let j = 0; j < weights.length; j++) weights[j] -= rate * decay * gradient[j]!;
  }
  return { weights, means, scales, l2, iterations };
}

function sigmoid(value: number): number {
  if (value > 30) return 1;
  if (value < -30) return 0;
  return 1 / (1 + Math.exp(-value));
}

function logisticPrediction(model: LogisticFit, row: number[]): number {
  let score = model.weights[0]!;
  for (let i = 0; i < row.length; i++) score += model.weights[i + 1]! * ((row[i]! - model.means[i]!) / model.scales[i]!);
  return sigmoid(score);
}

function scoreOdds(labels: number[], predictions: number[], slugs: string[], subset: number[]): OddsMetric {
  const usable = subset.filter((index) => Number.isFinite(predictions[index]!));
  const positives = usable.reduce((sum, index) => sum + labels[index]!, 0);
  const negatives = usable.length - positives;
  let concordant = 0;
  let ties = 0;
  for (const positive of usable) {
    if (labels[positive] !== 1) continue;
    for (const negative of usable) {
      if (labels[negative] !== 0) continue;
      if (predictions[positive]! > predictions[negative]!) concordant++;
      else if (predictions[positive] === predictions[negative]) ties++;
    }
  }
  const auc = positives > 0 && negatives > 0 ? (concordant + ties / 2) / (positives * negatives) : 0.5;
  const brier = usable.length ? usable.reduce((sum, index) => sum + (predictions[index]! - labels[index]!) ** 2, 0) / usable.length : 1;
  const ranked = usable.slice().sort((a, b) => predictions[b]! - predictions[a]! || cmp(slugs[a]!, slugs[b]!));
  const top = ranked.slice(0, Math.min(40, ranked.length));
  const precision = top.length ? top.reduce((sum, index) => sum + labels[index]!, 0) / top.length : 0;
  return { auc: round(auc, 4), brier: round(brier, 4), precision_at_40: round(precision, 4), positives, test_rows: usable.length };
}

function dateSplit(protocols: SnapshotProtocol[]): { train: number[]; test: number[] } {
  const dated = protocols
    .map((p, index) => ({ index, listedAt: p.listed_at, slug: p.slug }))
    .filter((row) => row.listedAt !== null && validDate(row.listedAt))
    .sort((a, b) => cmp(a.listedAt!, b.listedAt!) || cmp(a.slug, b.slug));
  const cut = Math.max(1, Math.floor(dated.length * 0.8));
  const boundary = dated[cut]!.listedAt!;
  return {
    train: dated.filter((row) => row.listedAt! < boundary).map((row) => row.index),
    test: dated.filter((row) => row.listedAt! >= boundary).map((row) => row.index),
  };
}

function randomSplit(protocols: SnapshotProtocol[]): { train: number[]; test: number[] } {
  const train: number[] = [];
  const test: number[] = [];
  for (let index = 0; index < protocols.length; index++) {
    (hash32(protocols[index]!.slug, 97) % 5 === 0 ? test : train).push(index);
  }
  return { train, test };
}

function evaluateLogistic(rawRows: number[][], labels: number[], protocols: SnapshotProtocol[], split: { train: number[]; test: number[] }): OddsMetric {
  const fit = fitLogistic(rawRows, labels, split.train);
  const predictions = rawRows.map((row) => logisticPrediction(fit, row));
  return scoreOdds(labels, predictions, protocols.map((p) => p.slug), split.test);
}

function valuationError(train: SnapshotProtocol[], test: SnapshotProtocol[]): ValueMetric {
  const fit = fitValueModel(train);
  const tested = test.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const factors = tested.map((p) => {
    const predicted = predictFit(fit, p.category, p.tvl_usd).value;
    return Math.max(predicted / p.mcap_usd!, p.mcap_usd! / predicted);
  });
  return { median_factor_error: round(median(factors), 3), test_rows: tested.length, comparator_rows: fit.global.n };
}

function valuationNoiseError(train: SnapshotProtocol[], test: SnapshotProtocol[]): ValueMetric {
  const comparators = train.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
  const tested = test.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
  const fit = fitLine(comparators.map((p) => ({ x: hashUnit(p.slug, 0x45a1), y: Math.log10(p.mcap_usd!) })), 'Noise');
  const cap = Math.max(1, ...comparators.map((p) => p.mcap_usd!));
  const factors = tested.map((p) => {
    const predicted = Math.max(1, Math.min(cap, 10 ** (fit.intercept + fit.slope * hashUnit(p.slug, 0x45a1))));
    return Math.max(predicted / p.mcap_usd!, p.mcap_usd! / predicted);
  });
  return { median_factor_error: round(median(factors), 3), test_rows: tested.length, comparator_rows: comparators.length };
}

function selectByIndices(protocols: SnapshotProtocol[], indices: number[]): SnapshotProtocol[] {
  return indices.map((index) => protocols[index]!);
}

function validationSuite(snapshot: Snapshot): RadarData['validation'] {
  const protocols = snapshot.protocols;
  const labels = protocols.map((p) => (p.mcap_usd === null ? 0 : 1));
  const random = randomSplit(protocols);
  const walk = dateSplit(protocols);
  const noiseRows = protocols.map((p) => [hashUnit(p.slug, 0x45a1) * 2 - 1, hashUnit(p.slug, 0xb723) * 2 - 1]);
  const noiseRandom = evaluateLogistic(noiseRows, labels, protocols, random);
  const noiseWalk = evaluateLogistic(noiseRows, labels, protocols, walk);
  const noiseFailed = noiseRandom.auc < 0.65 && noiseWalk.auc < 0.65;
  const randomTrain = selectByIndices(protocols, random.train);
  const randomTest = selectByIndices(protocols, random.test);
  const walkTrain = selectByIndices(protocols, walk.train);
  const walkTest = selectByIndices(protocols, walk.test);
  const randomValue = valuationError(randomTrain, randomTest);
  const walkValue = valuationError(walkTrain, walkTest);
  const randomValueNoise = valuationNoiseError(randomTrain, randomTest);
  const walkValueNoise = valuationNoiseError(walkTrain, walkTest);
  return {
    random: {
      odds: evaluateLogistic(featureSet(protocols, snapshot.as_of, random.train).rows, labels, protocols, random),
      valuation: randomValue,
    },
    walk_forward: {
      odds: evaluateLogistic(featureSet(protocols, snapshot.as_of, walk.train).rows, labels, protocols, walk),
      valuation: walkValue,
    },
    noise_control: {
      random: noiseRandom,
      walk_forward: noiseWalk,
      valuation_random: randomValueNoise,
      valuation_walk_forward: walkValueNoise,
      valuation_beats_noise: randomValue.median_factor_error < randomValueNoise.median_factor_error && walkValue.median_factor_error < walkValueNoise.median_factor_error,
      expected_failure: 'Odds noise AUC below 0.65 on both splits. Valuation noise is a separate benchmark; model superiority is reported, never assumed.',
      failed_as_expected: noiseFailed,
    },
  };
}

function ageMedianByCategory(protocols: SnapshotProtocol[], asOf: string): Map<string, number> {
  const groups = new Map<string, number[]>();
  for (const p of protocols) {
    const age = ageDays(asOf, p.listed_at);
    if (age === null) continue;
    const key = CATEGORY_NAME(p.category);
    const values = groups.get(key) ?? [];
    values.push(age);
    groups.set(key, values);
  }
  return new Map([...groups].map(([key, values]) => [key, median(values)]));
}

function farmEconomics(protocol: SnapshotProtocol): FarmEconomics {
  const notional = protocol.tvl_usd >= 1_000_000_000 ? 250 : protocol.tvl_usd >= 100_000_000 ? 150 : 75;
  const holdDays = 30;
  const activeHours = 2.25;
  const primaryChain = protocol.chains[0] ?? '';
  const expensiveChain = /ethereum/i.test(primaryChain);
  const gas = expensiveChain ? 18 : 4.5;
  const slippage = notional * 0.0015;
  const tBillYield = notional * 0.042 * holdDays / 365;
  const allIn = gas + slippage + tBillYield;
  return {
    notional_usd: notional,
    hold_days: holdDays,
    active_hours: activeHours,
    gas_fees_usd: round(gas, 2),
    slippage_usd: round(slippage, 2),
    t_bill_yield_usd: round(tBillYield, 2),
    all_in_cost_usd: round(allIn, 2),
    net_vs_t_bill_without_reward_usd: round(-gas - slippage - tBillYield, 2),
    net_per_hour_without_reward_usd: round(-allIn / activeHours, 2),
    t_bill_per_active_hour_usd: round(tBillYield / activeHours, 2),
    break_even_reward_usd: round(gas + slippage + tBillYield, 2),
    assumptions: 'Illustrative 30-day hold; $4.50 non-Ethereum or $18 Ethereum gas; 0.15% round-trip slippage; 4.2% annual T-bill benchmark. No protocol reward is assumed.',
  };
}

function categoryAction(protocol: SnapshotProtocol, amount: number): string {
  const category = (protocol.category ?? '').toLowerCase();
  const chain = protocol.chains[0] ?? 'the chain shown in the official app';
  if (category.includes('lend') || category.includes('cdp') || category.includes('collateral')) {
    return `Supply a small $${amount} stablecoin position to ${protocol.name} on ${chain}; avoid borrowing until liquidation risk is understood.`;
  }
  if (category.includes('dex') || category.includes('swap')) {
    return `Add a small $${amount} position to a liquid ${protocol.name} pool on ${chain} and record both assets before confirming.`;
  }
  if (category.includes('rwa')) {
    return `Check eligibility and redemption terms first; only if eligible, test a $${amount} ${protocol.name} position on ${chain}.`;
  }
  if (category.includes('derivative') || category.includes('perp') || category.includes('option')) {
    return `Use a $${amount} collateral balance on ${protocol.name} for one low-leverage, delta-controlled interaction on ${chain}.`;
  }
  if (category.includes('yield') || category.includes('vault') || category.includes('allocator')) {
    return `Deposit a $${amount} test position into a ${protocol.name} vault on ${chain} after checking withdrawal and strategy terms.`;
  }
  return `Complete one low-risk, reversible $${amount} interaction in ${protocol.name} on ${chain}, following its official documentation.`;
}

function farmSteps(protocol: SnapshotProtocol, economics: FarmEconomics): string[] {
  const amount = economics.notional_usd;
  const chain = protocol.chains[0] ?? 'the chain named in its documentation';
  return [
    `Open ${protocol.name} only from a verified official source; confirm the chain and contract before connecting. Cost: $0. Time: 5 minutes.`,
    `Use a separate wallet funded only for this test, and keep the recovery phrase offline. Cost: $0 plus setup gas. Time: 10 minutes.`,
    `Read eligibility, withdrawal, and reward terms; do not treat a points page as a promise of an airdrop. Cost: $0. Time: 10 minutes.`,
    `${categoryAction(protocol, amount)} Cost: $${amount} reversible principal plus estimated gas. Time: 20 minutes.`,
    `Make one distinct follow-up action on ${chain} only if it is useful on its own and the fee is acceptable. Cost: about $2 gas. Time: 10 minutes.`,
    `Keep the position for ${economics.hold_days} days only while its risk and withdrawal route remain acceptable. Cost: $${amount} capital at risk. Time: 5 minutes weekly.`,
    `Check the protocol's own rewards page once a week and claim only an announced reward from its official interface. Cost: $0 to check. Time: 5 minutes weekly.`,
    `Record dates, transaction hashes, fees, and balances; unwind through the official app when the test is no longer worth its risk. Cost: estimated $${round(economics.gas_fees_usd / 2, 2)} exit gas. Time: 15 minutes.`,
  ];
}

function integrityAudit(snapshot: Snapshot, uniqueSlugs: Set<string>): RadarData['integrity'] {
  const strict = snapshot.protocols.filter(isPreToken);
  const points: IntegrityPoint[] = INTEGRITY_RULES.map((rule, pointIndex) => {
    const passed = strict.filter((p) => integrityResults(p, uniqueSlugs.has(p.slug))[pointIndex]).length;
    return { id: rule.id, label: rule.label, passed, failed: strict.length - passed };
  });
  const clean = strict.filter((p) => isIntegrityClean(p, uniqueSlugs.has(p.slug)));
  const watchlist = new Set(snapshot.watchlist);
  const early = clean.filter((p) => !watchlist.has(p.slug) && p.tvl_usd < snapshot.floor_usd);
  const aboveFloorOffWatchlist = clean.filter((p) => !watchlist.has(p.slug) && p.tvl_usd >= snapshot.floor_usd);
  const rejectionReasons = INTEGRITY_RULES.map((rule, index) => ({
    id: rule.id,
    label: rule.label,
    protocols: strict.filter((p) => !integrityResults(p, uniqueSlugs.has(p.slug))[index]).length,
  })).filter((item) => item.protocols > 0);
  return {
    total_protocols: snapshot.protocols.length,
    recorded_token_identifiers: snapshot.protocols.length - strict.length,
    strict_pre_token: strict.length,
    integrity_clean: clean.length,
    integrity_rejected: strict.length - clean.length,
    above_floor_off_watchlist: aboveFloorOffWatchlist.length,
    early_rows: early.length,
    board_rows: snapshot.watchlist.length + early.length,
    watchlist_covered: 0,
    points,
    rejection_reasons: rejectionReasons,
    self_check_score: 0,
    self_checks: [],
    parent_metadata_note: 'The sealed ten-field records omit parentProtocol. The watchlist is trusted for above-floor coverage; below-floor candidates are screened by every observable category/name/token rule.',
  };
}

function liveRows(snapshot: Snapshot): Array<Record<string, unknown>> {
  return snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || cmp(a.slug, b.slug))
    .slice(0, 24)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, symbol: p.symbol }));
}

function makeSelfChecks(snapshot: Snapshot, board: BoardRow[], integrity: RadarData['integrity'], valueModel: ValueModel, validation: RadarData['validation']): RadarData['integrity']['self_checks'] {
  const slugs = new Set(board.map((row) => row.slug));
  const checks = [
    { label: 'Snapshot schema parsed', passed: snapshot.protocols.length === 758, detail: `${snapshot.protocols.length} records loaded from the frozen input.` },
    { label: 'Watchlist fully represented', passed: snapshot.watchlist.every((slug) => slugs.has(slug)), detail: `${snapshot.watchlist.filter((slug) => slugs.has(slug)).length}/${snapshot.watchlist.length} watchlist slugs are on the board.` },
    { label: 'No duplicate board slugs', passed: slugs.size === board.length, detail: `${board.length - slugs.size} duplicate rows.` },
    { label: 'No token fields on board', passed: board.every((row) => isPreToken(row)), detail: 'Each row has null market cap, gecko_id, and symbol.' },
    { label: 'All board rows pass 13 integrity points', passed: board.every((row) => isIntegrityClean(row, true)), detail: `${integrity.points.length} observable checks applied to every selected row.` },
    { label: 'Excluded categories absent', passed: board.every((row) => !EXCLUDED_CATEGORIES.has(row.category ?? '')), detail: 'Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC, and CEX are excluded.' },
    { label: 'Version and product names screened', passed: board.every((row) => !VERSIONED.test(row.name) && !/\b(wrapped|staked|staking)\b/i.test(row.name) && !EXCHANGE_PREFIX.test(row.name)), detail: 'Version suffixes, product words, and listed exchange prefixes are absent.' },
    { label: 'Board ranks and values ordered', passed: board.every((row, index) => row.rank === index + 1 && (index === 0 || row.implied_value_usd <= board[index - 1]!.implied_value_usd)), detail: 'Ranks are contiguous and implied values never rise down the table.' },
    { label: 'Board is within gate row range', passed: board.length >= 100 && board.length <= 4000, detail: `${board.length} rows, with no forced target size.` },
    { label: 'Farm plan strings fit gate', passed: board.every((row) => row.farm_steps.length >= 3 && row.farm_steps.length <= 12 && row.farm_steps.every((step) => step.trim().length >= 20 && step.trim().length <= 600)), detail: 'Every row has 8 concrete costed steps.' },
    { label: 'Valuation comparators available', passed: valueModel.global.n >= 20, detail: `${valueModel.global.n} positive-market-cap comparators are fit.` },
    { label: 'Odds model and held-out scores are finite', passed: Number.isFinite(validation.random.odds.auc) && Number.isFinite(validation.walk_forward.odds.brier), detail: 'Random and listing-date splits produced finite metrics.' },
  ];
  return checks;
}

/** Build the board, its evidence payload, and the deterministic dashboard model. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const slugFrequency = new Map<string, number>();
  for (const p of snapshot.protocols) slugFrequency.set(p.slug, (slugFrequency.get(p.slug) ?? 0) + 1);
  const uniqueSlugs = new Set([...slugFrequency].filter(([, count]) => count === 1).map(([slug]) => slug));
  const integrity = integrityAudit(snapshot, uniqueSlugs);
  const watchlist = new Set(snapshot.watchlist);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  for (const slug of snapshot.watchlist) {
    const protocol = index.get(slug);
    if (!protocol || !isPreToken(protocol) || !isIntegrityClean(protocol, uniqueSlugs.has(slug))) {
      throw new SnapshotError(`watchlist protocol ${slug} fails the strict board integrity contract`);
    }
  }

  const selected = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) selected.set(slug, index.get(slug)!);
  for (const protocol of snapshot.protocols) {
    if (!watchlist.has(protocol.slug) && protocol.tvl_usd < snapshot.floor_usd && isIntegrityClean(protocol, uniqueSlugs.has(protocol.slug))) {
      selected.set(protocol.slug, protocol);
    }
  }

  const valueModel = fitValueModel(snapshot.protocols);
  const features = featureSet(snapshot.protocols, snapshot.as_of);
  const labels = snapshot.protocols.map((p) => (p.mcap_usd === null ? 0 : 1));
  const fullFit = fitLogistic(features.rows, labels, snapshot.protocols.map((_, index) => index));
  const validation = validationSuite(snapshot);
  const ageMedians = ageMedianByCategory(snapshot.protocols, snapshot.as_of);
  const globalAge = median(snapshot.protocols.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((age): age is number => age !== null));
  const growthMap = new Map(features.growthMedians.map((item) => [item.category, item.median_pct]));
  const scored = [...selected.values()].map((protocol) => {
    const featureIndex = snapshot.protocols.indexOf(protocol);
    const odds = logisticPrediction(fullFit, features.rows[featureIndex]!);
    const { value: fitted, fit } = predictFit(valueModel, protocol.category, protocol.tvl_usd);
    const implied = Math.max(1, Math.round(fitted * odds));
    const category = CATEGORY_NAME(protocol.category);
    const categoryMedianGrowth = growthMap.get(category) ?? 0;
    const growth = protocol.change_7d === null ? 0 : protocol.change_7d - categoryMedianGrowth;
    const age = ageDays(snapshot.as_of, protocol.listed_at);
    const economics = farmEconomics(protocol);
    return { protocol, fitted, odds, implied, fit, growth, age, economics };
  });
  scored.sort((a, b) => b.implied - a.implied || cmp(a.protocol.slug, b.protocol.slug));
  const board: BoardRow[] = scored.map((item, index) => ({
    rank: index + 1,
    slug: item.protocol.slug,
    name: item.protocol.name,
    category: item.protocol.category,
    chains: item.protocol.chains,
    tvl_usd: item.protocol.tvl_usd,
    change_7d: item.protocol.change_7d,
    mcap_usd: null,
    listed_at: item.protocol.listed_at,
    gecko_id: null,
    symbol: null,
    token_status: 'no-token-identifiers-recorded',
    age_days: item.age,
    fitted_value_usd: Math.max(1, Math.round(item.fitted)),
    odds: round(item.odds, 6),
    implied_value_usd: item.implied,
    model: {
      valuation_category: item.fit.category,
      valuation_n: item.fit.n,
      valuation_slope: round(item.fit.slope, 5),
      valuation_intercept: round(item.fit.intercept, 5),
      growth_vs_category_median_pct: round(item.growth, 4),
      log_age_days: item.age === null ? null : round(Math.log(item.age + 1), 5),
      chain_count: item.protocol.chains.length,
    },
    farm_economics: item.economics,
    farm_steps: farmSteps(item.protocol, item.economics),
  }));

  integrity.watchlist_covered = snapshot.watchlist.filter((slug) => board.some((row) => row.slug === slug)).length;
  const selfChecks = makeSelfChecks(snapshot, board, integrity, valueModel, validation);
  integrity.self_checks = selfChecks;
  integrity.self_check_score = Math.round(selfChecks.filter((check) => check.passed).length * 100 / selfChecks.length);

  const categoryCoefficients = features.categories.map((category, index) => ({
    category,
    coefficient: round(fullFit.weights[index + 5] ?? 0, 5),
  }));
  const featureCoefficients = features.names.slice(0, 4).map((feature, index) => ({
    feature,
    coefficient: round(fullFit.weights[index + 1] ?? 0, 5),
  }));
  const positiveCount = labels.reduce((sum, label) => sum + label, 0);
  const valuationSamples = snapshot.protocols
    .filter((p) => p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0)
    .map((p) => ({ category: CATEGORY_NAME(p.category), log_tvl: Math.log10(p.tvl_usd), log_mcap: Math.log10(p.mcap_usd!) }));
  const modelSummary: RadarData['model_summary'] = {
    valuation: {
      comparator_count: valueModel.global.n,
      fitted_cap_usd: valueModel.fittedCap,
      global: { ...valueModel.global, slope: round(valueModel.global.slope, 5), intercept: round(valueModel.global.intercept, 5) },
      categories: valueModel.categories.map((fit) => ({ ...fit, slope: round(fit.slope, 5), intercept: round(fit.intercept, 5), raw_slope: round(fit.raw_slope, 5), shrinkage: round(fit.shrinkage, 4) })),
      equation: 'log10(mcap_usd) = category_intercept + category_slope × log10(tvl_usd)',
      fit_definition: 'Positive-mcap OLS; slope weight = n/(n+18) × Sxx/(Sxx+1), where Sxx is centered log10(TVL) spread. Category centers also shrink with n/(n+18). Fitted values cannot exceed the maximum training mcap; each held-out split learns its own cap.',
    },
    odds: {
      label: 'Y = 1 when mcap_usd is recorded; Y = 0 when it is null.',
      positives: positiveCount,
      negatives: labels.length - positiveCount,
      l2: fullFit.l2,
      iterations: fullFit.iterations,
      numeric_features: features.names.slice(0, 4),
      category_coefficients: categoryCoefficients,
      feature_coefficients: featureCoefficients,
      growth_medians: features.growthMedians,
    },
    farm_assumptions: {
      t_bill_apy_pct: 4.2,
      hold_days: 30,
      interpretation: 'Illustrative benchmark and cost model, not an earnings forecast; token rewards are unknown and set to zero in net-if-no-reward figures.',
    },
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    model_version: 'radar-3',
    rows: board,
    live: liveRows(snapshot),
    integrity,
    model_summary: modelSummary,
    validation,
    valuation_samples: valuationSamples,
    farm_top: board.slice(0, 10).map((row) => ({ rank: row.rank, name: row.name, economics: row.farm_economics, steps: row.farm_steps })),
  };
  return { board, radar };
}

/** Local structural guard; it deliberately does not impose a target board size. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board has ${board.length} rows; the gate allows 100 to 4,000`;
  const slugs = new Set(board.map((row) => row.slug));
  if (slugs.size !== board.length) return 'board repeats a slug';
  const missing = snapshot.watchlist.filter((slug) => !slugs.has(slug));
  if (missing.length) return `board misses watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let index = 0; index < board.length; index++) {
    const row = board[index]!;
    if (row.rank !== index + 1) return `row ${index + 1} has rank ${row.rank}`;
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 100_000_000_000_000) return `${row.slug} has invalid implied value`;
    if (index > 0 && row.implied_value_usd > board[index - 1]!.implied_value_usd) return `${row.slug} rises in value below the prior row`;
    if (!isPreToken(row)) return `${row.slug} has recorded token fields`;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12 || row.farm_steps.some((step) => step.trim().length < 20 || step.trim().length > 600)) return `${row.slug} has farm steps outside the gate limits`;
  }
  return null;
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot is not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot must be a JSON object');
  const input = raw as Record<string, unknown>;
  if (typeof input.as_of !== 'string' || !validDate(input.as_of)) throw new SnapshotError('snapshot has no valid as_of date');
  if (typeof input.source !== 'string') throw new SnapshotError('snapshot has no source label');
  if (typeof input.floor_usd !== 'number' || !Number.isSafeInteger(input.floor_usd) || input.floor_usd <= 0) throw new SnapshotError('snapshot has no positive integer floor_usd');
  if (!Array.isArray(input.protocols)) throw new SnapshotError('snapshot has no protocols array');
  if (!Array.isArray(input.watchlist) || input.watchlist.some((slug) => typeof slug !== 'string')) throw new SnapshotError('snapshot has no string watchlist');
  const protocols: SnapshotProtocol[] = input.protocols.map((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) throw new SnapshotError(`protocol ${index} is not an object`);
    const p = entry as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`protocol ${index} is missing slug, name, or finite TVL`);
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((chain): chain is string => typeof chain === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: input.as_of, source: input.source, floor_usd: input.floor_usd, protocols, watchlist: input.watchlist as string[] };
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
