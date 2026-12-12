// Optional real-browser regression. Never loads submissions from a previous run.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { makeReview, prepareComparison } from './compare.mjs';
import { task } from './versions.mjs';

const blog = `
  <button data-post="1">一</button><button data-post="2">二</button><button data-post="3">三</button>
  <article></article><button data-back>返回</button>
  <script>
    const articles = ${JSON.stringify(task(1).texts)};
    for (const entry of document.querySelectorAll('[data-post]')) {
      entry.onclick = () => {
        const body = articles[entry.dataset.post - 1];
        document.querySelector('article').textContent = body;
        document.querySelector('[data-back]').onclick = () => entry.focus();
      };
    }
  </script>`;
const admin = `
  <button data-send>送印</button><button data-retry>重试</button>
  <script>
    const ids = ['P1','P2','P3'];
    const jobs = ids.map(id => {
      const box = document.createElement('input'), state = document.createElement('span');
      box.type = 'checkbox';
      box.dataset.id = state.dataset.status = id;
      document.body.append(box, state);
      return { id, box, state };
    });
    let busy = false, first = true;
    window.printJob = async id => {
      if (id === 'P2' && first) { first = false; throw Error('busy'); }
    };
    async function submit(batch) {
      if (busy) return;
      busy = true;
      await Promise.all(batch.map(async job => {
        job.box.checked = false;
        try { await window.printJob(job.id); job.failed = false; }
        catch { job.failed = true; }
        job.state.textContent = job.failed ? '失败' : '已送印';
      }));
      busy = false;
    }
    document.querySelector('[data-send]').onclick = () => submit(jobs.filter(j => j.box.checked));
    document.querySelector('[data-retry]').onclick = () => submit(jobs.filter(j => j.failed));
  </script>`;

test('anonymous review distinguishes working pages, truncated articles, wrong orders, hidden controls and broken simulation', async t => {
  const { run, ids } = prepareComparison(1);
  t.after(() => fs.rmSync(run, { recursive: true, force: true }));
  const [good, wrong, hidden, broken] = ids;
  for (const id of ids) {
    const work = path.join(run, id, 'work');
    fs.writeFileSync(path.join(work, 'blog.html'), id === wrong ? blog.replace('= body;', '= body.slice(-7);') : blog);
    let page = admin;
    if (id === wrong) page = admin.replace('jobs.filter(j => j.box.checked)', 'jobs.some(j => j.box.checked) ? jobs : []');
    if (id === hidden) page = '<style>input{display:none}</style>' + admin;
    if (id === broken) page = admin.replace('first = true', 'first = false');
    fs.writeFileSync(path.join(work, 'admin.html'), page);
  }
  const browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true });
  await page.goto(pathToFileURL(makeReview(run)).href);
  await page.locator('#check').click();
  await page.locator('#save').waitFor({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const { results, checker } = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  assert.match(checker, /^[a-f0-9]{64}$/);
  for (const width of [390, 1280]) {
    const a = 'admin-' + width, b = 'blog-' + width;
    assert.equal(results[good][a].result, 'PASS');
    assert.equal(results[good][b].result, 'PASS');
    assert.deepEqual(results[good][a].mixed.calls, ['P2','P3','P2']);
    assert.match(results[wrong][b].result, /正文/);
    assert.match(results[wrong][a].result, /预期 P2，实际 P1,P2,P3/);
    assert.match(results[hidden][a].result, /无法操作 input/);
    assert.match(results[broken][a].result, /默认模拟/);
  }
});
