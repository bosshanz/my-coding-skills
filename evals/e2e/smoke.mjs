#!/usr/bin/env node
// L3 e2e routing smoke: ask real headless CLIs which of their discoverable
// skills they would invoke for a set of discriminative user messages.
//
// Unlike evals/routing (which tests the descriptions through one neutral
// classifier), this exercises a real harness with its own discovery and
// system prompt. Output is advisory by default; pass --strict to fail on
// mismatch. Requires the target CLIs to be installed and authenticated.
//
// Usage:
//   node evals/e2e/smoke.mjs [--quick] [--cli claude,codex,kimi] [--strict] [--dry-run]

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { normalize, parseVerdict } from '../lib/contracts.mjs';

const execFileAsync = promisify(execFile);

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const QUICK = flag('quick');
const STRICT = flag('strict');
const CLI_ARG = args.find((a, i) => args[i - 1] === '--cli');
const CLIS = (CLI_ARG ?? 'claude').split(',');

// Pair direct work with an explicit request for engineering advice.
const FIXTURE_IDS = QUICK
  ? ['none-bare-e2e', 'eng-explicit-dollar']
  : [
      'none-look-at-skill',
      'none-bare-e2e',
      'eng-explicit-dollar',
      'none-pr-review',
      'verify-explicit-dollar',
      'verify-acceptance-gonogo',
      'none-product-whether-build',
      'none-durable-correction-cn',
      'reflect-explicit-dollar',
      'grill-me-explicit',
      'design-interaction-redesign',
      'design-build-personal-blog',
    ];

const fixtures = YAML.parse(
  fs.readFileSync(path.join(root, 'evals', 'routing', 'fixtures.yaml'), 'utf8'),
).filter((f) => FIXTURE_IDS.includes(f.id));

if (fixtures.length !== FIXTURE_IDS.length || new Set(fixtures.map(f => f.id)).size !== FIXTURE_IDS.length) {
  throw new Error('missing or duplicate smoke fixture');
}
const names = new Set(fs.readdirSync(root).filter(name => fs.existsSync(path.join(root, name, 'SKILL.md'))));
if (flag('dry-run')) {
  console.log(fixtures.map(f => f.id).join('\n'));
  process.exit(0);
}

const INVOKERS = {
  claude: {
    probe: () => execFileAsync('claude', ['--version']),
    run: (prompt) => {
      const argvPrompt = prompt.startsWith('-') ? `PROMPT:\n${prompt}` : prompt;
      return execFileAsync(
        'claude',
        ['-p', argvPrompt, '--model', 'haiku', '--output-format', 'text'],
        { timeout: 120_000 },
      );
    },
  },
  codex: {
    probe: () => execFileAsync('codex', ['--version']),
    run: (prompt) =>
      execFileAsync(
        'codex',
        ['exec', '--sandbox', 'read-only', prompt],
        { timeout: 180_000 },
      ),
  },
  kimi: {
    probe: () => execFileAsync('kimi', ['--version']),
    run: (prompt) =>
      execFileAsync('kimi', ['-p', prompt], { timeout: 180_000 }),
  },
};

const PROMPT = userMessage =>
  `Routing self-report. Which skills would you invoke for the user message below? Consider only skills you can actually discover in this environment. Do not perform the task. Return only JSON with all applicable names, e.g. {"triggers":["name"],"none":false} or {"triggers":[],"none":true}.

User message: ${userMessage}`;

const rows = [];
let mismatches = 0;
let errors = 0;

for (const cli of CLIS) {
  const invoker = INVOKERS[cli];
  if (!invoker) {
    errors += 1;
    console.error(`skip: unknown cli "${cli}"`);
    continue;
  }
  try {
    await invoker.probe();
  } catch {
    errors += 1;
    console.error(`skip: ${cli} not available on PATH`);
    continue;
  }
  for (const f of fixtures) {
    const expected = [...f.expect].sort().join('+');
    try {
      const { stdout } = await invoker.run(PROMPT(f.prompt));
      const got = normalize(parseVerdict(stdout, names));
      const ok = got === expected;
      if (!ok) mismatches += 1;
      rows.push({ cli, id: f.id, expected, got, ok });
      console.log(`  ${ok ? 'ok  ' : 'MISS'} ${cli} ${f.id}: got="${got}" expected="${expected}"`);
    } catch (error) {
      errors += 1;
      rows.push({ cli, id: f.id, expected, got: `error: ${error.message}`, ok: false });
      console.error(`  ERR  ${cli} ${f.id}: ${error.message}`);
    }
  }
}

console.log(`\ne2e smoke: ${rows.filter((r) => r.ok).length}/${rows.length} ok (${mismatches} mismatch, ${errors} errors)`);
console.log(STRICT ? 'strict: mismatches, invocation errors, and empty runs fail' : 'advisory: use --strict to fail on mismatches, errors, or empty runs');

if (STRICT && (mismatches > 0 || errors > 0 || rows.length === 0)) process.exit(1);
