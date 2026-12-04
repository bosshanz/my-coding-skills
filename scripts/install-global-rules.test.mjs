import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const template = fs.readFileSync(path.join(root, 'templates/AGENTS.md'), 'utf8').trimEnd();
const begin = '<!-- my-coding-skills:global-rules:start -->';
const end = '<!-- my-coding-skills:global-rules:end -->';
const legacySubagentSection = '## 3. 全局子智能体编排\n\n- 既有用户编排规则';
function workspace(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'global-rules-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function run(dir, ...args) {
  return spawnSync('bash', [path.join(root, 'install.sh'), '--global-rules', '--dest', dir, ...args], { encoding: 'utf8' });
}
function runWithEnv(env, ...args) {
  return spawnSync('bash', [path.join(root, 'install.sh'), '--global-rules', ...args], { encoding: 'utf8', env });
}

test('dry run creates no directory; install uses template and repeat is a no-op', t => {
  const dir = path.join(workspace(t), 'new profile');
  assert.equal(run(dir, '--dry-run').status, 0);
  assert.equal(fs.existsSync(dir), false);
  assert.equal(run(dir).status, 0);
  const file = path.join(dir, 'AGENTS.md');
  assert.equal(fs.readFileSync(file, 'utf8'), `${begin}\n${template}\n${end}\n`);
  const before = fs.statSync(file);
  assert.match(run(dir).stdout, /unchanged/);
  assert.equal(fs.statSync(file).mtimeMs, before.mtimeMs);
  assert.deepEqual(fs.readdirSync(dir), ['AGENTS.md']);
});

test('existing text and permissions survive; backup contains exact prior bytes', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  const prior = '# Personal rules\r\n保留已有约定';
  fs.writeFileSync(file, prior, { mode: 0o640 });
  assert.equal(run(dir).status, 0);
  assert.ok(fs.readFileSync(file, 'utf8').startsWith(prior + '\n\n'));
  const backups = fs.readdirSync(dir).filter(name => name.startsWith('AGENTS.md.bak.'));
  assert.equal(backups.length, 1);
  assert.equal(fs.readFileSync(path.join(dir, backups[0]), 'utf8'), prior);
  assert.equal(fs.statSync(file).mode & 0o777, 0o640);
});

test('update replaces only the managed block, keeping prefix and suffix', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  fs.writeFileSync(file, `before\n${begin}\nold rules\n${end}\nafter\n`);
  assert.equal(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), `before\n${begin}\n${template}\n${end}\nafter\n`);
});

test('adopts an exact unmarked template and refuses conflicting unmarked rules', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  fs.writeFileSync(file, `${template}\n\n${legacySubagentSection}\n`);
  assert.equal(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), `${begin}\n${template}\n${end}\n\n${legacySubagentSection}\n`);
  const custom = '## 1. 工程与协作原则\n\n自己的规则\n';
  fs.writeFileSync(file, custom);
  assert.notEqual(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), custom);
  const old = '# Agent 工作约定\n\n旧的自定义规则\n';
  fs.writeFileSync(file, old);
  assert.notEqual(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), old);
  const duplicate = `${template}\n\n# Agent 工作约定\n\n另一份规则\n`;
  fs.writeFileSync(file, duplicate);
  assert.notEqual(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), duplicate);
});

test('moves an existing subagent section out of the managed block', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  const extra = '\n\n### 用户补充\n保留内容';
  fs.writeFileSync(file, `${begin}\nold rules\n\n${legacySubagentSection}${extra}\n${end}\n`);
  assert.equal(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), `${begin}\n${template}\n${end}\n\n${legacySubagentSection}${extra}\n`);
  assert.match(run(dir).stdout, /unchanged/);
});

test('reconciles exact existing duplicates and rejects divergent copies', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  fs.writeFileSync(file, `${template}\n\n${legacySubagentSection}\n\n${begin}\n${template}\n${end}\n`);
  assert.equal(run(dir).status, 0);
  const result = fs.readFileSync(file, 'utf8');
  assert.equal(result.split('## 1. 工程与协作原则').length - 1, 1);
  assert.equal(result.split('## 3. 全局子智能体编排').length - 1, 1);
  assert.match(run(dir).stdout, /unchanged/);
  const divergent = `${template}\n\n${begin}\nchanged managed rules\n${end}\n`;
  fs.writeFileSync(file, divergent);
  assert.notEqual(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), divergent);
});

test('malformed blocks and overrides fail without changing rules or creating backups', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  for (const prior of [begin, end, `${end}\n${begin}`, `${begin}\n${end}\n${begin}\n${end}`]) {
    fs.writeFileSync(file, prior);
    assert.notEqual(run(dir).status, 0);
    assert.equal(fs.readFileSync(file, 'utf8'), prior);
    assert.deepEqual(fs.readdirSync(dir), ['AGENTS.md']);
  }
  fs.writeFileSync(file, 'personal');
  fs.writeFileSync(path.join(dir, 'AGENTS.override.md'), 'active override');
  assert.notEqual(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), 'personal');
  assert.equal(fs.readdirSync(dir).length, 2);
});

test('symlink destinations, protected roots and mixed modes cannot overwrite content', t => {
  const dir = workspace(t);
  const external = path.join(dir, 'outside.md');
  fs.writeFileSync(external, 'untouched');
  fs.symlinkSync(external, path.join(dir, 'AGENTS.md'));
  assert.notEqual(run(dir).status, 0);
  assert.equal(fs.readFileSync(external, 'utf8'), 'untouched');
  const link = path.join(dir, 'root-link');
  fs.symlinkSync('/', link);
  for (const target of ['/', '/usr', link, path.join(link, 'usr')]) {
    assert.notEqual(run(target, '--dry-run').status, 0);
  }
  for (const args of [['dev'], ['--force'], ['--target', 'all'], ['--target', 'agents'], ['--target', 'opencode'], ['--target', 'antigravity-cli'], ['--target', 'gemini']]) {
    assert.notEqual(run(dir, ...args).status, 0);
  }
});

test('supports claude, antigravity, and all targets with idempotency and fail-fast validation', t => {
  const home = workspace(t);
  const env = { ...process.env, HOME: home };
  delete env.CODEX_HOME;

  // Individual claude target with --dest writes CLAUDE.md and preserves custom prefix.
  const customClaudeDir = path.join(home, 'custom-claude');
  fs.mkdirSync(customClaudeDir, { recursive: true });
  const customClaudeFile = path.join(customClaudeDir, 'CLAUDE.md');
  fs.writeFileSync(customClaudeFile, '# Personal Claude notes\n');
  assert.equal(run(customClaudeDir, '--target', 'claude').status, 0);
  assert.equal(
    fs.readFileSync(customClaudeFile, 'utf8'),
    `# Personal Claude notes\n\n${begin}\n${template}\n${end}\n`,
  );
  assert.match(run(customClaudeDir, '--target', 'claude').stdout, /unchanged/);

  // Fail-fast: if one target in --target all has conflicting unmarked rules, nothing is written.
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  const conflictingClaude = path.join(home, '.claude', 'CLAUDE.md');
  fs.writeFileSync(conflictingClaude, '# Agent 工作约定\n\n旧版未托管规则\n');
  const blocked = runWithEnv(env, '--target', 'all');
  assert.notEqual(blocked.status, 0);
  assert.equal(fs.existsSync(path.join(home, '.codex', 'AGENTS.md')), false);
  assert.equal(fs.existsSync(path.join(home, '.gemini', 'AGENTS.md')), false);
  assert.equal(fs.readFileSync(conflictingClaude, 'utf8'), '# Agent 工作约定\n\n旧版未托管规则\n');

  // Remove conflict and run --target all: installs codex, antigravity, and claude together.
  fs.rmSync(conflictingClaude);
  assert.equal(runWithEnv(env, '--target', 'all', '--dry-run').status, 0);
  assert.equal(fs.existsSync(path.join(home, '.codex', 'AGENTS.md')), false);
  assert.equal(runWithEnv(env, '--target', 'all').status, 0);
  const expected = `${begin}\n${template}\n${end}\n`;
  for (const targetFile of [
    path.join(home, '.codex', 'AGENTS.md'),
    path.join(home, '.gemini', 'AGENTS.md'),
    path.join(home, '.claude', 'CLAUDE.md'),
  ]) {
    assert.equal(fs.readFileSync(targetFile, 'utf8'), expected);
  }
  const repeat = runWithEnv(env, '--target', 'all');
  assert.equal(repeat.status, 0);
  assert.equal(repeat.stdout.match(/^unchanged /gm)?.length, 3);

  // Individual antigravity target also works standalone.
  const agyHome = workspace(t);
  const agyEnv = { ...process.env, HOME: agyHome };
  delete agyEnv.CODEX_HOME;
  assert.equal(runWithEnv(agyEnv, '--target', 'antigravity').status, 0);
  assert.equal(fs.readFileSync(path.join(agyHome, '.gemini', 'AGENTS.md'), 'utf8'), expected);
  assert.equal(fs.existsSync(path.join(agyHome, '.codex', 'AGENTS.md')), false);
});
