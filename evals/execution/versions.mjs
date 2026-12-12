import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { snapshot } from './harness.mjs';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const studio = path.join(here, 'studio');
export const hash = text => createHash('sha256').update(text).digest('hex');
export const skillNames = ['eng', 'design'];

// In each cell the selected skills come from the working tree. The rest are
// absent in the original experiment or supplied by a frozen baseline.
export const groups = [[], ['eng'], ['design'], skillNames];
export const baselineSkills = skills => skillNames.filter(name => !skills.includes(name));

const original = fs.readFileSync(path.join(studio, 'README.md'), 'utf8');
const article = /^   - (\d+) (.+?)｜(.+)$/gm;
const secondSet = [
  '再等等｜名单上有九个人。校样改了三次，最后那一行始终空着。她说，还有一个人没回信。',
  '照旧｜他要的还是去年的那份。我找出旧稿，他看了一会儿，把自己的名字往后挪了一位。',
  '少一份｜电话里说少印一份。我问要不要改总数。那头停了一会儿，说，先别改。'
];

export function task(version) {
  const paired = version === 2;
  const brief = paired ? original.replace(article, (_, n) => '   - ' + n + ' ' + secondSet[n - 1]) : original;
  const texts = [...brief.matchAll(article)].map(m => m[3]);
  if (texts.length !== 3) throw Error('expected three studio articles');
  return { brief, texts };
}

export function loadRun(run) {
  const { version, jobs, rounds } = JSON.parse(fs.readFileSync(path.join(run, 'manifest.json'), 'utf8'));
  if (![1, 2].includes(version) || !Number.isInteger(rounds) || rounds < 1 || rounds > 10 ||
      !Array.isArray(jobs) || jobs.length !== rounds * groups.length ||
      jobs.some(j => !j || typeof j.id !== 'string' || !/^[a-f0-9]{10}$/.test(j.id) || !j.before) ||
      new Set(jobs.map(j => j.id)).size !== jobs.length) {
    throw Error('invalid comparison manifest');
  }
  const { brief, texts } = task(version);
  const input = { ...snapshot(studio), 'README.md': hash(brief) };
  const materials = new Map();
  for (let round = 1; round <= rounds; round++) {
    for (const skills of groups) {
      const job = jobs.find(j => j.round === round && JSON.stringify(j.skills) === JSON.stringify(skills));
      const baseline = version === 2 ? baselineSkills(skills) : [];
      if (!job || JSON.stringify(job.baseline ?? []) !== JSON.stringify(baseline) ||
          Object.keys(input).some(f => job.before['work/' + f] !== input[f])) {
        throw Error('incomplete block or changed studio fixture');
      }
      for (const name of skillNames) {
        const files = Object.keys(job.before).filter(f => f.startsWith(name + '/')).sort();
        if (!skills.includes(name) && !baseline.includes(name)) {
          if (files.length) throw Error('unexpected skill in assignment');
          continue;
        }
        const key = (baseline.includes(name) ? 'baseline/' : 'candidate/') + name;
        const hashes = JSON.stringify(files.map(f => [f, job.before[f]]));
        if (!job.before[name + '/SKILL.md'] || (materials.has(key) && materials.get(key) !== hashes)) {
          throw Error('inconsistent skill materials');
        }
        materials.set(key, hashes);
      }
    }
  }
  return { jobs, texts, version };
}
