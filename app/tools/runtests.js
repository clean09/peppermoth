'use strict';
/* Runs all app/tests/*.test.js (works the same in every shell). */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const app = path.resolve(__dirname, '..');
const files = fs.readdirSync(path.join(app, 'tests')).filter(f => f.endsWith('.test.js')).map(f => path.join('tests', f));
process.exit(spawnSync(process.execPath, ['--test', '--test-reporter=dot', ...files], { cwd: app, stdio: 'inherit' }).status || 0);
