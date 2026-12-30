const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db');
const { createLibrary } = require('../src/library');

const library = createLibrary(openDatabase({ demoData: true }));
const titles = (search) => library.listBooks(search).map((book) => book.title);

test('search finds part of a title in any letter case', () => {
  assert.deepEqual(titles('CLEAN'), ['Clean Code']);
});

test('search finds an author', () => {
  assert.deepEqual(titles('farley'), ['Continuous Delivery']);
});

test('search treats special characters as plain text', () => {
  assert.deepEqual(titles('%'), []);
});
