const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ejs = require('ejs');
const root = path.join(__dirname, '..');
let checked = 0;
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'test-results'].includes(entry.name))
      continue;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.name.endsWith('.js')) {
      const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      if (result.status !== 0) throw new Error(result.stderr);
      checked++;
    } else if (entry.name.endsWith('.ejs')) {
      ejs.compile(fs.readFileSync(file, 'utf8'), { filename: file });
      checked++;
    }
  }
}
walk(root);
JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
console.log(`Syntax and template checks passed (${checked} files).`);
