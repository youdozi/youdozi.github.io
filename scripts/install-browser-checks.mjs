// The verification jobs read a sealed site. They only import playwright-core,
// so keep the exact registry URL and integrity from the full build's lockfile.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, renameSync, writeFileSync} from 'node:fs';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const version = read('package.json').devDependencies['playwright-core'];
const {lockfileVersion, packages} = read('package-lock.json');
const entry = packages['node_modules/playwright-core'];
assert.equal(entry.version, version);
assert.match(entry.integrity, /^sha512-[a-zA-Z0-9+/]+=*$/);
assert.equal(entry.resolved, `https://registry.npmjs.org/playwright-core/-/playwright-core-${version}.tgz`);
const manifest = {private:true, devDependencies:{'playwright-core':version}};
const dir = mkdtempSync('.browser-install-');
writeFileSync(`${dir}/package.json`, JSON.stringify(manifest));
writeFileSync(`${dir}/package-lock.json`, JSON.stringify({
  lockfileVersion, packages:{'':manifest, 'node_modules/playwright-core':entry},
}));
execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], {cwd:dir, stdio:'inherit'});
renameSync(`${dir}/node_modules`, 'node_modules');
