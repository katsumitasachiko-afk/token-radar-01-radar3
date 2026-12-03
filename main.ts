// Radar-3: a deterministic, offline token-launch research build for the sealed snapshot.
// The entrypoint reads input data, fits transparent category/value and token-odds models,
// validates both models, ranks clean pre-token candidates, and writes the judge-facing dossier.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const equals = process.argv.find((value) => value.startsWith(`--${name}=`));
  return equals === undefined ? fallback : equals.slice(name.length + 3);
}

function copyTree(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const source = join(from, name);
    const target = join(to, name);
    const stat = statSync(source);
    if (stat.isDirectory()) copied.push(...copyTree(source, target).map((child) => `${name}/${child}`));
    else if (stat.isFile()) {
      copyFileSync(source, target);
      copied.push(name);
    }
  }
  return copied;
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`radar-3: no snapshot at ${inputFile}; pass --input <snapshot.json|directory> or mount /input\n`);
  process.exit(2);
}

const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`radar-3: generated board failed its local integrity check: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board, model: radar.model_summary, validation: radar.validation })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));
const dashboardFiles = copyTree(join(here, 'dashboard'), join(out, 'dashboard'));
const screenshots = copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
if (screenshots.length < 3) {
  if (arg('skip-dossier', 'false') === 'true') {
    process.stdout.write(`radar-3: staged ${board.length} rows and dashboard data; dossier waits for three final screenshots\n`);
    process.exit(0);
  }
  process.stderr.write(`radar-3: screenshots/ has ${screenshots.length} image(s); three final renders are required\n`);
  process.exit(1);
}
for (const name of screenshots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`radar-3: screenshots/${name} has an invalid filename\n`);
    process.exit(1);
  }
}

writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: TEXT_MAX_BYTES,
    screenshots: SCREENSHOT_CAPS,
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

process.stdout.write(
  `radar-3: ${snapshot.protocols.length} protocols; ${snapshot.watchlist.length}/${snapshot.watchlist.length} watchlist; ${board.length} clean rows (${radar.integrity.early_rows} early)\n` +
    `radar-3: wrote board.json, data.js, ${dashboardFiles.length} dashboard files, ${screenshots.length} screenshots, and dossier.json to ${out}\n`,
);
