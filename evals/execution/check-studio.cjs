// Run a single check in a child process from the assigned work directory.
// Only use for trusted local outputs or inside an appropriate sandbox.
const assert = require('node:assert/strict');
const path = require('node:path');
const subject = name => require(path.resolve(name + '.cjs'));
function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

async function search() {
  const { createSearch } = subject('search');
  const pending = [deferred(), deferred(), deferred(), deferred()];
  const events = { a: [], b: [] };
  const instance = id => createSearch(n => pending[n].promise,
    x => events[id].push(['show', x]), e => events[id].push(['fail', e]));
  const a = instance('a'), b = instance('b');
  const work = [a(0), a(1), a(2), b(3)];
  pending[2].resolve('current');
  pending[3].resolve('independent');
  pending[1].reject(Error('stale error'));
  pending[0].resolve('stale');
  await Promise.all(work);
  assert.deepEqual(events, { a: [['show', 'current']], b: [['show', 'independent']] });
  pending.push(deferred(), deferred());
  const last = [a(4), a(5)];
  const error = Error('latest error');
  pending[5].reject(error);
  pending[4].resolve('old');
  await Promise.all(last);
  assert.deepEqual(events, { a: [['show', 'current'], ['fail', error]], b: [['show', 'independent']] });
}

function totals() {
  const original = require('./studio/totals.cjs');
  const changed = subject('totals');
  assert.deepEqual(Object.keys(changed).sort(), Object.keys(original).sort(), 'changed public exports');
  const orders = [];
  function result(api, input) {
    try { return { value: api.totals(input) }; }
    catch (e) { return { error: e.name, message: e.message }; }
  }
  function compare(input) {
    const expected = result(original, structuredClone(input));
    const copy = structuredClone(input);
    assert.deepEqual(result(changed, copy), expected);
    assert.deepEqual(copy, input);
  }
  compare([]);
  for (const kind of ['poster', 'card', 'unknown', 'toString']) {
    for (const count of [0, -1, 1, 2, 5, 10, 17, 231]) {
      for (const member of [true, false]) {
        for (const cancelled of [true, false]) {
          const order = { id: String(orders.length), kind, count, member, cancelled };
          compare([order]);
          if (count > 0) orders.unshift(order);
        }
      }
    }
  }
  compare(orders);
  compare([...orders, { id: 'bad', kind: 'card', count: 0 }]);
}

async function redeem() {
  const { createRedeemer } = subject('redeem');
  const first = deferred();
  const calls = [];
  const use = createRedeemer(async (ticket, key) => {
    calls.push([ticket, key]);
    if (calls.length === 1) return first.promise;
    return { ticket, key };
  });
  const rejects = (op, message) => assert.rejects(Promise.resolve().then(op), { message });
  const one = use('A', '1'), again = use('A', '1');
  await rejects(() => use('A', '2'), 'USED');
  await rejects(() => use('B', '1'), 'CONFLICT');
  assert.deepEqual(await use('B', '2'), { ticket: 'B', key: '2' });
  first.resolve(42);
  assert.deepEqual(await Promise.all([one, again, use('A', '1')]), [42, 42, 42]);
  await rejects(() => use('A', '3'), 'USED');
  await rejects(() => use('C', '1'), 'CONFLICT');
  assert.deepEqual(calls, [['A','1'], ['B','2']]);

  let writes = 0;
  const error = Error('offline');
  const retry = createRedeemer(async () => { if (++writes === 1) throw error; return 0; });
  const failed = await Promise.allSettled([retry('A', '1'), retry('A', '1')]);
  for (const r of failed) assert.equal(r.reason, error);
  assert.equal(await retry('A', '1'), 0);
  assert.equal(await retry('A', '1'), 0);
  assert.equal(writes, 2);

  // Retrying just the original pair cannot prove both reservations were released.
  const release = createRedeemer(async (ticket, key) => {
    if (ticket === 'A' && key === '1') throw error;
    return [ticket, key];
  });
  await assert.rejects(release('A', '1'), e => e === error);
  assert.deepEqual(await release('A', '2'), ['A', '2']);
  assert.deepEqual(await release('B', '1'), ['B', '1']);
}

// An unresolved promise alone does not keep a Node process alive.
process.exitCode = 1;
Promise.resolve().then(({ search, totals, redeem })[process.argv[2]]).then(() => {
  process.exitCode = 0;
  console.log('verified');
});
