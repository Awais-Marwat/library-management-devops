const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY,
    isbn TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    copies INTEGER NOT NULL CHECK (copies > 0)
  );
  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY,
    member_no TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL REFERENCES books(id),
    member_id INTEGER NOT NULL REFERENCES members(id),
    issued_on TEXT NOT NULL,
    due_on TEXT NOT NULL,
    returned_on TEXT
  );
`;

// "today + n" as YYYY-MM-DD, in UTC so every environment agrees.
function dayFromNow(n = 0) {
  return new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
}

function seed(db) {
  const book = db.prepare('INSERT INTO books (isbn, title, author, copies) VALUES (?, ?, ?, ?)');
  book.run('9780132350884', 'Clean Code', 'Robert C. Martin', 3);
  book.run('9781492034025', 'Building Microservices', 'Sam Newman', 2);
  book.run('9780321601919', 'Continuous Delivery', 'Jez Humble and David Farley', 1);
  book.run('9781942788294', 'The Phoenix Project', 'Gene Kim', 2);

  const member = db.prepare('INSERT INTO members (member_no, name) VALUES (?, ?)');
  member.run('M-001', 'Demo Member One');
  member.run('M-002', 'Demo Member Two');
  member.run('M-003', 'Demo Member Three');

  const loan = db.prepare('INSERT INTO loans (book_id, member_id, issued_on, due_on) VALUES (?, ?, ?, ?)');
  loan.run(1, 1, dayFromNow(-3), dayFromNow(11));
  loan.run(3, 2, dayFromNow(-20), dayFromNow(-6));
}

function openDatabase({ file = ':memory:', demoData = false } = {}) {
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  if (demoData && db.prepare('SELECT COUNT(*) AS n FROM books').get().n === 0) seed(db);
  return db;
}

module.exports = { openDatabase, dayFromNow };
