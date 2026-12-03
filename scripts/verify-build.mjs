// Run after main.ts. Checks backend/browser agreement and the actual shipped artifacts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';
import { buildDossier } from '../vendor/makefun-board.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const at = process.argv.indexOf('--' + name);
  return at < 0 ? fallback : process.argv[at + 1];
};
const out = path.resolve(arg('output', path.join(repo, 'out')));
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const read = (relative) => fs.readFileSync(path.join(out, relative));
const board = JSON.parse(read('board.json'));
const context = { window: {}, document: { getElementById: () => ({}) }, Intl, URLSearchParams };
vm.runInNewContext(read('data.js').toString(), context);
const radar = context.window.RADAR;
const snapshot = JSON.parse(fs.readFileSync(arg('input', path.resolve(repo, '../token-radar-01-kit-97/input/snapshot.json'))));
const chainFlags = board.model.odds.numeric_features.filter(name => name.startsWith('chain:')).map(name => ({
  chain: name.slice(6), rows: snapshot.protocols.filter(row => row.chains.includes(name.slice(6))).length,
}));
assert(chainFlags.every(flag => flag.rows > 0 && flag.rows < snapshot.protocols.length), 'chain flag must match the snapshot spelling and vary');
assert.deepEqual(JSON.parse(JSON.stringify(radar.rows)), board.rows);
assert.equal(board.rows.length, 178);
assert.equal(new Set(board.rows.map(row => row.slug)).size, 178);
assert(board.rows.every(row => row.mcap_usd === null && row.gecko_id === null && row.symbol === null));
assert.equal(radar.integrity.watchlist_covered, 40);
assert.equal(radar.integrity.self_check_score, 100);
assert(board.rows.every((row, i) => row.rank === i + 1 && (!i || row.implied_value_usd <= board.rows[i - 1].implied_value_usd)));

const source = read('dashboard/app.js').toString();
const marker = '  readHash();\n  render();';
assert(source.includes(marker));
vm.runInNewContext(source.replace(marker, '  window.modelTest = { currentRows, refit, fittedValue, state, shellMarkup }; return;'), context);
const lab = context.window.modelTest;
const bySlug = new Map(board.rows.map(row => [row.slug, row]));
for (const row of lab.currentRows()) {
  const expected = bySlug.get(row.slug);
  // This computes the fit independently of the default board-display path.
  assert.equal(Math.round(lab.fittedValue(lab.refit(row.model.valuation_category, 1), row.tvl_usd)), expected.fitted_value_usd, row.slug);
  assert.equal(row.lab_fit, expected.fitted_value_usd, row.slug);
  assert.equal(row.lab_implied, expected.implied_value_usd, row.slug);
  assert.equal(row.lab_odds, expected.odds, row.slug);
}
lab.state.shrink = 0.7;
lab.state.oddsShift = 0.2;
const scenario = lab.currentRows();
assert(scenario.every(row => Number.isFinite(row.lab_implied) && row.lab_fit >= 1 && row.lab_fit <= board.model.valuation.fitted_cap_usd));
assert(scenario.some(row => row.lab_implied !== bySlug.get(row.slug).implied_value_usd));
assert(Number.isFinite(lab.fittedValue(lab.refit('Unseen category', 1), 1e8)));
lab.state.category = 'Lending';
assert.equal(lab.currentRows().length, 14);
lab.state.q = 'no-such-protocol';
assert.equal(lab.currentRows().length, 0);
const shell = lab.shellMarkup();
assert(shell.includes('Pooled walk-forward'));
assert(shell.includes('five-salt average'));
assert(shell.includes('remains below the internal 0.70 goal'));

const v = board.validation;
assert.equal(v.random.odds.test_rows, 165);
assert.equal(v.random.odds.positives, 37);
assert.equal(v.random.valuation.test_rows, 28);
assert.equal(v.walk_forward.folds.length, 4);
assert.equal(v.walk_forward.odds.test_rows, 516);
assert.equal(v.walk_forward.odds.positives, 67);
assert.equal(v.walk_forward.valuation.test_rows, 61);
assert.equal(v.walk_forward.folds.reduce((sum, fold) => sum + fold.valuation.test_rows, 0), 61);
assert(v.walk_forward.folds.every((fold, i, folds) => !i || folds[i - 1].test_before === fold.train_before));
const selections = [board.model.valuation.selection, v.random.valuation_selection, ...v.walk_forward.folds.map(f => f.valuation_selection)];
for (const selection of selections) {
  assert(selection.inner_test_rows > 0);
  assert.equal(selection.scores.find(s => s.k === selection.k).median_factor_error, Math.min(...selection.scores.map(s => s.median_factor_error)));
  assert(selection.k < 1);
}
const noise = v.noise_control;
const beats = v.random.valuation.median_factor_error < noise.mean_random.median_factor_error &&
  v.random.valuation.median_factor_error < noise.valuation_random.median_factor_error &&
  v.walk_forward.valuation.median_factor_error < noise.mean_walk_forward.median_factor_error &&
  v.walk_forward.valuation.median_factor_error < noise.valuation_walk_forward.median_factor_error;
assert.equal(noise.valuation_beats_noise, beats);
assert.equal(beats, true);
for (const [field, pooled] of [['valuation_random', false], ['valuation_walk_forward', true]]) {
  const average = noise.per_salt.reduce((sum, salt) => sum + salt[pooled ? 'pooled_factor_error' : 'random_factor_error'], 0) / noise.salts.length;
  assert(Math.abs(average - noise[field].median_factor_error) < 0.001);
}

const crc32 = (bytes) => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};
const starterDir = path.resolve(repo, '../token-radar-01-kit-97/starter/screenshots');
const starterHashes = new Set(fs.readdirSync(starterDir).map(name => digest(fs.readFileSync(path.join(starterDir, name)))));
const images = fs.readdirSync(path.join(out, 'screenshots')).sort().map(name => {
  const bytes = read('screenshots/' + name);
  assert(bytes.length <= 524288);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  let at = 8, width, height, channels, ended = false;
  const idat = [];
  while (at < bytes.length) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('ascii', at + 4, at + 8);
    assert(at + length + 12 <= bytes.length);
    assert.equal(crc32(bytes.subarray(at + 4, at + 8 + length)), bytes.readUInt32BE(at + 8 + length));
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      assert.equal(data[8], 8); assert.equal(data[12], 0);
      channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[data[9]];
    }
    if (type === 'IDAT') idat.push(data);
    at += length + 12;
    if (type === 'IEND') { assert.equal(length, 0); ended = true; break; }
  }
  assert(ended); assert.equal(at, bytes.length);
  assert.equal(width, 1440); assert.equal(height, 900); assert(channels);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = 1 + width * channels;
  assert.equal(raw.length, height * stride);
  for (let y = 0; y < height; y++) assert(raw[y * stride] <= 4);
  assert(!starterHashes.has(digest(bytes)));
  return { name, bytes: bytes.length, sha256: digest(bytes), width, height };
});
assert.equal(images.length, 3);
assert.equal(new Set(images.map(image => image.sha256)).size, 3);
const dashboardBytes = fs.readdirSync(path.join(out, 'dashboard')).reduce((sum, name) => sum + read('dashboard/' + name).length, 0);
assert(dashboardBytes < 65536);
const dossierBytes = read('dossier.json');
assert(dossierBytes.equals(Buffer.from(buildDossier(out, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } }))), 'dossier differs from canonical buildDossier bytes');
const dossier = JSON.parse(dossierBytes);
assert(Buffer.byteLength(dossier.text) < 65536);
assert(dossierBytes.length < 1572864);

const files = {};
const record = (relative) => { const bytes = read(relative); files[relative] = { bytes: bytes.length, sha256: digest(bytes) }; };
for (const name of ['board.json', 'data.js', 'dossier.json']) record(name);
for (const dir of ['dashboard', 'screenshots']) for (const name of fs.readdirSync(path.join(out, dir)).sort()) record(dir + '/' + name);
const manifest = { board_rows: 178, token_rows: 0, browser_default_fit_matches: 178, valuation_beats_stable_baselines: beats, chain_flags: chainFlags, dashboard_bytes: dashboardBytes, dossier_text_bytes: Buffer.byteLength(dossier.text), images, files };
if (arg('compare')) assert.deepEqual(files, JSON.parse(fs.readFileSync(arg('compare'))).files);
if (arg('record')) fs.writeFileSync(arg('record'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify(manifest, null, 2));
