import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Only older installs used these delimiters. Never emit them.
const begin = '<!-- my-coding-skills:global-rules:start -->';
const end = '<!-- my-coding-skills:global-rules:end -->';
const allowedFilenames = new Set(['AGENTS.md', 'CLAUDE.md']);

const rulesHeading = /^(?:# Agent 工作约定|## (?:1\. 工程与协作原则|2\. 面向用户的输出与表达规范))\s*$/m;
const subagentHeading = /^## (?:3\. )?全局子智能体编排\s*$/m;

// Each plain release contributes its line count and SHA-256 (LF, no final newline).
// Match the entire body so that personal notes after it stay outside the update.
const plainEditions = new Map([
  ['5e50f8fd04f3faeaeecef8921ab68b23b855b22bd531e37d1e1f37186cbb4854', 25],
  ['403846eb6e24c884e2571489b99c70b1a17b3aafd9fadc7dba517f306d193048', 12],
  ['0283f673eabdcaba8ff6ab086f5e6ed01764847a03c6438ac27b9df8ac794149', 18],
  ['e8b108fb0ad5e4c424500de5afa594616b8c4a09b800f3879688d7197951dc7b', 18],
]);

function matchPlainRules(text, template) {
  const start = text.search(/^# Agent 工作约定\r?$/m);
  if (start >= 0) {
    const before = text.slice(0, start);
    const lines = text.slice(start).split('\n');
    // A shorter revision may be an exact prefix of an older one.
    const lengths = new Set([template.split('\n').length, ...plainEditions.values()]);
    for (const count of [...lengths].sort((a, b) => b - a)) {
      if (lines.length < count) continue;
      const body = lines.slice(0, count).join('\n').replace(/\r$/, '');
      const normalized = body.replaceAll('\r\n', '\n');
      if (normalized !== template) {
        const digest = createHash('sha256').update(normalized).digest('hex');
        if (plainEditions.get(digest) !== count) continue;
      }
      const after = text.slice(start + body.length);
      if (rulesHeading.test(before) || rulesHeading.test(after)) {
        throw new Error('duplicate global rules require manual reconciliation before installation');
      }
      const replacement = body.includes('\r\n') ? template.replaceAll('\n', '\r\n') : template;
      return { normalized, next: normalized === template ? text : before + replacement + after };
    }
  }
  if (rulesHeading.test(text)) {
    throw new Error('existing global rules require manual reconciliation before installation');
  }
  return null;
}

function planInstall(directory, filename = 'AGENTS.md') {
  if (!directory) throw new Error('expected destination directory');
  if (!allowedFilenames.has(filename)) throw new Error(`unsupported global rules filename: ${filename}`);
  const destination = path.resolve(directory);
  // Resolve the existing ancestor, including symlinks, before creating anything.
  let ancestor = destination;
  const missing = [];
  while (!fs.existsSync(ancestor)) {
    if (fs.lstatSync(ancestor, { throwIfNoEntry: false })) throw new Error('dangling destination symlink');
    missing.unshift(path.basename(ancestor));
    ancestor = path.dirname(ancestor);
  }
  const physical = path.join(fs.realpathSync(ancestor), ...missing);
  if (!fs.statSync(ancestor).isDirectory() || physical === path.parse(physical).root || path.dirname(physical) === path.parse(physical).root) {
    throw new Error('refusing a filesystem root, system path, or non-directory destination');
  }
  const target = path.join(physical, filename);
  if (filename === 'AGENTS.md') {
    const override = path.join(physical, 'AGENTS.override.md');
    const overrideStat = fs.lstatSync(override, { throwIfNoEntry: false });
    if (overrideStat && (!overrideStat.isFile() || fs.readFileSync(override, 'utf8').trim())) {
      throw new Error(`active or non-regular ${override} would shadow AGENTS.md; reconcile it first`);
    }
  }
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (stat && !stat.isFile()) throw new Error(`refusing a symlink or non-regular ${filename}`);
  const previous = stat ? fs.readFileSync(target, 'utf8') : '';
  const template = fs.readFileSync(path.join(root, 'templates/AGENTS.md'), 'utf8').trimEnd().replaceAll('\r\n', '\n');
  const starts = previous.split(begin).length - 1;
  const ends = previous.split(end).length - 1;
  if (starts !== ends || starts > 1 || (starts && previous.indexOf(end) < previous.indexOf(begin))) {
    throw new Error('malformed or duplicate managed block; refusing to alter existing rules');
  }
  let next;
  if (starts) {
    const before = previous.slice(0, previous.indexOf(begin));
    const managed = previous.slice(previous.indexOf(begin) + begin.length, previous.indexOf(end));
    const after = previous.slice(previous.indexOf(end) + end.length);
    const outside = before + after;
    const plain = matchPlainRules(outside, template);
    const section = subagentHeading.exec(managed);
    if (plain !== null) {
      if (managed.trim().replaceAll('\r\n', '\n') !== plain.normalized) {
        throw new Error('duplicate global rules require manual reconciliation before installation');
      }
      next = plain.next;
    } else if (section) {
      if (subagentHeading.test(outside)) {
        throw new Error(`duplicate subagent sections; reconcile ${filename} first`);
      }
      // Older installers sometimes included user orchestration notes in the block.
      next = `${before}${template}\n\n${managed.slice(section.index).trimEnd()}${after}`;
    } else {
      next = before + template + after;
    }
  } else {
    const separator = previous ? (previous.endsWith('\n') ? '\n' : '\n\n') : '';
    next = matchPlainRules(previous, template)?.next ?? previous + separator + template + '\n';
  }
  return { physical, filename, target, stat, previous, next, template };
}

function applyInstall(plan, dryRun) {
  const { physical, filename, target, stat, previous, next, template } = plan;
  if (next === previous) { console.log(`unchanged ${target}`); return; }
  if (dryRun === '1') {
    console.log(`would ${stat ? 'back up and update' : 'create'} ${target}\n${template}`);
    return;
  }
  fs.mkdirSync(physical, { recursive: true });
  const temporary = path.join(physical, `.${filename}.${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, next, { flag: 'wx', mode: stat ? stat.mode & 0o777 : 0o600 });
    if (stat) fs.chmodSync(temporary, stat.mode & 0o777);
    // Do not overwrite a file changed since the read above.
    const current = fs.lstatSync(target, { throwIfNoEntry: false });
    if (Boolean(current) !== Boolean(stat) || (current && (!current.isFile() || current.ino !== stat.ino || fs.readFileSync(target, 'utf8') !== previous))) {
      throw new Error(`${filename} changed during installation; retry after inspecting it`);
    }
    if (stat) {
      const backup = `${target}.bak.${randomUUID()}`;
      fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
      console.log(`backup ${backup}`);
    }
    fs.renameSync(temporary, target);
    console.log(`installed global rules -> ${target}`);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function main(argv) {
  if (argv[0] === '--batch') {
    const dryRun = argv[1];
    if (!['0', '1'].includes(dryRun)) throw new Error('expected dry-run flag (0 or 1)');
    const rest = argv.slice(2);
    if (rest.length === 0 || rest.length % 2 !== 0) {
      throw new Error('expected pairs of <directory> <filename> after --batch <dryRun>');
    }
    // Validate every destination before writing any target.
    const plans = [];
    const seen = new Set();
    for (let i = 0; i < rest.length; i += 2) {
      const planned = planInstall(rest[i], rest[i + 1]);
      if (seen.has(planned.target)) continue;
      seen.add(planned.target);
      plans.push(planned);
    }
    for (const plan of plans) applyInstall(plan, dryRun);
    return;
  }
  const [directory, dryRun, filename = 'AGENTS.md'] = argv;
  if (!directory || !['0', '1'].includes(dryRun)) throw new Error('expected destination directory and dry-run flag');
  applyInstall(planInstall(directory, filename), dryRun);
}

try { main(process.argv.slice(2)); }
catch (error) { console.error(`install: ${error.message}`); process.exitCode = 1; }
