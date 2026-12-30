// The rules of the library. No HTTP in here, so it is easy to test.
const { dayFromNow } = require('./db');

const LOAN_DAYS = 14;

class RuleError extends Error {}

function text(value, label, max = 120) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean) throw new RuleError(`${label} is required.`);
  if (clean.length > max) throw new RuleError(`${label} must be ${max} characters or fewer.`);
  return clean;
}

function id(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new RuleError(`Choose a ${label}.`);
  return n;
}

function insert(run, duplicateMessage) {
  try {
    return run();
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) throw new RuleError(duplicateMessage);
    throw error;
  }
}

function createLibrary(db) {
  const ON_LOAN = '(SELECT COUNT(*) FROM loans l WHERE l.book_id = b.id AND l.returned_on IS NULL)';

  return {
    // instr() treats the search text literally, so % and _ are not wildcards.
    listBooks(search = '') {
      return db.prepare(`
        SELECT b.*, b.copies - ${ON_LOAN} AS available FROM books b
        WHERE instr(lower(b.title || ' ' || b.author), lower(?)) > 0 ORDER BY b.title`).all(search);
    },

    addBook({ isbn, title, author, copies }) {
      const cleanIsbn = text(isbn, 'ISBN', 20).replace(/[-\s]/g, '').toUpperCase();
      if (!/^(\d{9}[\dX]|\d{13})$/.test(cleanIsbn)) throw new RuleError('ISBN must have 10 or 13 digits.');
      const count = Number(copies);
      if (!Number.isInteger(count) || count < 1 || count > 999) {
        throw new RuleError('Copies must be a whole number from 1 to 999.');
      }
      const values = [cleanIsbn, text(title, 'Title'), text(author, 'Author'), count];
      insert(
        () => db.prepare('INSERT INTO books (isbn, title, author, copies) VALUES (?, ?, ?, ?)').run(...values),
        'A book with this ISBN already exists.',
      );
    },

    removeBook(bookId) {
      const used = db.prepare('SELECT COUNT(*) AS n FROM loans WHERE book_id = ?').get(id(bookId, 'book')).n;
      if (used) throw new RuleError('This book has a loan history and cannot be deleted.');
      db.prepare('DELETE FROM books WHERE id = ?').run(Number(bookId));
    },

    listMembers() {
      return db.prepare(`
        SELECT m.*, COUNT(l.id) AS borrowed
        FROM members m LEFT JOIN loans l ON l.member_id = m.id AND l.returned_on IS NULL
        GROUP BY m.id ORDER BY m.member_no`).all();
    },

    addMember({ member_no: memberNo, name }) {
      const values = [text(memberNo, 'Member number', 20).toUpperCase(), text(name, 'Name')];
      insert(
        () => db.prepare('INSERT INTO members (member_no, name) VALUES (?, ?)').run(...values),
        'This member number is already in use.',
      );
    },

    listLoans() {
      return db.prepare(`
        SELECT l.*, b.title, m.name, m.member_no,
               (l.returned_on IS NULL AND l.due_on < ?) AS overdue
        FROM loans l JOIN books b ON b.id = l.book_id JOIN members m ON m.id = l.member_id
        ORDER BY l.returned_on IS NOT NULL, l.due_on, l.id`).all(dayFromNow());
    },

    issueBook({ book_id: bookId, member_id: memberId }) {
      const book = this.listBooks().find((b) => b.id === id(bookId, 'book'));
      if (!book) throw new RuleError('This book does not exist.');
      const member = db.prepare('SELECT id FROM members WHERE id = ?').get(id(memberId, 'member'));
      if (!member) throw new RuleError('This member does not exist.');
      if (book.available < 1) throw new RuleError('No copies of this book are available.');
      db.prepare('INSERT INTO loans (book_id, member_id, issued_on, due_on) VALUES (?, ?, ?, ?)')
        .run(book.id, member.id, dayFromNow(), dayFromNow(LOAN_DAYS));
    },

    returnBook(loanId) {
      const result = db.prepare('UPDATE loans SET returned_on = ? WHERE id = ? AND returned_on IS NULL')
        .run(dayFromNow(), id(loanId, 'loan'));
      if (Number(result.changes) === 0) throw new RuleError('This loan is already closed.');
    },

    totals() {
      const one = (sql, ...args) => db.prepare(sql).get(...args).n;
      return {
        titles: one('SELECT COUNT(*) AS n FROM books'),
        members: one('SELECT COUNT(*) AS n FROM members'),
        onLoan: one('SELECT COUNT(*) AS n FROM loans WHERE returned_on IS NULL'),
        overdue: one('SELECT COUNT(*) AS n FROM loans WHERE returned_on IS NULL AND due_on < ?', dayFromNow()),
      };
    },
  };
}

module.exports = { createLibrary, RuleError };
