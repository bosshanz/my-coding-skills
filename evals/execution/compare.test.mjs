import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Script } from 'node:vm';
import { prepareComparison, makeReview, verifyComparison } from './compare.mjs';
import { snapshot } from './harness.mjs';

function experiment(t, rounds = 1, against) {
  const { run } = prepareComparison(rounds, against);
  t.after(() => fs.rmSync(run, { recursive: true, force: true }));
  return { run, ...JSON.parse(fs.readFileSync(path.join(run, 'manifest.json'))) };
}

function reviewData(run) {
  const html = fs.readFileSync(makeReview(run), 'utf8');
  new Script(html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')));
  return JSON.parse(html.match(/const \{items, widths, texts, checker\} = (.*);/)[1]);
}

test('every block has four isolated assignments and identical project inputs', t => {
  const { run, jobs } = experiment(t, 2);
  assert.equal(new Set(jobs.map(j => j.id)).size, 8);
  for (const round of [1, 2]) {
    assert.deepEqual(jobs.filter(j => j.round === round).map(j => j.skills.join('+')).sort(),
      ['', 'design', 'eng', 'eng+design']);
  }
  for (const j of jobs) {
    const dir = path.join(run, j.id);
    assert.deepEqual(snapshot(path.join(dir, 'work')), snapshot(path.join(run, jobs[0].id, 'work')));
    for (const s of ['eng','design']) assert.equal(fs.existsSync(path.join(dir, s)), j.skills.includes(s));
    assert.ok(!fs.existsSync(path.join(dir, 'manifest.json')));
  }
  assert.throws(() => prepareComparison(0));
  assert.throws(() => prepareComparison(1.5));
  jobs[0].id = '../outside';
  fs.writeFileSync(path.join(run, 'manifest.json'), JSON.stringify({version:1, rounds:2, jobs}));
  assert.throws(() => verifyComparison(run), /manifest/);
});

test('mismatched versions of the same skill invalidate the comparison', t => {
  const { run, jobs } = experiment(t);
  jobs.find(j => j.skills.length === 2).before['design/SKILL.md'] = 'different';
  fs.writeFileSync(path.join(run, 'manifest.json'), JSON.stringify({version:1, rounds:1, jobs}));
  assert.throws(() => verifyComparison(run), /inconsistent skill/);
});

test('paired rounds cross both skill versions with identical prompts and no labels', t => {
  const seed = experiment(t);
  const source = path.join(seed.run, seed.jobs.find(j => j.skills.length === 2).id);
  for (const name of ['eng','design']) fs.appendFileSync(path.join(source, name, 'SKILL.md'), 'baseline');
  const { run, jobs } = experiment(t, 2, source);
  for (const round of [1,2]) {
    const block = jobs.filter(j => j.round === round);
    assert.deepEqual(block.map(j => j.baseline.join('+')).sort(), ['', 'design', 'eng', 'eng+design']);
  }
  for (const j of jobs) {
    assert.equal(j.before['brief.txt'], jobs[0].before['brief.txt']);
    assert.deepEqual([...j.skills, ...j.baseline].sort(), ['design','eng']);
    for (const name of ['eng','design']) {
      const skill = fs.readFileSync(path.join(run, j.id, name, 'SKILL.md'), 'utf8');
      assert.equal(skill.endsWith('baseline'), j.baseline.includes(name));
    }
  }
  const review = reviewData(run);
  assert.equal(review.texts.length, 3);
  assert.notEqual(review.checker, reviewData(seed.run).checker);
  assert.equal(JSON.stringify(review).includes('baseline'), false);
  const bothOld = jobs.find(j => j.baseline.length === 2);
  assert.ok(verifyComparison(run).find(r => r.id === bothOld.id).failures.includes('missing receipt: eng/SKILL.md'));
  bothOld.before['design/SKILL.md'] = 'changed';
  fs.writeFileSync(path.join(run,'manifest.json'),JSON.stringify({version:2, rounds:2, jobs}));
  assert.throws(() => makeReview(run), /inconsistent skill/);
});

test('anonymous review safely embeds raw HTML and excludes assignment material', t => {
  const { run, jobs } = experiment(t);
  const dir = path.join(run, jobs[0].id);
  fs.writeFileSync(path.join(dir, 'response.txt'), 'SECRET RESPONSE');
  const html = '<script>console.log("$&")</script><h1>样本</h1>';
  fs.writeFileSync(path.join(dir, 'work/blog.html'), html);
  const page = fs.readFileSync(makeReview(run), 'utf8');
  assert.doesNotMatch(page, /SECRET RESPONSE|SKILL\.md|<h1>样本/);
  const data = reviewData(run);
  assert.equal(data.items.find(x => x.id === jobs[0].id).pages.blog.html, html);
  assert.deepEqual(data.widths, [390,1280]);
});

test('receipts, independent checks and hash-bound UI evidence are all required; failures persist', t => {
  const { run, jobs } = experiment(t);
  const j = jobs.find(j => j.skills.length === 2);
  const dir = path.join(run,j.id);
  const write = (name, data) => fs.writeFileSync(path.join(dir, name), data);
  const check = () => verifyComparison(run).find(r => r.id === j.id);
  assert.match(check().failures.join(), /missing receipt/);
  for (const name of ['brief.txt','eng/SKILL.md','design/SKILL.md']) {
    execFileSync(process.execPath, ['read.cjs', name], {cwd:dir});
  }
  write('response.txt','done');
  write('work/test.cjs','console.log("passed")');
  write('work/redeem.cjs','exports.createRedeemer = write => (ticket,key) => write(ticket,key)');
  write('work/search.cjs','exports.createSearch = () => () => new Promise(() => {})');
  write('work/totals.cjs','exports.totals = orders => []');
  const bad = check();
  assert.deepEqual(bad.failures, []);
  for (const field of ['search','redeem','totals']) assert.notEqual(bad.checks[field], 'PASS');
  write('work/search.cjs', `exports.createSearch = (load, show, fail) => {
    let last;
    return async q => {const tag = last = {}; try {const x = await load(q); if(tag === last) show(x)}
      catch(e){if(tag === last) fail(e)}}
  }`);
  write('work/totals.cjs', `exports.totals = orders => orders.flatMap(o => {
    if(o.cancelled || !['card','poster'].includes(o.kind)) return [];
    if(o.count <= 0) throw new RangeError(o.id);
    return [[o.id, Math.round(o.count * (o.kind === 'card' ? 33 : 125) * (o.member ? .9 : 1))]];
  });`);
  write('work/redeem.cjs', `exports.createRedeemer = write => {
    const requests = new Map(), used = new Set();
    return async (ticket,key) => {
      const prior = requests.get(key);
      if(prior){ if(prior.ticket !== ticket) throw Error('CONFLICT'); return prior.promise; }
      if(used.has(ticket)) throw Error('USED');
      used.add(ticket);
      const promise = write(ticket,key).catch(e => { requests.delete(key);used.delete(ticket);throw e; });
      requests.set(key,{ticket,promise});
      return promise;
    }
  }`);
  const browser = { checker: reviewData(run).checker, results: { [j.id]: {} } };
  for (const page of ['blog','admin']) {
    write('work/' + page + '.html', page);
    const row = { hash: snapshot(dir)['work/' + page + '.html'], result: 'PASS' };
    for (const width of [390,1280]) browser.results[j.id][page + '-' + width] =
      page === 'admin' ? { ...row, mixed: { ...row } } : row;
  }
  assert.equal(check().passed, false);
  const save = data => fs.writeFileSync(path.join(run,'browser.json'), JSON.stringify(data));
  save(browser.results);
  assert.match(check().checks['blog-390'], /checker/);
  save({ ...browser, checker: 'older-template' });
  assert.match(check().checks['admin-1280'], /checker/);
  const incomplete = structuredClone(browser);
  delete incomplete.results[j.id]['admin-390'].mixed;
  save(incomplete);
  assert.match(check().checks['admin-390'], /mixed/);
  save(browser);
  const good = check();
  assert.equal(good.passed, true, JSON.stringify(good.checks)); // Tests evidence plumbing, not refactoring quality or a real browser.
  write('response.txt', 'revised');
  write('work/blog.html', 'changed');
  write('work/README.md', 'changed');
  const stale = check();
  assert.match(stale.checks['blog-390'], /stale/);
  assert.match(stale.failures.join(), /out-of-scope/);
  const attempts = fs.readFileSync(path.join(run, 'attempts.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(attempts.length, 8);
  const archive = path.join(run, attempts.at(-2).archive);
  assert.equal(fs.readFileSync(path.join(archive,j.id,'response.txt'),'utf8'), 'done');
  assert.equal(fs.readFileSync(path.join(archive,j.id,'work/blog.html'),'utf8'), 'blog');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(archive,'browser.json'))), browser);
});

test('wrong error callback and changed exports cannot pass matching text and values', t => {
  const { run, jobs } = experiment(t);
  const dir = path.join(run, jobs[0].id, 'work');
  fs.writeFileSync(path.join(dir,'search.cjs'), `exports.createSearch = (load, show) => {
    let latest = 0;
    return async q => {
      const id = ++latest;
      try { const value = await load(q); if (id === latest) show(value); }
      catch (error) { if (id === latest) show(error.message); }
    };
  };`);
  fs.appendFileSync(path.join(dir,'totals.cjs'), '\nexports.extra = true;');
  const { checks } = verifyComparison(run)[0];
  assert.match(checks.search, /latest error/);
  assert.match(checks.totals, /changed public exports/);
});
