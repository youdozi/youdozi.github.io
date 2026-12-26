---
{
  "language": "en",
  "translationKey": "2026-12-26-node-fs-cp-deletes-destination",
  "routeSlug": "2026-12-26-node-fs-cp-deletes-destination",
  "title": "The Copy Failed and the Old File Was Gone: Node.js fs.cp vs. copyFile",
  "description": "Node.js fs.cp deletes the existing file before copying, so an unreadable source costs you the destination. Compare it with copyFile on Node.js 22, 24 and 26, and test a temp file plus rename.",
  "categories": [
    "tips"
  ],
  "tags": [
    "nodejs",
    "javascript",
    "filesystem",
    "deployment"
  ],
  "kind": "post",
  "publishedAt": "2026-12-26T13:10:07+09:00",
  "reviewedAt": "2026-12-26",
  "reviewStatus": "source-audited",
  "reviewScope": "Ran Node.js 22.24.0, 24.24.0 and 26.15.1 on APFS on macOS 27.2.1 (Apple M2). The full-disk case was tested in a 32 MB disk image. Linux, Windows, network file systems and power failures were not tested.",
  "reviewSources": [
    "https://github.com/nodejs/node/issues/68521",
    "https://github.com/nodejs/node/blob/v26.15.1/lib/internal/fs/cp/cp.js",
    "https://github.com/nodejs/node/blob/v26.15.1/src/node_file.cc",
    "https://github.com/nodejs/node/blob/v26.15.1/deps/uv/src/unix/fs.c",
    "https://nodejs.org/docs/latest-v26.x/api/fs.html"
  ]
}
---

Copying a new config file over an old one failed. You got an error, so the old config should still be there. If the script used `fs.cp` or `fs.cpSync`, though, **the old file may be gone too**. These functions delete the existing destination first and open the source afterwards.

I tested an unreadable source on Node.js 22.24.0, 24.24.0 and 26.15.1. All three gave the same result.

- `copyFileSync`, `fs.promises.copyFile`: fail with `EACCES`, and **the existing file stays**.
- `cpSync`, `fs.promises.cp`, the callback version of `fs.cp`: fail with the same `EACCES`, but **the existing file is deleted**.

That does not make `copyFile` safe in every case. When the disk filled up during the write, `copyFile` removed the destination as well. What kept the old file in both cases was [copying to a temporary file and then swapping it in with `rename`](#fixes).

This article started from [Node.js issue #68521](https://github.com/nodejs/node/issues/68521), filed on December 22, 2026. When I checked on December 26, it was open, with one comment from someone offering to fix it, no reply from the Node.js team and no linked PR. Read this as **a report plus my own reproduction**, not as a confirmed bug.

I ran everything on December 26, 2026 on macOS 27.2.1 (Apple M2). The examples only delete and overwrite files inside temporary folders and a dedicated disk image that they create themselves.

## The cause: a different order of steps

![Three paths when the destination file exists and the source cannot be read. copyFile fails to open the source and never touches the destination, so the old file stays. cp deletes the destination first, then fails to open the source, so the file is lost. replaceFile fails while copying to a temporary file, cleans up only that temporary file and skips the rename, so the old file stays.](/assets/img/architecture/2026-12-26-node-fs-cp-deletes-destination-en.svg)

The diagram covers copying a single file. Folders are covered [separately below](#folders). I checked the order in the v26.15.1 source.

- `fs.promises.cp` and the callback version of `fs.cp`: [`mayCopyFile()` in `cp.js`](https://github.com/nodejs/node/blob/v26.15.1/lib/internal/fs/cp/cp.js#L237) calls `unlink(dest)` and then `copyFile()`.
- `cpSync`: [`CpSyncOverrideFile()` in `node_file.cc`](https://github.com/nodejs/node/blob/v26.15.1/src/node_file.cc#L5230) removes the destination and then copies.
- The `copyFile` functions: [libuv](https://github.com/nodejs/node/blob/v26.15.1/deps/uv/src/unix/fs.c) opens the source first. If that fails, the destination is never opened.

The 22.24.0 and 24.24.0 sources use the same order, and so did the `main` branch on December 26.

## Comparing the five APIs

You only need Node.js 22 or later. Put the files in one folder and **run them as a normal user**. Root can read a file with mode `000`, so the failure does not reproduce there. The examples that rely on file permissions exit right away when run as root.

`compare.mjs`

```js
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

if (process.getuid?.() === 0) {
  console.error('Run this as a normal user: root can read a mode 000 file.');
  process.exit(1);
}

const copyFileApis = {
  'fs.copyFileSync': fs.copyFileSync,
  'fs.promises.copyFile': fs.promises.copyFile,
};
const cpApis = {
  'fs.cpSync': fs.cpSync,
  'fs.promises.cp': fs.promises.cp,
  'fs.cp (callback)': promisify(fs.cp),
};
const EXCL = fs.constants.COPYFILE_EXCL;

// Every trial gets its own temporary folder with an old dest and a new src.
async function trial(name, copy, option, prepare) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'cp-lab-'));
  const src = join(dir, 'src.txt');
  const dest = join(dir, 'dest.txt');
  let result = 'ok';
  try {
    fs.writeFileSync(src, 'NEW');
    fs.writeFileSync(dest, 'OLD');
    prepare(src, dest);
    try {
      await copy(src, dest, option);
    } catch (err) {
      result = err.code;
    }
    const after = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : 'GONE';
    console.log(`  ${name.padEnd(22)}${result.padEnd(19)}dest: ${after}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function group(title, apis, option, prepare = () => {}) {
  console.log(title);
  for (const [name, copy] of Object.entries(apis)) await trial(name, copy, option, prepare);
}

const all = { ...copyFileApis, ...cpApis };
const unreadable = (src) => fs.chmodSync(src, 0o000);

console.log(`Node.js ${process.version} ${process.platform} ${process.arch}`);
await group('[control] readable src', all);
await group('[1] src cannot be read (mode 000)', all, undefined, unreadable);
await group('[2] src does not exist', all, undefined, (src) => fs.rmSync(src));
await group('[3] readable src, read-only dest (mode 444)', all, undefined, (_, dest) => fs.chmodSync(dest, 0o444));
await group('[4] unreadable src, COPYFILE_EXCL', copyFileApis, EXCL, unreadable);
await group('[4] unreadable src, { mode: COPYFILE_EXCL }', cpApis, { mode: EXCL }, unreadable);
await group('[5] readable src, COPYFILE_EXCL', copyFileApis, EXCL);
await group('[5] readable src, { mode: COPYFILE_EXCL }', cpApis, { mode: EXCL });
await group('[6] unreadable src, { force: false }', cpApis, { force: false }, unreadable);
await group('[7] unreadable src, { force: false, errorOnExist: true }', cpApis, { force: false, errorOnExist: true }, unreadable);
await group('[8] unreadable src, { errorOnExist: true }', cpApis, { errorOnExist: true }, unreadable);
```

```sh
node compare.mjs
```

This is the first part of the v26.15.1 output.

```text
Node.js v26.15.1 darwin arm64
[control] readable src
  fs.copyFileSync       ok                 dest: NEW
  fs.promises.copyFile  ok                 dest: NEW
  fs.cpSync             ok                 dest: NEW
  fs.promises.cp        ok                 dest: NEW
  fs.cp (callback)      ok                 dest: NEW
[1] src cannot be read (mode 000)
  fs.copyFileSync       EACCES             dest: OLD
  fs.promises.copyFile  EACCES             dest: OLD
  fs.cpSync             EACCES             dest: GONE
  fs.promises.cp        EACCES             dest: GONE
  fs.cp (callback)      EACCES             dest: GONE
```

The table adds the remaining conditions. The two `copyFile` functions always matched each other, and so did the three `cp` functions.

| Condition | `copyFile` functions | `cp` functions |
| --- | --- | --- |
| Readable source (control) | Succeeds, new content | Succeeds, new content |
| Source cannot be read | `EACCES`, old file kept | `EACCES`, **deleted** |
| Source does not exist | `ENOENT`, old file kept | `ENOENT`, old file kept |
| Read-only destination (`444`) | `EACCES`, old file kept | Succeeds, **new content** |
| Unreadable source + `COPYFILE_EXCL` | `EACCES`, old file kept | `EACCES`, **deleted** |
| Readable source + `COPYFILE_EXCL` | `EEXIST`, old file kept | Succeeds, **new content** |
| Unreadable source + `force: false` | — | No error, old file kept |
| Unreadable source + `force: false, errorOnExist: true` | — | `ERR_FS_CP_EEXIST`, old file kept |
| Unreadable source + `errorOnExist: true` | — | `EACCES`, **deleted** |

- **If the source does not exist at all, `cp` keeps the destination too.** It looks up the source before deleting anything. Do not conclude that your script is safe after testing only a mistyped path.
- **With `cp`, `COPYFILE_EXCL` does not protect the existing file.** The flag means "fail if the destination exists", but `cp` has already deleted the destination by then.
- **`force: false` is not a fix.** The old file survives because nothing is overwritten. The new content does not arrive either, and there is no error. `errorOnExist` only takes effect together with `force: false`.

<a id="folders"></a>

## When a folder copy fails partway

`tree.mjs` copies a folder of five files over an old folder with the same file names. Only the third file in copy order is unreadable.

`tree.mjs`

```js
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (process.getuid?.() === 0) {
  console.error('Run this as a normal user: root can read a mode 000 file.');
  process.exit(1);
}

const names = ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt'];
const filter = () => true; // copies everything, but selects another code path
const runs = [
  ['fs.cpSync', fs.cpSync, {}],
  ['fs.cpSync + filter', fs.cpSync, { filter }],
  ['fs.promises.cp', fs.promises.cp, {}],
  ['fs.promises.cp + filter', fs.promises.cp, { filter }],
];

console.log(`Node.js ${process.version}`);
for (const breakThird of [false, true]) {
  console.log(breakThird ? 'the third file cannot be read' : 'control: every file is readable');
  for (const [label, copy, options] of runs) {
    const dir = fs.mkdtempSync(join(tmpdir(), 'cp-tree-'));
    const src = join(dir, 'src');
    const dest = join(dir, 'dest');
    try {
      for (const [folder, text] of [[src, 'new'], [dest, 'old']]) {
        fs.mkdirSync(folder);
        for (const name of names) fs.writeFileSync(join(folder, name), text);
      }
      // The order in which the folder is read is the copy order.
      const order = [];
      const opened = fs.opendirSync(src);
      for (let entry; (entry = opened.readSync()); ) order.push(entry.name);
      opened.closeSync();
      if (breakThird) fs.chmodSync(join(src, order[2]), 0o000);
      let result = 'ok';
      try {
        await copy(src, dest, { recursive: true, ...options });
      } catch (err) {
        result = err.code;
      }
      const state = order.map((name) => {
        const file = join(dest, name);
        return `${name[0]}=${fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : 'GONE'}`;
      });
      console.log(`  ${label.padEnd(25)}${result.padEnd(8)}${state.join(' ')}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}
```

Here is the output of `node tree.mjs`. Files are listed in the order they were copied.

```text
Node.js v26.15.1
control: every file is readable
  fs.cpSync                ok      c=new b=new a=new e=new d=new
  fs.cpSync + filter       ok      c=new b=new a=new e=new d=new
  fs.promises.cp           ok      c=new b=new a=new e=new d=new
  fs.promises.cp + filter  ok      c=new b=new a=new e=new d=new
the third file cannot be read
  fs.cpSync                EACCES  c=new b=new a=old e=old d=old
  fs.cpSync + filter       EACCES  c=new b=new a=GONE e=old d=old
  fs.promises.cp           EACCES  c=new b=new a=GONE e=old d=old
  fs.promises.cp + filter  EACCES  c=new b=new a=GONE e=old d=old
```

After `fs.promises.cp` failed, the folder held **two new files, one missing file and two old files**. Files that were already copied are not rolled back. The order is whatever the file system returns. It was not alphabetical here and may differ elsewhere.

`cpSync` behaved differently. In a folder copy, the failed file kept its old content, but adding a `filter` that lets every file through made it disappear. According to the source, without a `filter` the C++ folder copy overwrites files with `copy_file()`, and with one it calls the same `CpSyncOverrideFile()` for each file. Even when the old file survives, you still end up with a folder that mixes old and new files.

<a id="disk-full"></a>

## When copyFile is not safe either: a full disk

The [Node.js documentation](https://nodejs.org/docs/latest-v26.x/api/fs.html#fspromisescopyfilesrc-dest-mode) makes no guarantee that `copyFile` is atomic, and says that if an error occurs after the destination has been opened for writing, Node.js attempts to remove the destination. I checked this inside a 32 MB disk image, overwriting a 1 MB old file with a 40 MB source to run out of space. This example also needs `safe-copy.mjs` from the next section.

`disk-full.mjs`

```js
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replaceFile } from './safe-copy.mjs';

// argv[2] must be the small disk image made for this test, never a real disk.
const volume = process.argv[2];
const { bsize, blocks } = fs.statfsSync(volume);
if (bsize * blocks > 64 * 1024 * 1024) throw new Error('This volume is too large for the test');

const work = fs.mkdtempSync(join(tmpdir(), 'cp-full-')); // on the main disk
const srcDir = join(work, 'src');
const src = join(srcDir, 'data.bin');
const destDir = join(volume, 'dest');
const dest = join(destDir, 'data.bin');
const MB = 1024 * 1024;
if (fs.existsSync(destDir)) throw new Error('This volume already has a dest folder');

function state() {
  if (!fs.existsSync(dest)) return 'GONE';
  const data = fs.readFileSync(dest);
  return `${data.length === MB && data.every((b) => b === 79) ? 'OLD, intact' : 'DAMAGED'} (${data.length} bytes)`;
}

try {
  fs.mkdirSync(srcDir);
  fs.writeFileSync(src, Buffer.alloc(40 * MB, 'N')); // larger than the image
  const tree = { recursive: true };
  const runs = [
    ['fs.copyFileSync', () => fs.copyFileSync(src, dest)],
    ['fs.promises.copyFile', () => fs.promises.copyFile(src, dest)],
    ['fs.cpSync', () => fs.cpSync(src, dest)],
    ['fs.promises.cp', () => fs.promises.cp(src, dest)],
    ['fs.cpSync, folder', () => fs.cpSync(srcDir, destDir, tree)],
    ['fs.promises.cp, folder', () => fs.promises.cp(srcDir, destDir, tree)],
    ['replaceFile', () => replaceFile(src, dest)],
  ];
  console.log(`Node.js ${process.version}`);
  for (const [label, copy] of runs) {
    fs.rmSync(destDir, { recursive: true, force: true });
    fs.mkdirSync(destDir);
    fs.writeFileSync(dest, Buffer.alloc(MB, 'O'));
    let result = 'ok';
    try {
      await copy();
    } catch (err) {
      result = err.code;
    }
    console.log(`  ${label.padEnd(24)}${result.padEnd(8)}dest: ${state()}, files: ${fs.readdirSync(destDir).length}`);
  }
  // A temporary file on another file system cannot be renamed into place.
  const other = join(work, 'temp');
  fs.writeFileSync(other, 'NEW');
  try {
    fs.renameSync(other, dest);
  } catch (err) {
    console.log(`  rename from another file system: ${err.code}`);
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
```

`disk-full.sh` is for macOS only. It creates the disk image, then detaches and deletes it at the end. Run `disk-full.mjs` through this script, not directly.

```bash
#!/bin/bash
# macOS only: runs disk-full.mjs inside a 32 MB disk image and removes it.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
mkdir "$work/mnt"
trap 'hdiutil detach -quiet "$work/mnt" || true; rm -rf "$work"' EXIT
hdiutil create -quiet -size 32m -fs APFS -volname cplab "$work/lab.dmg"
hdiutil attach -quiet -nobrowse -mountpoint "$work/mnt" "$work/lab.dmg"
"${NODE:-node}" "$here/disk-full.mjs" "$work/mnt"
```

Here is the output of `bash disk-full.sh`.

```text
Node.js v26.15.1
  fs.copyFileSync         ENOSPC  dest: GONE, files: 0
  fs.promises.copyFile    ENOSPC  dest: GONE, files: 0
  fs.cpSync               ENOSPC  dest: DAMAGED (31457280 bytes), files: 1
  fs.promises.cp          ENOSPC  dest: GONE, files: 0
  fs.cpSync, folder       ENOSPC  dest: DAMAGED (31457280 bytes), files: 1
  fs.promises.cp, folder  ENOSPC  dest: GONE, files: 0
  replaceFile             ENOSPC  dest: OLD, intact (1048576 bytes), files: 1
  rename from another file system: EXDEV
```

- The `copyFile` functions and `fs.promises.cp` removed the destination.
- **`cpSync` left a partly written file.** The source is 41,943,040 bytes, but the file stops at 31,457,280. If you only check that the file exists, it is easy to mistake it for a good copy.
- Only `replaceFile`, which uses a temporary file, kept the old content intact.

Checking read permission with `fs.access()` before the copy does not prevent this kind of failure midway.

<a id="fixes"></a>

## The fix: finish the copy, then swap

Leave the existing file alone until the new one is complete.

`safe-copy.mjs`

```js
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, cp, mkdir, realpath, rename, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';

// Follow a working symbolic link so that the link itself is not replaced.
async function realTarget(dest) {
  try {
    return await realpath(dest);
  } catch (err) {
    if (err.code === 'ENOENT') return resolve(dest);
    throw err;
  }
}

export async function replaceFile(src, dest) {
  const target = await realTarget(dest);
  await mkdir(dirname(target), { recursive: true });
  // Same folder as the target: rename() cannot cross file systems.
  const temp = join(dirname(target), `.${randomUUID()}.tmp`);
  try {
    await copyFile(src, temp, constants.COPYFILE_EXCL);
    await rename(temp, target);
  } catch (err) {
    await rm(temp, { force: true });
    throw err;
  }
}

export async function replaceDir(src, dest) {
  const source = await realpath(src);
  const target = await realTarget(dest);
  // cp() only sees the new, empty location, so check src and dest here.
  if (!(await stat(source)).isDirectory()) throw new Error('src is not a folder');
  await mkdir(dirname(target), { recursive: true });
  const isInside = (child, parent) => `${child}${sep}`.startsWith(`${parent}${sep}`);
  if (isInside(source, target) || isInside(target, source)) throw new Error('src and dest overlap');
  const id = randomUUID();
  const next = join(dirname(target), `.${id}.new`);
  const previous = join(dirname(target), `.${id}.old`);
  let movedAway = false;
  try {
    await cp(source, next, { recursive: true, verbatimSymlinks: true });
    try {
      if (!(await stat(target)).isDirectory()) throw new Error('dest is not a folder');
      await rename(target, previous);
      movedAway = true;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err; // first deployment: nothing to move
    }
    // The target does not exist between these two renames.
    await rename(next, target);
  } catch (err) {
    try {
      if (movedAway) await rename(previous, target);
    } catch (rollbackError) {
      throw new AggregateError([err, rollbackError], `The old folder is still at ${previous}`);
    } finally {
      await rm(next, { recursive: true, force: true });
    }
    throw err;
  }
  // The swap is done: a failed cleanup must not look like a failed copy.
  await rm(previous, { recursive: true, force: true }).catch((err) => {
    console.warn(`Could not delete ${previous}: ${err.code}`);
  });
}
```

The temporary file goes in **the same folder as the destination**. As the last line of the previous experiment shows, `rename` fails with `EXDEV` across file systems, so do not create it in `os.tmpdir()`. `COPYFILE_EXCL` keeps the copy from overwriting someone else's file if the temporary name is already taken.

`replaceDir` copies into an empty location first, so it has to compare the source and destination itself, which `cp` would otherwise do. Without these checks, mistyping the source as a file path would silently turn the destination folder into that file. It therefore stops if the source or destination is not a folder, or if they overlap.

`safe-test.mjs` checks what is left after a failure and how the result differs from `copyFile` and `cp`.

```js
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replaceDir, replaceFile } from './safe-copy.mjs';

if (process.getuid?.() === 0) {
  console.error('Run this as a normal user: root can read a mode 000 file.');
  process.exit(1);
}

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : 'GONE');
const mode = (file) => (fs.statSync(file).mode & 0o777).toString(8);

async function test(label, body) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'cp-safe-'));
  try {
    console.log(`${label}: ${await body(dir)}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const attempt = (promise) => promise.then(() => 'ok', (err) => err.code ?? err.message);

function twoFiles(dir) {
  const src = join(dir, 'src');
  const dest = join(dir, 'dest');
  fs.writeFileSync(src, 'NEW');
  fs.writeFileSync(dest, 'OLD');
  return [src, dest];
}
function twoFolders(dir) {
  const src = join(dir, 'src');
  const dest = join(dir, 'dest');
  for (const [folder, text] of [[src, 'new'], [dest, 'old']]) {
    fs.mkdirSync(folder);
    for (const name of ['a', 'b', 'c']) fs.writeFileSync(join(folder, name), text);
  }
  fs.writeFileSync(join(dest, 'only-in-dest'), 'old');
  return [src, dest];
}
const listing = (dest) => fs.readdirSync(dest).sort().map((f) => `${f}=${read(join(dest, f))}`).join(' ');

console.log(`Node.js ${process.version}`);
await test('file, readable src', async (dir) => {
  const [src, dest] = twoFiles(dir);
  return `${await attempt(replaceFile(src, dest))}, dest ${read(dest)}, left: ${fs.readdirSync(dir)}`;
});
await test('file, unreadable src', async (dir) => {
  const [src, dest] = twoFiles(dir);
  fs.chmodSync(src, 0o000);
  return `${await attempt(replaceFile(src, dest))}, dest ${read(dest)}, left: ${fs.readdirSync(dir)}`;
});
await test('file, rename fails (dest is a folder)', async (dir) => {
  const [src] = twoFiles(dir);
  fs.mkdirSync(join(dir, 'folder'));
  return `${await attempt(replaceFile(src, join(dir, 'folder')))}, left: ${fs.readdirSync(dir)}`;
});
for (const [name, copy] of [['copyFile', fs.promises.copyFile], ['cp', fs.promises.cp], ['replaceFile', replaceFile]]) {
  await test(`src 640, dest 600, ${name}`, async (dir) => {
    const [src, dest] = twoFiles(dir);
    fs.chmodSync(src, 0o640);
    fs.chmodSync(dest, 0o600);
    await copy(src, dest);
    return `dest mode ${mode(dest)}`;
  });
  await test(`dest is read-only, ${name}`, async (dir) => {
    const [src, dest] = twoFiles(dir);
    fs.chmodSync(dest, 0o444);
    return `${await attempt(copy(src, dest))}, dest ${read(dest)}`;
  });
  await test(`parent folder is missing, ${name}`, async (dir) => {
    const [src] = twoFiles(dir);
    const dest = join(dir, 'missing', 'dest');
    return `${await attempt(copy(src, dest))}, dest ${read(dest)}`;
  });
  await test(`dest is a symlink, ${name}`, async (dir) => {
    const [src, dest] = twoFiles(dir);
    const link = join(dir, 'link');
    fs.symlinkSync('dest', link);
    await copy(src, link);
    return `still a link ${fs.lstatSync(link).isSymbolicLink()}, link target ${read(dest)}`;
  });
  await test(`dest has a second hard link, ${name}`, async (dir) => {
    const [src, dest] = twoFiles(dir);
    fs.linkSync(dest, join(dir, 'other'));
    await copy(src, dest);
    return `dest ${read(dest)}, other name ${read(join(dir, 'other'))}`;
  });
}
await test('folder, readable src', async (dir) => {
  const [src, dest] = twoFolders(dir);
  return `${await attempt(replaceDir(src, dest))}, ${listing(dest)}, left: ${fs.readdirSync(dir)}`;
});
await test('folder, one unreadable file', async (dir) => {
  const [src, dest] = twoFolders(dir);
  fs.chmodSync(join(src, 'b'), 0o000);
  return `${await attempt(replaceDir(src, dest))}, ${listing(dest)}, left: ${fs.readdirSync(dir)}`;
});
await test('folder, no dest yet', async (dir) => {
  const [src] = twoFolders(dir);
  const dest = join(dir, 'first');
  return `${await attempt(replaceDir(src, dest))}, ${listing(dest)}`;
});
await test('folder, src is a link to a folder', async (dir) => {
  const [src, dest] = twoFolders(dir);
  fs.symlinkSync('src', join(dir, 'link'));
  return `${await attempt(replaceDir(join(dir, 'link'), dest))}, ${listing(dest)}, dest is a link ${fs.lstatSync(dest).isSymbolicLink()}`;
});
await test('folder, src is a file', async (dir) => {
  const [src, dest] = twoFolders(dir);
  return `${await attempt(replaceDir(join(src, 'a'), dest))}, ${listing(dest)}`;
});
await test('folder, src is inside dest', async (dir) => {
  const [, dest] = twoFolders(dir);
  fs.mkdirSync(join(dest, 'inner'));
  return `${await attempt(replaceDir(join(dest, 'inner'), dest))}, left: ${fs.readdirSync(dest)}`;
});
for (const [name, copy] of [['cp', (src, dest) => fs.promises.cp(src, dest, { recursive: true })], ['replaceDir', replaceDir]]) {
  await test(`relative symlink inside the folder, ${name}`, async (dir) => {
    const [src] = twoFolders(dir);
    fs.symlinkSync('a', join(src, 'link'));
    const dest = join(dir, 'fresh');
    await copy(src, dest);
    return `link -> ${fs.readlinkSync(join(dest, 'link')).replace(fs.realpathSync(dir), '<temp>').replace(dir, '<temp>')}`;
  });
}
```

Here is the output of `node safe-test.mjs`.

```text
Node.js v26.15.1
file, readable src: ok, dest NEW, left: dest,src
file, unreadable src: EACCES, dest OLD, left: dest,src
file, rename fails (dest is a folder): EISDIR, left: dest,folder,src
src 640, dest 600, copyFile: dest mode 640
dest is read-only, copyFile: EACCES, dest OLD
parent folder is missing, copyFile: ENOENT, dest GONE
dest is a symlink, copyFile: still a link true, link target NEW
dest has a second hard link, copyFile: dest NEW, other name NEW
src 640, dest 600, cp: dest mode 640
dest is read-only, cp: ok, dest NEW
parent folder is missing, cp: ok, dest NEW
dest is a symlink, cp: still a link false, link target OLD
dest has a second hard link, cp: dest NEW, other name OLD
src 640, dest 600, replaceFile: dest mode 640
dest is read-only, replaceFile: ok, dest NEW
parent folder is missing, replaceFile: ok, dest NEW
dest is a symlink, replaceFile: still a link true, link target NEW
dest has a second hard link, replaceFile: dest NEW, other name OLD
folder, readable src: ok, a=new b=new c=new, left: dest,src
folder, one unreadable file: EACCES, a=old b=old c=old only-in-dest=old, left: dest,src
folder, no dest yet: ok, a=new b=new c=new
folder, src is a link to a folder: ok, a=new b=new c=new, dest is a link false
folder, src is a file: src is not a folder, a=old b=old c=old only-in-dest=old
folder, src is inside dest: src and dest overlap, left: a,b,c,inner,only-in-dest
relative symlink inside the folder, cp: link -> <temp>/src/a
relative symlink inside the folder, replaceDir: link -> a
```

In these tests, both the file and the folder kept their old content after a failure, and no temporary files were left behind. There are some differences to know before you switch.

- **Permissions:** all three change the destination's mode to the source's mode. To keep the destination's mode, `chmod` the temporary file before the `rename`. I did not test ownership, ACLs or extended attributes.
- **Read-only destination:** `copyFile` stops with `EACCES`, but `replaceFile` replaces the file, as `cp` does. `rename` needs write permission on the folder, not on the file.
- **Symbolic links:** if the destination is a link, `copyFile` and `replaceFile` change the file it points to. `cp` replaces the link itself with a regular file. If the link points to nothing, `replaceFile` also replaces the link with a regular file.
- **Hard links:** `rename` puts a new file in place, so another hard link to the old file keeps the old content. The same is true of `cp`.
- **Relative links inside a folder:** by default, `cp` rewrites them as absolute paths into the source folder. They break when you delete the source, so `replaceDir` uses `verbatimSymlinks: true`.
- **Files that exist only in the destination:** `cp` merges folders, but `replaceDir` replaces the whole folder, so `only-in-dest` was removed. Do not use it on a folder that also holds uploads or logs.

You also need enough disk space for the old and new copies together. If `replaceDir` cannot delete the old folder after the swap, it prints a warning instead of failing, and the old folder stays under a name ending in `.old`. If the process is killed midway, the cleanup code does not run. When I ended a 300 MB copy with `SIGKILL` on v26.15.1, the old file was intact but the `.tmp` file remained. This code does not call `fsync` either. **Using `rename` does not by itself guarantee what you will find after a power failure**, and I did not test that.

### Replacing a folder leaves a gap

`replaceDir` calls `rename` twice, once to move the old folder away and once to move the new one in. Between the two calls the destination folder does not exist. `swap-gap.mjs` repeats the swap 300 times while another thread keeps reading the same file. It compares this with switching a symbolic link that has a fixed name, which takes a single `rename`.

`swap-gap.mjs`

```js
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { replaceDir } from './safe-copy.mjs';

if (!isMainThread) {
  // Reader: opens the same path again and again until it is told to stop.
  const { file, shared } = workerData;
  const counts = new Int32Array(shared); // [stop, reads, missing]
  while (Atomics.load(counts, 0) === 0) {
    try {
      fs.readFileSync(file);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      Atomics.add(counts, 2, 1);
    }
    Atomics.add(counts, 1, 1);
  }
} else {
  const dir = fs.mkdtempSync(join(tmpdir(), 'cp-swap-'));

  async function measure(label, path, swap) {
    const shared = new SharedArrayBuffer(12);
    const counts = new Int32Array(shared);
    const reader = new Worker(new URL(import.meta.url), { workerData: { file: join(path, 'app.txt'), shared } });
    const exited = new Promise((done, fail) => reader.once('exit', done).once('error', fail));
    while (Atomics.load(counts, 1) === 0) await new Promise((next) => setTimeout(next, 5));
    try {
      for (let i = 0; i < 300; i++) await swap(i);
    } finally {
      Atomics.store(counts, 0, 1);
      await exited;
    }
    console.log(`${label}: 300 swaps, ${counts[1]} reads, ${counts[2]} found nothing`);
  }

  try {
    console.log(`Node.js ${process.version}`);
    const releases = ['v1', 'v2'].map((name) => join(dir, name));
    for (const folder of [...releases, join(dir, 'plain')]) {
      fs.mkdirSync(folder);
      fs.writeFileSync(join(folder, 'app.txt'), folder);
    }
    await measure('replaceDir (two renames)', join(dir, 'plain'), (i) => replaceDir(releases[i % 2], join(dir, 'plain')));

    const current = join(dir, 'current');
    fs.symlinkSync('v1', current);
    await measure('symlink switch (one rename)', current, async (i) => {
      const temp = join(dir, 'current.tmp');
      await fs.promises.symlink(i % 2 ? 'v1' : 'v2', temp);
      await fs.promises.rename(temp, current);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
```

Here is the output of `node swap-gap.mjs`.

```text
Node.js v26.15.1
replaceDir (two renames): 300 swaps, 48525 reads, 10622 found nothing
symlink switch (one rename): 300 swaps, 3329 reads, 0 found nothing
```

With two folder renames, some reads found no file. With the link switch, none did. This test swaps without a pause, so the ratio is not the failure rate of a real deployment. The number of reads also changes on every run.

If a running service reads the folder, it is better to copy everything into a new folder such as `releases/v2` and then switch only the `current` link. A process that is reading several files one after another at that moment can still mix two versions. If the process dies between the two renames, the destination stays missing and the old folder is under a name ending in `.old`.

## Finding it in your code

Search your project folder for `cp` calls.

```sh
grep -rnE --include='*.[jt]s' --include='*.[jt]sx' --include='*.[cm][jt]s' --exclude-dir=node_modules '\b(cp|cpSync)\(' .
```

This misses calls imported under another name and can match unrelated functions with the same name. For each call, ask:

1. Can the destination already exist? If you always copy into a new folder, this problem does not apply.
2. Can you recreate the destination? You can rebuild build output, but not settings or backups.
3. Does the code assume it can keep running on the old file after a failure? If so, switch to the `replaceFile` or `replaceDir` approach.

If you use `fs-extra`, look for `copy` and `copySync` as well. With 11.4.1 on Node.js 26.15.1, copying a single unreadable file failed with `EACCES` in both, and the destination was gone.

To check that a successful copy also has the right content, see [comparing originals and copies by hash](/en/posts/2026-12-20-immich-backup-file-check/).

## Summary

- To overwrite a single file, copy to a temporary file in the same folder and then `rename` it, as `replaceFile` does. Just switching from `cp` to `copyFile` helps with read failures but not with a full disk.
- For a folder, copy everything into a new folder and then swap. If even a brief gap is unacceptable, switch a link instead.
- If `cp` failed, do not assume the destination is unchanged. Check both that it exists and that its content is intact.

I tested only on APFS on macOS. Results may differ on Linux, Windows and network file systems. In particular, what `cpSync` leaves on a full disk depends on the platform's C++ standard library. Before you apply this, check whether [issue #68521](https://github.com/nodejs/node/issues/68521) has a new answer.
