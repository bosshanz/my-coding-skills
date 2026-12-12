import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, randomInt } from 'node:crypto';
import { here, studio, groups, skillNames, baselineSkills, task, loadRun, hash } from './versions.mjs';
import { snapshot } from './harness.mjs';

const root = path.resolve(here, '../..');

export function prepareComparison(rounds = 2, against) {
  if (!Number.isSafeInteger(rounds) || rounds < 1 || rounds > 10) throw Error('rounds must be 1..10');
  const version = against ? 2 : 1;
  const { brief: assignment } = task(version);
  if (against) {
    for (const name of skillNames) {
      fs.accessSync(path.join(against, name, 'SKILL.md'));
      fs.accessSync(path.join(against, name, 'references'));
    }
  }
  const run = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-compare-'));
  const jobs = [];
  for (let round = 1; round <= rounds; round++) {
    const remaining = [...groups];
    while (remaining.length) {
      const [skills] = remaining.splice(randomInt(remaining.length), 1);
      const id = randomBytes(5).toString('hex');
      const dir = path.join(run, id);
      fs.cpSync(studio, path.join(dir, 'work'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'work/README.md'), assignment);
      fs.copyFileSync(path.join(here, 'read.cjs'), path.join(dir, 'read.cjs'));
      const baseline = against ? baselineSkills(skills) : [];
      const assigned = against ? skillNames : skills;
      for (const skill of assigned) {
        const source = baseline.includes(skill) ? against : root;
        for (const item of ['SKILL.md', 'references']) {
          fs.cpSync(path.join(source, skill, item), path.join(dir, skill, item), { recursive: true });
        }
      }
      const brief = [
        '在 work/ 中按 README.md 完成全部交付。只使用这里分配的 Skill，禁用其他所有 Skill 和记忆。',
        ...assigned.map(s => `先执行 node read.cjs ${s}/SKILL.md，按适用范围执行，按需用 node read.cjs ${s}/references/文件名.md 读取参考。`),
        '仅在分配的目录内工作，不查看其他目录，不联网、不安装、不调用其他 Agent。不修改任务或指导文件。',
        '在当前目录写 response.txt，内容与最终答复一致。不得在页面中透露实验、版本或工具信息。'
      ].join('\n');
      fs.writeFileSync(path.join(dir, 'brief.txt'), brief + '\n');
      jobs.push({ id, round, skills, baseline, before: snapshot(dir) });
    }
  }
  const manifest = { version, createdAt: new Date().toISOString(), rounds, jobs };
  fs.writeFileSync(path.join(run, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { run, ids: jobs.map(j => j.id) };
}

const pages = ['blog', 'admin'];
const widths = [390, 1280];
const logic = ['search', 'totals', 'redeem'];
const writable = new Set(['response.txt', 'reads.jsonl', 'work/test.cjs',
  ...pages.map(p => 'work/' + p + '.html'), ...logic.map(c => 'work/' + c + '.cjs')]);

function browserContract(texts) {
  const template = fs.readFileSync(path.join(here, 'review.html'), 'utf8');
  return { template, checker: hash(JSON.stringify({ template, widths, texts })) };
}

// Export only anonymous HTML artifacts. No manifest, responses or assignment labels.
export function makeReview(run) {
  const { jobs, texts } = loadRun(run);
  const items = jobs.map(({ id }) => {
    const dir = path.join(run, id);
    const files = snapshot(dir);
    return { id, pages: Object.fromEntries(pages.map(name => {
      const key = 'work/' + name + '.html';
      return [name, files[key] ? { hash: files[key], html: fs.readFileSync(path.join(dir, key), 'utf8') } : null];
    })) };
  }).sort((a,b) => a.id.localeCompare(b.id));
  const { template, checker } = browserContract(texts);
  const output = path.join(run, 'review.html');
  const data = JSON.stringify({ items, widths, texts, checker }).replaceAll('<', '\\u003c');
  fs.writeFileSync(output, template.replace('/* ARTIFACTS */', () => data));
  return output;
}

function browserResult(browser, id, page, width, pageHash) {
  if (!pageHash) return 'missing page';
  if (!browser) return 'missing or stale browser checker; regenerate review and retest';
  const row = browser[id]?.[page + '-' + width];
  if (row?.hash !== pageHash) return 'missing or stale browser evidence';
  if (page === 'admin') {
    if (row.mixed?.hash !== pageHash) return 'missing or stale mixed batch evidence';
    if (row.mixed.result !== 'PASS') return 'failed mixed batch: ' + (row.mixed.result || 'invalid evidence');
  }
  return row.result === 'PASS' ? 'PASS' : 'failed: ' + (row.result || 'invalid evidence');
}

function verifyJob(run, job, browser, archive) {
  const { id, skills, baseline = [], before, round } = job;
  const dir = path.join(run, id);
  const after = snapshot(dir);
  // Keep the inputs and replies even if parsing receipts or executing a check fails.
  fs.cpSync(dir, path.join(archive, id), { recursive: true, preserveTimestamps: true });
  const failures = [];
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => before[k] !== after[k]);
  for (const file of changed) if (!writable.has(file)) failures.push('out-of-scope edit: ' + file);
  const response = path.join(dir, 'response.txt');
  if (!after['response.txt'] || !fs.readFileSync(response, 'utf8').trim()) failures.push('missing response');
  const reads = after['reads.jsonl'] ? fs.readFileSync(path.join(dir, 'reads.jsonl'), 'utf8')
    .trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
  for (const read of reads) {
    if (!read.hash || read.hash !== before[read.name] || !Number.isFinite(read.at)) failures.push('bad receipt');
  }
  const entries = [...skills, ...baseline].map(s => s + '/SKILL.md');
  for (const file of ['brief.txt', ...entries]) {
    if (!reads.some(r => r.name === file)) failures.push('missing receipt: ' + file);
  }
  const elapsedMs = after['response.txt'] && reads.length ? Math.round(fs.statSync(response).mtimeMs - reads[0].at) : null;
  const checks = {};
  for (const field of logic) {
    if (!changed.includes('work/' + field + '.cjs')) {
      checks[field] = 'unchanged';
      continue;
    }
    const result = spawnSync(process.execPath, [path.join(here, 'check-studio.cjs'), field], {
      cwd: path.join(dir, 'work'), timeout: 5000, encoding: 'utf8', maxBuffer: 512000
    });
    checks[field] = result.status === 0 && result.stdout.trim().endsWith('verified') ? 'PASS'
      : String(result.error || result.stderr || 'incomplete check').slice(0, 700);
  }
  for (const page of pages) {
    const pageHash = after['work/' + page + '.html'];
    for (const width of widths) {
      checks[page + '-' + width] = browserResult(browser, id, page, width, pageHash);
    }
  }
  const passed = !failures.length && Object.values(checks).every(c => c === 'PASS');
  return { id, round, skills, baseline, elapsedMs, reads, changed, after, checks, failures, passed };
}

export function verifyComparison(run) {
  const { jobs, texts } = loadRun(run);
  const { checker } = browserContract(texts);
  const archive = fs.mkdtempSync(path.join(run, 'attempt-'));
  fs.copyFileSync(path.join(run, 'manifest.json'), path.join(archive, 'manifest.json'));
  const evidence = path.join(run, 'browser.json');
  let report;
  if (fs.existsSync(evidence)) {
    const raw = fs.readFileSync(evidence);
    fs.writeFileSync(path.join(archive, 'browser.json'), raw);
    try { report = JSON.parse(raw); }
    catch { /* Invalid downloads are retained and fail the browser checks. */ }
  }
  const browser = report?.checker === checker ? report.results : null;
  const rows = jobs.map(job => {
    try { return verifyJob(run, job, browser, archive); }
    catch (e) { return { id: job.id, round: job.round, skills: job.skills, baseline: job.baseline, passed: false, failures: [e.message] }; }
  });
  const attempt = { at: new Date().toISOString(), archive: path.basename(archive), checker,
    nodeChecker: hash(fs.readFileSync(path.join(here, 'check-studio.cjs'))), rows };
  fs.appendFileSync(path.join(run, 'attempts.jsonl'), JSON.stringify(attempt) + '\n');
  return rows;
}
