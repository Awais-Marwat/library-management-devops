const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');

let db; let server; let base;

beforeEach(async () => {
  db = openDatabase({ demoData: true });
  server = createApp(db, { sha: 'abc1234', builtBy: 'tests' }).listen(0);
  await new Promise((resolve) => { server.once('listening', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => { server.close(resolve); });
  db.close();
});

const page = async (path) => (await fetch(base + path)).text();
const post = (path, form = {}, headers = {}) => fetch(base + path, {
  method: 'POST', body: new URLSearchParams(form), redirect: 'manual', headers,
});

test('health reports the running commit', async () => {
  const response = await fetch(`${base}/health`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, 'healthy');
  assert.equal(body.commit, 'abc1234');
});

test('dashboard shows the totals', async () => {
  const html = await page('/');
  assert.match(html, /<dt>Book titles<\/dt><dd>4</);
  assert.match(html, /<dt>Overdue<\/dt><dd>1</);
});

test('a book can be added and deleted', async () => {
  const added = await post('/books', { isbn: '978-0-201-63361-0', title: 'Design Patterns', author: 'Gamma', copies: 2 });
  assert.equal(added.status, 303);
  assert.match(await page('/books'), /Design Patterns/);
  await post('/books/5/delete');
  assert.doesNotMatch(await page('/books'), /Design Patterns/);
});

test('a duplicate ISBN is refused', async () => {
  const response = await post('/books', { isbn: '9780132350884', title: 'Copy', author: 'Someone', copies: 1 });
  assert.equal(response.status, 400);
  assert.match(await response.text(), /already exists/);
});

test('an invalid ISBN or number of copies is refused', async () => {
  const good = { isbn: '9780201633610', title: 'T', author: 'A', copies: 1 };
  for (const bad of [{ isbn: '123' }, { copies: 0 }, { copies: 'two' }, { title: '  ' }]) {
    assert.equal((await post('/books', { ...good, ...bad })).status, 400);
  }
});

test('a book with loans cannot be deleted', async () => {
  const response = await post('/books/1/delete');
  assert.equal(response.status, 400);
  assert.match(await page('/books'), /Clean Code/);
});

test('a member can be added once', async () => {
  assert.equal((await post('/members', { member_no: 'm-010', name: 'New Reader' })).status, 303);
  assert.match(await page('/members'), /M-010/);
  assert.equal((await post('/members', { member_no: 'M-010', name: 'Again' })).status, 400);
});

test('issuing a book lowers the available copies and returning restores them', async () => {
  await post('/loans', { book_id: 2, member_id: 1 });
  assert.match(await page('/books'), /1 of 2/);
  await post('/loans/3/return');
  assert.match(await page('/loans'), /Returned/);
  assert.equal((await post('/loans/3/return')).status, 400);
});

test('a book with no copies left cannot be issued', async () => {
  const response = await post('/loans', { book_id: 3, member_id: 1 });
  assert.equal(response.status, 400);
  assert.match(await response.text(), /No copies of this book are available/);
});

test('overdue loans are marked', async () => {
  assert.match(await page('/loans'), /Overdue/);
});

test('a form sent from another site is refused', async () => {
  const response = await post('/members', { member_no: 'X', name: 'X' }, { 'Sec-Fetch-Site': 'cross-site' });
  assert.equal(response.status, 403);
});

test('text from users is escaped', async () => {
  await post('/members', { member_no: 'M-9', name: '<script>alert(1)</script>' });
  assert.doesNotMatch(await page('/members'), /<script>alert/);
});

test('an unknown page returns 404', async () => {
  assert.equal((await fetch(`${base}/nothing`)).status, 404);
});
