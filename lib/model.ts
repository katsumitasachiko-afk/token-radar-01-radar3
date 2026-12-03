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

interface OddsSpec {
  age: 'log' | 'bands' | 'piecewise';
  tvl: 'none' | 'absolute' | 'relative' | 'both';
  growth: boolean;
  chains: boolean;
  categories: boolean;
  chain_identity: boolean;
  age_tvl: boolean;
}

interface OddsSelection {
  recipe: OddsSpec;
  l2: number;
  inner_auc: number;
  inner_brier: number;
  candidates: number;
}

interface ValueSelection {
  k: number;
  method: 'leave-one-out' | 'expanding-listing-date';
  inner_test_rows: number;
  inner_median_factor_error: number;
  scores: Array<{ k: number; median_factor_error: number }>;
}

interface ValidationFold {
  train_fraction: number;
  train_before: string;
  test_before: string | null;
  train_rows: number;
  odds: OddsMetric;
  valuation: ValueMetric;
  odds_selection: OddsSelection;
  valuation_selection: ValueSelection;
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
      prediction_k: number;
      train_mean_log_mcap: number;
      selection: ValueSelection;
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
      selection: OddsSelection;
      selection_method: string;
    };
    farm_assumptions: {
      t_bill_apy_pct: number;
      hold_days: number;
      interpretation: string;
    };
  };
  validation: {
    random: { odds: OddsMetric; valuation: ValueMetric; odds_selection: OddsSelection; valuation_selection: ValueSelection };
    walk_forward: {
      odds: OddsMetric;
      valuation: ValueMetric;
      folds: ValidationFold[];
      excluded_undated: number;
      method: string;
    };
    noise_control: {
      random: OddsMetric;
      walk_forward: OddsMetric;
      valuation_random: ValueMetric;
      valuation_walk_forward: ValueMetric;
      mean_random: ValueMetric;
      mean_walk_forward: ValueMetric;
      legacy_single_salt_random: ValueMetric;
      legacy_single_salt_walk_forward: ValueMetric;
      salts: number[];
      per_salt: Array<{ salt: number; random_factor_error: number; pooled_factor_error: number }>;
      aggregation: string;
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
  meanLog: number;
  selection: ValueSelection;
}

function isComparator(p: SnapshotProtocol): boolean {
  return p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0;
}

function fitValueCurve(protocols: SnapshotProtocol[]): ValueModel {
  const comparators = protocols.filter(isComparator);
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
  const meanLog = comparators.length ? comparators.reduce((sum, p) => sum + Math.log10(p.mcap_usd!), 0) / comparators.length : 0;
  return { global, categories, byCategory, fittedCap, meanLog, selection: { k: 1, method: 'leave-one-out', inner_test_rows: 0, inner_median_factor_error: 0, scores: [] } };
}

function predictFit(model: ValueModel, category: string | null, tvl: number, k = model.selection.k): { value: number; fit: RegressionFit } {
  const fit = model.byCategory.get(CATEGORY_NAME(category)) ?? model.global;
  const fitLog = fit.intercept + fit.slope * Math.log10(Math.max(1, tvl));
  const value = 10 ** (model.meanLog + k * (fitLog - model.meanLog));
  return { value: Math.min(model.fittedCap, Math.max(1, value)), fit };
}

const VALUE_K_GRID = [0, 0.1, 0.25, 0.4, 0.5, 0.65, 0.8, 1];
const INNER_SALT = 0x6c8e;
const INNER_FOLDS = 4;

function innerSplits(protocols: SnapshotProtocol[]): Array<{ train: number[]; test: number[] }> {
  return Array.from({ length: INNER_FOLDS }, (_, fold) => {
    const train: number[] = [], test: number[] = [];
    protocols.forEach((p, index) => (hash32(p.slug, INNER_SALT) % INNER_FOLDS === fold ? test : train).push(index));
    return { train, test };
  }).filter((split) => split.train.length > 0 && split.test.length > 0);
}

// Selection sees only this training sample. Every inner fold re-learns all curve statistics.
function fitValueModel(protocols: SnapshotProtocol[], method: ValueSelection['method'] = 'leave-one-out'): ValueModel {
  const comparators = protocols.filter(isComparator);
  const factors = VALUE_K_GRID.map(() => [] as number[]);
  // LOO keeps scarce training comparators; temporal evaluation nests earlier-only folds.
  const splits = method === 'expanding-listing-date' ? dateSplits(comparators) : comparators.map((_, heldOut) => ({
    train: comparators.map((_, i) => i).filter((i) => i !== heldOut), test: [heldOut],
  }));
  for (const split of splits) {
    const curve = fitValueCurve(selectByIndices(comparators, split.train));
    for (const index of split.test) {
      const p = comparators[index]!;
      VALUE_K_GRID.forEach((k, j) => {
        const prediction = predictFit(curve, p.category, p.tvl_usd, k).value;
        factors[j]!.push(Math.max(prediction / p.mcap_usd!, p.mcap_usd! / prediction));
      });
    }
  }
  const scores = VALUE_K_GRID.map((k, j) => ({ k, median_factor_error: median(factors[j]!) }));
  const best = scores.slice().sort((a, b) => a.median_factor_error - b.median_factor_error || a.k - b.k)[0]!;
  const model = fitValueCurve(protocols);
  model.selection = { k: best.k, method, inner_test_rows: factors[0]!.length, inner_median_factor_error: round(best.median_factor_error, 6), scores: scores.map((s) => ({ k: s.k, median_factor_error: round(s.median_factor_error, 6) })) };
  return model;
}

const ODDS_CHAINS = ['Ethereum', 'Solana', 'Arbitrum', 'Base', 'Optimism', 'Binance', 'Polygon', 'Avalanche', 'Bitcoin'];

interface RawFeatureSet {
  names: string[];
  categories: string[];
  rows: number[][];
  growthMedians: Array<{ category: string; median_pct: number }>;
}

function featureSet(protocols: SnapshotProtocol[], asOf: string, reference: SnapshotProtocol[], spec: OddsSpec): RawFeatureSet {
  const counts = new Map<string, number>();
  for (const p of reference) counts.set(CATEGORY_NAME(p.category), (counts.get(CATEGORY_NAME(p.category)) ?? 0) + 1);
  // Categories with fewer than 15 training records share one bucket; unseen categories use it too.
  const common = new Set([...counts].filter(([, n]) => n >= 15).map(([name]) => name));
  const categoryNames = spec.categories ? [...common].sort(cmp).concat('Rare / unseen') : [];
  const growthGroups = new Map<string, number[]>();
  const tvlGroups = new Map<string, number[]>();
  const ages: number[] = [];
  for (const p of reference) {
    const category = CATEGORY_NAME(p.category);
    const tvls = tvlGroups.get(category) ?? [];
    tvls.push(Math.log(Math.max(1, p.tvl_usd)));
    tvlGroups.set(category, tvls);
    if (p.change_7d !== null && Number.isFinite(p.change_7d)) {
      const list = growthGroups.get(category) ?? [];
      list.push(p.change_7d);
      growthGroups.set(category, list);
    }
    const age = ageDays(asOf, p.listed_at);
    if (age !== null) {
      ages.push(age);
    }
  }
  const globalGrowth = median([...growthGroups.values()].flat());
  const globalAge = median(ages);
  const globalTvl = median([...tvlGroups.values()].flat());
  const tvlMap = new Map([...tvlGroups].map(([category, values]) => [category, median(values)]));
  const growthMedians = [...counts.keys()].sort(cmp).map((category) => ({ category, median_pct: growthGroups.get(category)?.length ? median(growthGroups.get(category)!) : globalGrowth }));
  const growthMap = new Map(growthMedians.map((item) => [item.category, item.median_pct]));
  const names = ['age_missing'];
  if (spec.age === 'bands') names.push('age_180_to_364d', 'age_365_to_729d', 'age_730d_plus');
  else {
    names.push('ln_age_days_plus_one');
    if (spec.age === 'piecewise') names.push('ln_age_hinge_180d', 'ln_age_hinge_365d', 'ln_age_hinge_730d');
  }
  if (spec.chains) names.push('chain_count');
  if (spec.chain_identity) names.push(...ODDS_CHAINS.map((chain) => `chain:${chain}`));
  if (spec.tvl === 'absolute' || spec.tvl === 'both') names.push('ln_tvl_usd');
  if (spec.tvl === 'relative' || spec.tvl === 'both') names.push('ln_tvl_minus_category_median');
  if (spec.age_tvl) names.push('ln_age_centered_x_ln_tvl_centered');
  if (spec.growth) names.push('growth_minus_category_median_pct');
  names.push(...categoryNames.map((name) => `category:${name}`));
  const rows = protocols.map((p) => {
    const category = CATEGORY_NAME(p.category);
    const baseGrowth = growthMap.get(category) ?? globalGrowth;
    const change = p.change_7d !== null && Number.isFinite(p.change_7d) ? p.change_7d : baseGrowth;
    const observedAge = ageDays(asOf, p.listed_at);
    const age = observedAge ?? globalAge;
    const logAge = Math.log(age + 1);
    const features = [observedAge === null ? 1 : 0];
    if (spec.age === 'bands') features.push(+(observedAge !== null && age >= 180 && age < 365), +(observedAge !== null && age >= 365 && age < 730), +(observedAge !== null && age >= 730));
    else {
      features.push(logAge);
      if (spec.age === 'piecewise') for (const knot of [180, 365, 730]) features.push(Math.max(0, logAge - Math.log(knot + 1)));
    }
    if (spec.chains) features.push(p.chains.length);
    if (spec.chain_identity) for (const chain of ODDS_CHAINS) features.push(+p.chains.includes(chain));
    const logTvl = Math.log(Math.max(1, p.tvl_usd));
    if (spec.tvl === 'absolute' || spec.tvl === 'both') features.push(logTvl);
    if (spec.tvl === 'relative' || spec.tvl === 'both') features.push(logTvl - (tvlMap.get(category) ?? globalTvl));
    if (spec.age_tvl) features.push((logAge - Math.log(globalAge + 1)) * (logTvl - globalTvl));
    if (spec.growth) features.push(Math.max(-100, Math.min(100, change - baseGrowth)));
    const bucket = common.has(category) ? category : 'Rare / unseen';
    for (const name of categoryNames) features.push(name === bucket ? 1 : 0);
    return features;
  });
  return {
    names,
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

function fitLogistic(rawRows: number[][], labels: number[], train: number[], l2 = 0.04): LogisticFit {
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
  const dim = weights.length;
  let iterations = 0;
  // Newton / IRLS solves the same mean log-loss + L2 objective without thousands of epochs.
  for (; iterations < 30; iterations++) {
    const gradient = new Float64Array(dim);
    const hessian = Array.from({ length: dim }, () => new Float64Array(dim));
    for (const index of train) {
      const vector = vectors[index]!;
      let score = 0;
      for (let j = 0; j < weights.length; j++) score += weights[j]! * vector[j]!;
      const probability = sigmoid(score);
      const error = probability - labels[index]!;
      const curvature = Math.max(1e-9, probability * (1 - probability));
      for (let j = 0; j < dim; j++) {
        gradient[j] += error * vector[j]! / Math.max(1, train.length);
        for (let k = 0; k <= j; k++) hessian[j]![k] += curvature * vector[j]! * vector[k]! / Math.max(1, train.length);
      }
    }
    for (let j = 0; j < dim; j++) {
      if (j > 0) gradient[j] += l2 * weights[j]!;
      hessian[j]![j] += j > 0 ? l2 + 1e-9 : 1e-9;
      for (let k = 0; k < j; k++) hessian[k]![j] = hessian[j]![k]!;
    }
    // Cholesky factorization; ridge makes the standardized feature Hessian positive definite.
    for (let j = 0; j < dim; j++) for (let k = 0; k <= j; k++) {
      let sum = hessian[j]![k]!;
      for (let h = 0; h < k; h++) sum -= hessian[j]![h]! * hessian[k]![h]!;
      hessian[j]![k] = j === k ? Math.sqrt(Math.max(1e-12, sum)) : sum / hessian[k]![k]!;
    }
    const step = new Float64Array(dim);
    for (let j = 0; j < dim; j++) {
      let sum = gradient[j]!;
      for (let k = 0; k < j; k++) sum -= hessian[j]![k]! * step[k]!;
      step[j] = sum / hessian[j]![j]!;
    }
    for (let j = dim - 1; j >= 0; j--) {
      let sum = step[j]!;
      for (let k = j + 1; k < dim; k++) sum -= hessian[k]![j]! * step[k]!;
      step[j] = sum / hessian[j]![j]!;
    }
    let maxStep = 0;
    for (let j = 0; j < dim; j++) { weights[j] -= step[j]!; maxStep = Math.max(maxStep, Math.abs(step[j]!)); }
    if (maxStep < 1e-7) { iterations++; break; }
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

function scoreOdds(labels: number[], predictions: number[], slugs: string[], subset: number[], digits = 4): OddsMetric {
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
  return { auc: round(auc, digits), brier: round(brier, digits), precision_at_40: round(precision, digits), positives, test_rows: usable.length };
}

const ODDS_L2_GRID = [0.001, 0.003, 0.01, 0.04, 0.1, 0.3, 1, 3, 10];
const ODDS_RECIPES: OddsSpec[] = (['log', 'bands', 'piecewise'] as const).flatMap((age) => [
  { age, tvl: 'none', growth: false, chains: false, categories: false },
  { age, tvl: 'none', growth: false, chains: true, categories: false },
  { age, tvl: 'relative', growth: false, chains: true, categories: false },
  { age, tvl: 'relative', growth: true, chains: true, categories: false },
  { age, tvl: 'absolute', growth: true, chains: true, categories: false },
  { age, tvl: 'relative', growth: true, chains: true, categories: true },
  { age, tvl: 'none', growth: false, chains: true, categories: true },
].map((spec) => ({ ...spec, chain_identity: false, age_tvl: false })) as OddsSpec[]).concat(
  (['log', 'bands', 'piecewise'] as const).flatMap((age) => (['relative', 'both'] as const).flatMap((tvl) =>
    [false, true].flatMap((categories) => [false, true].map((age_tvl) => ({
      age, tvl, categories, age_tvl, growth: true, chains: true, chain_identity: true,
    }))),
  )),
);

function fitOddsModel(train: SnapshotProtocol[], protocols: SnapshotProtocol[], asOf: string): { features: RawFeatureSet; fit: LogisticFit; predictions: number[]; selection: OddsSelection } {
  const labels = train.map((p) => +(p.mcap_usd !== null));
  const slugs = train.map((p) => p.slug);
  const indices = train.map((_, i) => i);
  const splits = innerSplits(train);
  let best: { spec: OddsSpec; l2: number; auc: number; brier: number } | undefined;
  for (const spec of ODDS_RECIPES) {
    const predictions = ODDS_L2_GRID.map(() => train.map(() => NaN));
    for (const split of splits) {
      const features = featureSet(train, asOf, selectByIndices(train, split.train), spec);
      ODDS_L2_GRID.forEach((l2, j) => {
        const fit = fitLogistic(features.rows, labels, split.train, l2);
        for (const i of split.test) predictions[j]![i] = logisticPrediction(fit, features.rows[i]!);
      });
    }
    ODDS_L2_GRID.forEach((l2, j) => {
      const metric = scoreOdds(labels, predictions[j]!, slugs, indices, 8);
      if (!best || metric.auc > best.auc || (metric.auc === best.auc && metric.brier < best.brier)) {
        best = { spec, l2, auc: metric.auc, brier: metric.brier };
      }
    });
  }
  const chosen = best!;
  const referenceFeatures = featureSet(train, asOf, train, chosen.spec);
  const features = featureSet(protocols, asOf, train, chosen.spec);
  const fit = fitLogistic(referenceFeatures.rows, labels, indices, chosen.l2);
  return {
    features, fit,
    predictions: features.rows.map((row) => logisticPrediction(fit, row)),
    selection: { recipe: chosen.spec, l2: chosen.l2, inner_auc: round(chosen.auc, 6), inner_brier: round(chosen.brier, 6), candidates: ODDS_RECIPES.length * ODDS_L2_GRID.length },
  };
}

function dateSplits(protocols: SnapshotProtocol[]): Array<{ train: number[]; test: number[]; fraction: number; boundary: string; end: string | null }> {
  const dated = protocols
    .map((p, index) => ({ index, listedAt: p.listed_at, slug: p.slug }))
    .filter((row) => row.listedAt !== null && validDate(row.listedAt))
    .sort((a, b) => cmp(a.listedAt!, b.listedAt!) || cmp(a.slug, b.slug));
  if (dated.length < 5) return [];
  const boundaries = [1, 2, 3, 4].map((k) => dated[Math.floor(dated.length * k / 5)]!.listedAt!);
  return boundaries.map((boundary, k) => {
    const end = boundaries[k + 1] ?? null;
    return {
      fraction: (k + 1) / 5, boundary, end,
      train: dated.filter((row) => row.listedAt! < boundary).map((row) => row.index),
      test: dated.filter((row) => row.listedAt! >= boundary && (end === null || row.listedAt! < end)).map((row) => row.index),
    };
  }).filter((split) => split.train.length > 0 && split.test.length > 0);
}

function randomSplit(protocols: SnapshotProtocol[]): { train: number[]; test: number[] } {
  const train: number[] = [];
  const test: number[] = [];
  for (let index = 0; index < protocols.length; index++) {
    (hash32(protocols[index]!.slug, 97) % 5 === 0 ? test : train).push(index);
  }
  return { train, test };
}

function selectByIndices(protocols: SnapshotProtocol[], indices: number[]): SnapshotProtocol[] {
  return indices.map((index) => protocols[index]!);
}

function comparatorRows(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter(isComparator);
}

function factorErrors(predictions: number[], actual: SnapshotProtocol[]): number[] {
  return actual.map((p, index) => {
    const predicted = Math.max(1, predictions[index]!);
    return Math.max(predicted / p.mcap_usd!, p.mcap_usd! / predicted);
  });
}

function valueMetric(factors: number[], comparatorCount: number): ValueMetric {
  return { median_factor_error: round(median(factors), 3), test_rows: factors.length, comparator_rows: comparatorCount };
}

function predictValueSplit(train: SnapshotProtocol[], test: SnapshotProtocol[], method: ValueSelection['method'] = 'leave-one-out'): { metric: ValueMetric; factors: number[]; selection: ValueSelection; model: ValueModel } {
  const fit = fitValueModel(train, method);
  const tested = comparatorRows(test);
  const factors = factorErrors(tested.map((p) => predictFit(fit, p.category, p.tvl_usd).value), tested);
  return { metric: valueMetric(factors, fit.global.n), factors, selection: fit.selection, model: fit };
}

const NOISE_SALTS = [0x45a1, 0x1234, 0x9999, 0x0001, 0xabcd];

function valueBaselines(train: SnapshotProtocol[], test: SnapshotProtocol[], salts = NOISE_SALTS): {
  mean: { metric: ValueMetric; factors: number[] };
  legacy: { metric: ValueMetric; factors: number[] };
  perSalt: Array<{ salt: number; factors: number[] }>;
} {
  const training = comparatorRows(train);
  const tested = comparatorRows(test);
  const meanLog = training.length ? training.reduce((sum, p) => sum + Math.log10(p.mcap_usd!), 0) / training.length : 0;
  const meanPrediction = Math.min(Math.max(1, ...training.map((p) => p.mcap_usd!)), 10 ** meanLog);
  const meanFactors = factorErrors(tested.map(() => meanPrediction), tested);
  const fits = salts.map((salt) => {
    const line = fitLine(training.map((p) => ({ x: hashUnit(p.slug, salt), y: Math.log10(p.mcap_usd!) })), `Noise ${salt}`);
    const cap = Math.max(1, ...training.map((p) => p.mcap_usd!));
    const predictions = tested.map((p) => Math.max(1, Math.min(cap, 10 ** (line.intercept + line.slope * hashUnit(p.slug, salt)))));
    return { salt, predictions, factors: factorErrors(predictions, tested) };
  });
  const legacy = fits.find((fit) => fit.salt === 0x45a1) ?? fits[0] ?? { factors: [], predictions: [] };
  return {
    mean: { metric: valueMetric(meanFactors, training.length), factors: meanFactors },
    legacy: { metric: valueMetric(legacy.factors, training.length), factors: legacy.factors },
    perSalt: fits.map(({ salt, factors }) => ({ salt, factors })),
  };
}

function fitOddsOnSplit(protocols: SnapshotProtocol[], asOf: string, split: { train: number[]; test: number[] }): { metric: OddsMetric; predictions: number[]; selection: OddsSelection } {
  const train = selectByIndices(protocols, split.train);
  const fit = fitOddsModel(train, protocols, asOf);
  const labels = protocols.map((p) => +(p.mcap_usd !== null));
  return {
    metric: scoreOdds(labels, fit.predictions, protocols.map((p) => p.slug), split.test),
    predictions: fit.predictions,
    selection: fit.selection,
  };
}

function fitNoiseOddsOnSplit(protocols: SnapshotProtocol[], split: { train: number[]; test: number[] }): OddsMetric {
  const labels = protocols.map((p) => +(p.mcap_usd !== null));
  const rows = protocols.map((p) => [hashUnit(p.slug, 0x45a1) * 2 - 1, hashUnit(p.slug, 0xb723) * 2 - 1]);
  const fit = fitLogistic(rows, labels, split.train);
  const predictions = rows.map((row) => logisticPrediction(fit, row));
  return scoreOdds(labels, predictions, protocols.map((p) => p.slug), split.test);
}

function validationSuite(snapshot: Snapshot): RadarData['validation'] {
  const protocols = snapshot.protocols;
  const labels = protocols.map((p) => (p.mcap_usd === null ? 0 : 1));
  const random = randomSplit(protocols);
  const splits = dateSplits(protocols);
  const randomOdds = fitOddsOnSplit(protocols, snapshot.as_of, random);
  const randomTrain = selectByIndices(protocols, random.train);
  const randomTest = selectByIndices(protocols, random.test);
  const randomValue = predictValueSplit(randomTrain, randomTest);
  const randomBaselines = valueBaselines(randomTrain, randomTest);
  const randomNoiseOdds = fitNoiseOddsOnSplit(protocols, random);
  const pooledOddsPredictions = new Array<number>(protocols.length).fill(Number.NaN);
  const pooledTestIndices: number[] = [];
  const pooledValueFactors: number[] = [];
  const pooledMeanFactors: number[] = [];
  const pooledLegacyFactors: number[] = [];
  const pooledSaltFactors = new Map(NOISE_SALTS.map((salt) => [salt, [] as number[]]));
  const foldRows: ValidationFold[] = [];
  let pooledComparatorCount = 0;
  let pooledBaselineComparatorCount = 0;
  for (const split of splits) {
    const odds = fitOddsOnSplit(protocols, snapshot.as_of, split);
    for (const index of split.test) {
      pooledOddsPredictions[index] = odds.predictions[index]!;
      pooledTestIndices.push(index);
    }
    const train = selectByIndices(protocols, split.train);
    const test = selectByIndices(protocols, split.test);
    const value = predictValueSplit(train, test, 'expanding-listing-date');
    const baselines = valueBaselines(train, test);
    pooledValueFactors.push(...value.factors);
    pooledMeanFactors.push(...baselines.mean.factors);
    pooledLegacyFactors.push(...baselines.legacy.factors);
    pooledComparatorCount += value.model.global.n;
    pooledBaselineComparatorCount += baselines.mean.metric.comparator_rows;
    for (const { salt, factors } of baselines.perSalt) pooledSaltFactors.get(salt)!.push(...factors);
    foldRows.push({
      train_fraction: split.fraction,
      train_before: split.boundary,
      test_before: split.end,
      train_rows: split.train.length,
      odds: odds.metric,
      valuation: value.metric,
      odds_selection: odds.selection,
      valuation_selection: value.selection,
    });
  }
  const pooledOdds = scoreOdds(labels, pooledOddsPredictions, protocols.map((p) => p.slug), pooledTestIndices);
  // Pooled noise odds metrics are scored on the same combined test rows and fold-specific predictions.
  const pooledNoiseOddsPredictions = new Array<number>(protocols.length).fill(Number.NaN);
  for (const split of splits) {
    const rows = protocols.map((p) => [hashUnit(p.slug, 0x45a1) * 2 - 1, hashUnit(p.slug, 0xb723) * 2 - 1]);
    const fit = fitLogistic(rows, labels, split.train);
    for (const index of split.test) pooledNoiseOddsPredictions[index] = logisticPrediction(fit, rows[index]!);
  }
  const pooledNoiseOddsScored = scoreOdds(labels, pooledNoiseOddsPredictions, protocols.map((p) => p.slug), pooledTestIndices);
  // Pool each salt's held-out errors first, then average the five median factor errors.
  const meanWalk = valueMetric(pooledMeanFactors, pooledBaselineComparatorCount);
  const legacyWalk = valueMetric(pooledLegacyFactors, pooledBaselineComparatorCount);
  const pooledFoldSaltMetrics = NOISE_SALTS.map((salt) => ({ salt, metric: valueMetric(pooledSaltFactors.get(salt)!, pooledBaselineComparatorCount) }));
  const average = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const randomHashError = average(randomBaselines.perSalt.map(({ factors }) => median(factors)));
  const pooledHashError = average(NOISE_SALTS.map((salt) => median(pooledSaltFactors.get(salt)!)));
  const noiseWalk = { ...meanWalk, median_factor_error: round(pooledHashError, 3) };
  const noiseRandom = { ...randomBaselines.mean.metric, median_factor_error: round(randomHashError, 3) };
  const noiseFailed = randomNoiseOdds.auc < 0.65 && pooledNoiseOddsScored.auc < 0.65;
  const perSalt = NOISE_SALTS.map((salt) => ({
    salt,
    random_factor_error: randomBaselines.perSalt.find((entry) => entry.salt === salt)?.factors.length ? round(median(randomBaselines.perSalt.find((entry) => entry.salt === salt)!.factors), 3) : 0,
    pooled_factor_error: pooledFoldSaltMetrics.find((entry) => entry.salt === salt)?.metric.median_factor_error ?? 0,
  }));
  const valuationBeatsNoise = median(randomValue.factors) < median(randomBaselines.mean.factors) &&
    median(randomValue.factors) < randomHashError &&
    median(pooledValueFactors) < median(pooledMeanFactors) && median(pooledValueFactors) < pooledHashError;
  return {
    random: {
      odds: randomOdds.metric,
      valuation: randomValue.metric,
      odds_selection: randomOdds.selection,
      valuation_selection: randomValue.selection,
    },
    walk_forward: {
      odds: pooledOdds,
      valuation: valueMetric(pooledValueFactors, pooledComparatorCount),
      folds: foldRows,
      excluded_undated: protocols.length - protocols.filter((p) => p.listed_at !== null && validDate(p.listed_at)).length,
      method: 'Four expanding-window listing-date folds. Each fold trains on all earlier dated rows and tests on the next date quintile; metrics pool each out-of-fold prediction once. Undated rows are excluded. The 80% train / latest-quintile single cutoff is fold 4.',
    },
    noise_control: {
      random: randomNoiseOdds,
      walk_forward: pooledNoiseOddsScored,
      valuation_random: noiseRandom,
      valuation_walk_forward: noiseWalk,
      mean_random: randomBaselines.mean.metric,
      mean_walk_forward: meanWalk,
      legacy_single_salt_random: randomBaselines.legacy.metric,
      legacy_single_salt_walk_forward: legacyWalk,
      salts: NOISE_SALTS,
      per_salt: perSalt,
      aggregation: 'Arithmetic mean of the five salt-specific median factor errors. Each salt pools all four walk-forward out-of-fold quintiles before its median is computed. The mean predictor is the geometric mean market cap from each training split. Legacy salt 0x45a1 is comparison only; beats requires model < mean and model < multi-salt average on both splits, using unrounded errors.',
      valuation_beats_noise: valuationBeatsNoise,
      expected_failure: 'Hash-only odds control should stay below AUC 0.65. Valuation is compared against both the geometric-mean predictor and the average median factor error of five hash salts.',
      failed_as_expected: noiseFailed,
    },
  };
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
  const fullOdds = fitOddsModel(snapshot.protocols, snapshot.protocols, snapshot.as_of);
  const features = fullOdds.features;
  const fullFit = fullOdds.fit;
  const validation = validationSuite(snapshot);
  const growthMap = new Map(features.growthMedians.map((item) => [item.category, item.median_pct]));
  const scored = [...selected.values()].map((protocol) => {
    const featureIndex = snapshot.protocols.indexOf(protocol);
    const odds = fullOdds.predictions[featureIndex]!;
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

  const categoryCoefficients = features.categories.map((category) => ({
    category,
    coefficient: round(fullFit.weights[features.names.indexOf(`category:${category}`) + 1] ?? 0, 5),
  }));
  const featureCoefficients = features.names.filter((feature) => !feature.startsWith('category:')).map((feature) => ({
    feature,
    coefficient: round(fullFit.weights[features.names.indexOf(feature) + 1] ?? 0, 5),
  }));
  const positiveCount = snapshot.protocols.filter((p) => p.mcap_usd !== null).length;
  const valuationSamples = snapshot.protocols
    .filter((p) => p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0)
    .map((p) => ({ category: CATEGORY_NAME(p.category), log_tvl: Math.log10(p.tvl_usd), log_mcap: Math.log10(p.mcap_usd!) }));
  const modelSummary: RadarData['model_summary'] = {
    valuation: {
      comparator_count: valueModel.global.n,
      fitted_cap_usd: valueModel.fittedCap,
      prediction_k: valueModel.selection.k,
      train_mean_log_mcap: valueModel.meanLog,
      selection: valueModel.selection,
      global: { ...valueModel.global, slope: round(valueModel.global.slope, 5), intercept: round(valueModel.global.intercept, 5) },
      categories: valueModel.categories.map((fit) => ({ ...fit, slope: round(fit.slope, 5), intercept: round(fit.intercept, 5), raw_slope: round(fit.raw_slope, 5), shrinkage: round(fit.shrinkage, 4) })),
      equation: 'prediction_log10 = train_mean_log_mcap + k × (category_fit_log10 − train_mean_log_mcap)',
      fit_definition: 'Positive-mcap OLS; slope weight = n/(n+18) × Sxx/(Sxx+1), where Sxx is centered log10(TVL) spread. Category centers also shrink with n/(n+18). Inner CV minimizes pooled median factor error over training comparators: leave-one-out for the full/random fits, expanding listing-date folds for temporal fits. Every inner fold learns its own curve, mean, and cap. Predictions are capped at the maximum training mcap.',
    },
    odds: {
      label: 'Y = 1 when mcap_usd is recorded; Y = 0 when it is null.',
      positives: positiveCount,
      negatives: snapshot.protocols.length - positiveCount,
      l2: fullFit.l2,
      iterations: fullFit.iterations,
      numeric_features: features.names.filter((feature) => !feature.startsWith('category:')),
      category_coefficients: categoryCoefficients,
      feature_coefficients: featureCoefficients,
      growth_medians: features.growthMedians,
      selection: fullOdds.selection,
      selection_method: 'The feature recipe and L2 penalty are selected together by pooled out-of-fold AUC over four deterministic hash folds (same hash partition used for inner model selection); Brier breaks exact AUC ties.',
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
