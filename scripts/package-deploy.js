import { readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';

const files = {};
function addDirectory(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || /\.(env|zip|log)$/i.test(entry.name)) continue;
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) addDirectory(path);
    else if (entry.isFile()) files[path] = readFileSync(path);
  }
}

// Hostinger installs dependencies and builds the client from source.
for (const dir of ['client/src', 'client/public', 'server/src', 'server/tests']) addDirectory(dir);
for (const path of [
  'package.json', 'package-lock.json', 'scripts/package-deploy.js', 'DEPLOY_HOSTINGER.md',
  'database/schema.sql', 'client/index.html', 'client/package.json', 'client/package-lock.json',
  'client/tsconfig.json', 'client/vite.config.ts',
]) files[path] = readFileSync(path);

const archive = 'floor-designer-deploy.zip';
const temp = archive + '.' + process.pid + '.tmp';
try {
  writeFileSync(temp, zipSync(files));
  renameSync(temp, archive);
  console.log('Created ' + archive);
} finally {
  rmSync(temp, { force: true });
}
