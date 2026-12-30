const path = require('node:path');
const express = require('express');
const { createLibrary, RuleError } = require('./library');
const { version } = require('../package.json');

function createApp(db, { sha = 'local', builtBy = 'local', log = () => {} } = {}) {
  const app = express();
  const library = createLibrary(db);

  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.locals.build = { version, sha, builtBy };

  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - started}ms`));
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
    next();
  });
  app.use(express.static(path.join(__dirname, 'public')));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));

  // Browsers label every form post with where it came from. Refuse posts from other sites.
  app.use((req, res, next) => {
    const site = req.get('Sec-Fetch-Site');
    if (req.method === 'POST' && site && site !== 'same-origin') {
      return res.status(403).render('error', { title: 'Request refused', message: 'This form was sent from another site.' });
    }
    return next();
  });

  // Used by both pipelines to check which commit is really running.
  app.get('/health', (req, res) => {
    db.prepare('SELECT 1').get();
    res.json({ status: 'healthy', version, commit: sha, builtBy });
  });

  const pages = {
    '/': () => ['dashboard', { title: 'Dashboard', totals: library.totals() }],
    '/books': (search) => ['books', { title: 'Books', search, books: library.listBooks(search) }],
    '/members': () => ['members', { title: 'Members', members: library.listMembers() }],
    '/loans': () => ['loans', {
      title: 'Loans', loans: library.listLoans(), books: library.listBooks(), members: library.listMembers(),
    }],
  };
  const show = (res, page, problem = null, search = '') => {
    const [view, data] = pages[page](search);
    res.status(problem ? 400 : 200).render(view, { ...data, problem });
  };
  for (const page of Object.keys(pages)) {
    app.get(page, (req, res) => show(res, page, null, String(req.query.q ?? '').trim().slice(0, 120)));
  }

  // Run a change, then go back to the page. A broken rule is shown on the page instead.
  const change = (page, action) => (req, res) => {
    try {
      action(req);
      res.redirect(303, page);
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
      show(res, page, error.message);
    }
  };
  app.post('/books', change('/books', (req) => library.addBook(req.body ?? {})));
  app.post('/books/:id/delete', change('/books', (req) => library.removeBook(req.params.id)));
  app.post('/members', change('/members', (req) => library.addMember(req.body ?? {})));
  app.post('/loans', change('/loans', (req) => library.issueBook(req.body ?? {})));
  app.post('/loans/:id/return', change('/loans', (req) => library.returnBook(req.params.id)));

  app.use((req, res) => res.status(404).render('error', { title: 'Page not found', message: 'Check the address and try again.' }));
  app.use((error, req, res, next) => { // eslint-disable-line no-unused-vars
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    res.status(status).render('error', { title: 'Something went wrong', message: 'The request could not be completed.' });
  });
  return app;
}

module.exports = { createApp };
