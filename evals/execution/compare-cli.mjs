import path from 'node:path';
import { parseArgs } from 'node:util';
import { prepareComparison, makeReview, verifyComparison } from './compare.mjs';

const { values, positionals } = parseArgs({
  options: { prepare: { type: 'boolean' }, against: { type: 'string' },
    review: { type: 'string' }, verify: { type: 'string' } },
  allowPositionals: true,
});
const { prepare, against, review, verify } = values;
if ([prepare, review, verify].filter(Boolean).length !== 1 ||
    (prepare ? positionals.length > 1 || against === '' : positionals.length || against !== undefined)) {
  console.error('Usage: --prepare [rounds] [--against <baseline-dir>] | --review <run> | --verify <run>');
  process.exitCode = 2;
} else if (prepare) {
  const { run, ids } = prepareComparison(Number(positionals[0] ?? 2), against);
  console.log(run);
  for (const id of ids) console.log(`cd "${path.join(run, id)}" && node read.cjs`);
} else if (review) {
  console.log(makeReview(path.resolve(review)));
} else {
  const rows = verifyComparison(path.resolve(verify));
  for (const { id, round, skills, baseline, checks, passed, failures } of rows) {
    const labels = [...skills, ...(baseline ?? []).map(s => s + '@baseline')];
    console.log(round, id, labels.join('+') || 'none', passed ? 'checks passed' : 'incomplete or failed', failures, checks);
  }
  if (!rows.every(row => row.passed)) process.exitCode = 1;
}
