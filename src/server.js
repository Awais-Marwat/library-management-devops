const { openDatabase } = require('./db');
const { createApp } = require('./app');

const { PORT = 3000, DATABASE_FILE = ':memory:', SEED_DEMO_DATA = 'true', GIT_SHA, BUILT_BY } = process.env;

const db = openDatabase({ file: DATABASE_FILE, demoData: SEED_DEMO_DATA === 'true' });
const app = createApp(db, { sha: GIT_SHA, builtBy: BUILT_BY, log: (line) => console.log(new Date().toISOString(), line) });
const server = app.listen(PORT, () => console.log(`Library app listening on port ${PORT}, commit ${GIT_SHA || 'local'}`));

// Azure sends SIGTERM when it replaces the container.
process.on('SIGTERM', () => server.close(() => { db.close(); process.exit(0); }));
