import { readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { spawnSync } from 'node:child_process';

const roots = ['src', 'scripts', 'tests'];
const extensions = new Set(['.js', '.mjs']);
const files = [];

const walk = async (directory) => {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) await walk(fullPath);
    else if (extensions.has(extname(entry.name))) files.push(fullPath);
  }
};

for (const root of roots) {
  try {
    await walk(root);
  } catch {
    continue;
  }
}

let failures = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) failures += 1;
}

if (failures > 0) {
  console.error(`${failures} file(s) failed syntax checks`);
  process.exitCode = 1;
} else {
  console.log(`${files.length} file(s) passed syntax checks`);
}
