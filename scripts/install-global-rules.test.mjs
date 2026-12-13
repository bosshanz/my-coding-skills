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
  const preview = run(dir, '--dry-run');
  assert.equal(preview.status, 0);
  assert.ok(preview.stdout.endsWith(`\n${template}\n`));
  assert.doesNotMatch(preview.stdout, /my-coding-skills:global-rules/);
  assert.equal(fs.existsSync(dir), false);
  assert.equal(run(dir).status, 0);
  const file = path.join(dir, 'AGENTS.md');
  assert.equal(fs.readFileSync(file, 'utf8'), `${template}\n`);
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

test('legacy markers are removed on update, keeping prefix and suffix', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  fs.writeFileSync(file, `before\n${begin}\nold rules\n${end}\nafter\n`);
  assert.equal(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), `before\n${template}\nafter\n`);
  assert.match(run(dir).stdout, /unchanged/);
});

test('leaves plain rules untouched and refuses conflicting unmarked rules', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  for (const prior of [template, `${template}\n\n${legacySubagentSection}\n`, template.replaceAll('\n', '\r\n')]) {
    fs.writeFileSync(file, prior);
    assert.match(run(dir).stdout, /unchanged/);
    assert.equal(fs.readFileSync(file, 'utf8'), prior);
    assert.deepEqual(fs.readdirSync(dir), ['AGENTS.md']);
  }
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

test('keeps the legacy subagent section after the plain template', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  const extra = '\n\n### 用户补充\n保留内容';
  fs.writeFileSync(file, `${begin}\nold rules\n\n${legacySubagentSection}${extra}\n${end}\n`);
  assert.equal(run(dir).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), `${template}\n\n${legacySubagentSection}${extra}\n`);
  assert.match(run(dir).stdout, /unchanged/);
});

test('a later release upgrades a known plain template but never overwrites local edits', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  const script = path.join(dir, 'scripts/install-global-rules.mjs');
  fs.mkdirSync(path.dirname(script));
  fs.copyFileSync(path.join(root, 'scripts/install-global-rules.mjs'), script);
  fs.mkdirSync(path.join(dir, 'templates'));
  const upgrade = () => spawnSync(process.execPath, [script, dir, '0'], { encoding: 'utf8' });
  const original = `# Personal notes\n\n${template}\n\nKeep this footer.\n`;
  for (const newer of [template + '\n新增规则', template.slice(0, template.lastIndexOf('\n'))]) {
    fs.writeFileSync(path.join(dir, 'templates/AGENTS.md'), newer + '\n');
    for (const eol of ['\n', '\r\n']) {
      fs.writeFileSync(file, original.replaceAll('\n', eol));
      const result = upgrade();
      assert.equal(result.status, 0, result.stderr);
      assert.equal(fs.readFileSync(file, 'utf8'), original.replace(template, newer).replaceAll('\n', eol));
      assert.match(upgrade().stdout, /unchanged/);
    }
    const duplicate = `${original}${begin}\n${template}\n${end}\n`;
    fs.writeFileSync(file, duplicate);
    assert.equal(upgrade().status, 0);
    assert.equal(fs.readFileSync(file, 'utf8'), original.replace(template, newer) + '\n');
    const divergent = `${original}${begin}\n${newer}\n${end}\n`;
    fs.writeFileSync(file, divergent);
    assert.notEqual(upgrade().status, 0);
    assert.equal(fs.readFileSync(file, 'utf8'), divergent);
  }
  const edited = original.replace('# Agent 工作约定\n', '# Agent 工作约定\n本地修改\n');
  fs.writeFileSync(file, edited);
  assert.notEqual(upgrade().status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), edited);
});

test('reconciles exact existing duplicates and rejects divergent copies', t => {
  const dir = workspace(t);
  const file = path.join(dir, 'AGENTS.md');
  fs.writeFileSync(file, `${template}\n\n${legacySubagentSection}\n\n${begin}\n${template}\n${end}\n`);
  assert.equal(run(dir).status, 0);
  const result = fs.readFileSync(file, 'utf8');
  assert.doesNotMatch(result, /my-coding-skills:global-rules/);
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
    `# Personal Claude notes\n\n${template}\n`,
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
  const expected = `${template}\n`;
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

test('batch migration backs up legacy files and leaves manually unwrapped rules untouched', t => {
  const home = workspace(t);
  const env = { ...process.env, HOME: home };
  delete env.CODEX_HOME;
  const codex = path.join(home, '.codex/AGENTS.md');
  const marked = [path.join(home, '.gemini/AGENTS.md'), path.join(home, '.claude/CLAUDE.md')];
  const legacy = `${begin}\n${template}\n${end}\n`;
  for (const file of [codex, ...marked]) fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(codex, template);
  for (const file of marked) fs.writeFileSync(file, legacy);
  const preview = runWithEnv(env, '--target', 'all', '--dry-run');
  assert.equal(preview.status, 0);
  assert.doesNotMatch(preview.stdout, /my-coding-skills:global-rules/);
  for (const file of marked) assert.equal(fs.readFileSync(file, 'utf8'), legacy);
  assert.equal(runWithEnv(env, '--target', 'all').status, 0);
  assert.equal(fs.readFileSync(codex, 'utf8'), template);
  assert.deepEqual(fs.readdirSync(path.dirname(codex)), ['AGENTS.md']);
  for (const file of marked) {
    assert.equal(fs.readFileSync(file, 'utf8'), template + '\n');
    const dir = path.dirname(file);
    const backups = fs.readdirSync(dir).filter(name => name.startsWith(path.basename(file) + '.bak.'));
    assert.equal(backups.length, 1);
    assert.equal(fs.readFileSync(path.join(dir, backups[0]), 'utf8'), legacy);
  }
  assert.equal(runWithEnv(env, '--target', 'all').stdout.match(/^unchanged /gm)?.length, 3);
});
