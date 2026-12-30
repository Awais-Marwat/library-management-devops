// Build check: every source file must parse, every page template must compile.
const { execFileSync } = require('node:child_process');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const ejs = require('ejs');

const root = path.join(__dirname, '..', 'src');
const files = readdirSync(root, { recursive: true }).map((f) => path.join(root, f));
const scripts = files.filter((f) => f.endsWith('.js'));
const views = files.filter((f) => f.endsWith('.ejs'));
for (const f of scripts) execFileSync(process.execPath, ['--check', f], { stdio: 'inherit' });
for (const f of views) ejs.compile(readFileSync(f, 'utf8'), { filename: f });
console.log(`Checked ${scripts.length} source files and ${views.length} templates`);
