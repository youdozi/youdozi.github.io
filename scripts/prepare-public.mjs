import {prepareTechnicalAssets} from './technical-publication.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, readdir, writeFile } from 'node:fs/promises';

const run = promisify(execFile);
async function generate(script) {
  const {stdout, stderr} = await run('python3', ['-B', script]);
  process.stdout.write(stdout);
  process.stderr.write(stderr);
}

await mkdir('public/assets', { recursive: true });
for (const file of await readdir('.')) {
  if (/^(google|naver)[a-z0-9]+\.html$/.test(file)) await cp(file, `public/${file}`);
}
await writeFile('public/.nojekyll', '');

// Each producer owns distinct output paths. Rendering requires all four.
const [count] = await Promise.all([
  prepareTechnicalAssets(),
  cp('assets/img', 'public/assets/img', { recursive: true }),
  generate('scripts/build_example_archives.py'),
  generate('scripts/build_algorithm_diagrams.py'),
]);
console.log(`[ok] ${count} approved technical diagram assets prepared`);
