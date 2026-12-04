import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const begin = '<!-- my-coding-skills:global-rules:start -->';
const end = '<!-- my-coding-skills:global-rules:end -->';
const allowedFilenames = new Set(['AGENTS.md', 'CLAUDE.md']);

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
  const template = fs.readFileSync(path.join(root, 'templates/AGENTS.md'), 'utf8').trimEnd();
  const block = `${begin}\n${template}\n${end}`;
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
    const outsideIndex = outside.indexOf(template);
    const outsideExact = outsideIndex !== -1 && (outsideIndex === 0 || outside[outsideIndex - 1] === '\n') &&
      (outsideIndex + template.length === outside.length || outside[outsideIndex + template.length] === '\n');
    const outsideRules = /^(?:# Agent 工作约定|## (?:1\. 工程与协作原则|2\. 面向用户的输出与表达规范))\s*$/m.test(outside);
    const section = /^## (?:3\. )?全局子智能体编排\s*$/m.exec(managed);
    if (outsideRules) {
      const remainder = outside.slice(0, outsideIndex) + outside.slice(outsideIndex + template.length);
      if (managed.trim() !== template || !outsideExact || outside.indexOf(template, outsideIndex + 1) !== -1 ||
          /^(?:# Agent 工作约定|## (?:1\. 工程与协作原则|2\. 面向用户的输出与表达规范))\s*$/m.test(remainder)) {
        throw new Error('duplicate global rules require manual reconciliation before installation');
      }
      next = outside.slice(0, outsideIndex) + block + outside.slice(outsideIndex + template.length);
    } else if (section) {
      if (/^## (?:3\. )?全局子智能体编排\s*$/m.test(before + after)) {
        throw new Error(`duplicate subagent sections; reconcile ${filename} first`);
      }
      // A previous installation may have placed the section in this block.
      // Move it outside before replacing the template, preserving its contents.
      next = `${before}${block}\n\n${managed.slice(section.index).trimEnd()}${after}`;
    } else {
      next = before + block + after;
    }
  } else {
    const index = previous.indexOf(template);
    const exact = index !== -1 && (index === 0 || previous[index - 1] === '\n') &&
      (index + template.length === previous.length || previous[index + template.length] === '\n');
    if (exact && previous.indexOf(template, index + 1) === -1) {
      const rest = previous.slice(0, index) + previous.slice(index + template.length);
      if (/^(?:# Agent 工作约定|## (?:1\. 工程与协作原则|2\. 面向用户的输出与表达规范))\s*$/m.test(rest)) {
        throw new Error('duplicate global rules require manual reconciliation before installation');
      }
      next = previous.slice(0, index) + block + previous.slice(index + template.length);
    } else if (exact || /^(?:# Agent 工作约定|## (?:1\. 工程与协作原则|2\. 面向用户的输出与表达规范))\s*$/m.test(previous)) {
      throw new Error('existing global rules require manual reconciliation before installation');
    } else {
      next = previous + (previous ? (previous.endsWith('\n') ? '\n' : '\n\n') : '') + block + '\n';
    }
  }
  return { physical, filename, target, stat, previous, next, block };
}

function applyInstall(plan, dryRun) {
  const { physical, filename, target, stat, previous, next, block } = plan;
  if (next === previous) { console.log(`unchanged ${target}`); return; }
  if (dryRun === '1') {
    console.log(`would ${stat ? 'back up and update' : 'create'} ${target}\n${block}`);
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
