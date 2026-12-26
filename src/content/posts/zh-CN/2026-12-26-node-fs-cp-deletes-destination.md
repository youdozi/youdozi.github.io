---
{
  "language": "zh-CN",
  "translationKey": "2026-12-26-node-fs-cp-deletes-destination",
  "routeSlug": "2026-12-26-node-fs-cp-deletes-destination",
  "title": "复制失败，旧文件也没了：Node.js fs.cp 与 copyFile 的区别",
  "description": "Node.js 的 fs.cp 会先删除已有文件再复制，源文件无法读取时目标文件就会消失。本文在 Node.js 22、24、26 上与 copyFile 对比，并测试用临时文件加 rename 保住旧文件的代码。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）的 APFS 上运行了 Node.js 22.24.0、24.24.0 和 26.15.1。磁盘已满的情况在 32 MB 磁盘映像中测试。没有测试 Linux、Windows、网络文件系统和断电。",
  "reviewSources": [
    "https://github.com/nodejs/node/issues/68521",
    "https://github.com/nodejs/node/blob/v26.15.1/lib/internal/fs/cp/cp.js",
    "https://github.com/nodejs/node/blob/v26.15.1/src/node_file.cc",
    "https://github.com/nodejs/node/blob/v26.15.1/deps/uv/src/unix/fs.c",
    "https://nodejs.org/docs/latest-v26.x/api/fs.html"
  ]
}
---

用新配置文件覆盖旧文件时，复制失败了。既然报了错，旧配置应该还在。但如果用的是 `fs.cp` 或 `fs.cpSync`，**旧文件可能也一起没了**。这些函数会先删除已有的目标文件，然后才打开源文件。

我在 Node.js 22.24.0、24.24.0 和 26.15.1 上用无法读取的源文件做了测试，三个版本的结果相同。

- `copyFileSync`、`fs.promises.copyFile`：报 `EACCES` 错误，**旧文件保留**。
- `cpSync`、`fs.promises.cp`、回调版 `fs.cp`：同样报 `EACCES` 错误，但**旧文件被删除**。

这并不表示 `copyFile` 在任何情况下都安全。写入途中磁盘满了，`copyFile` 也会删除目标文件。两种情况下都能保住旧文件的做法，是[先复制到临时文件，再用 `rename` 替换](#fixes)。

本文源于 2026 年 12 月 22 日提交的 [Node.js issue #68521](https://github.com/nodejs/node/issues/68521)。我在 12 月 26 日查看时，它仍处于打开状态，只有一条表示愿意修复的评论，没有 Node.js 团队的答复，也没有关联的 PR。请把本文看作**一份报告加上我自己的复现结果**，而不是已确认的 bug。

所有实验都于 2026 年 12 月 26 日在 macOS 27.2.1（Apple M2）上完成。示例只会在自己新建的临时文件夹和专用磁盘映像里删除和覆盖文件。

## 原因：步骤的先后不同

![目标文件已存在而源文件无法读取时的三条路径。copyFile 打开源文件失败，没有碰目标文件，旧文件保留。cp 先删除目标文件，再打开源文件时失败，文件消失。replaceFile 在复制到临时文件时失败，只清理临时文件，不执行 rename，旧文件保留。](/assets/img/architecture/2026-12-26-node-fs-cp-deletes-destination-zh-CN.svg)

图中是复制单个文件的情况，文件夹[在后面](#folders)另行说明。我在 v26.15.1 的源码中确认了顺序。

- `fs.promises.cp` 和回调版 `fs.cp`：[`cp.js` 的 `mayCopyFile()`](https://github.com/nodejs/node/blob/v26.15.1/lib/internal/fs/cp/cp.js#L237) 先调用 `unlink(dest)`，再调用 `copyFile()`。
- `cpSync`：[`node_file.cc` 的 `CpSyncOverrideFile()`](https://github.com/nodejs/node/blob/v26.15.1/src/node_file.cc#L5230) 先删除目标文件，再复制。
- `copyFile` 系列：[libuv](https://github.com/nodejs/node/blob/v26.15.1/deps/uv/src/unix/fs.c) 先打开源文件。如果这一步失败，目标文件根本不会被打开。

22.24.0 和 24.24.0 的源码顺序相同，12 月 26 日的 `main` 分支也没有变化。

## 比较五个 API

只需要 Node.js 22 或更高版本。把文件放在同一个文件夹里，并且**用普通用户运行**。root 能读取权限为 `000` 的文件，无法复现这种失败，所以依赖文件权限的示例发现是 root 时会直接退出。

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

下面是 v26.15.1 输出的开头部分。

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

加上其余条件，结果如下。两个 `copyFile` 函数的结果始终一致，三个 `cp` 函数也是如此。

| 条件 | `copyFile` 系列 | `cp` 系列 |
| --- | --- | --- |
| 源文件可读（对照组） | 成功，新内容 | 成功，新内容 |
| 源文件无法读取 | `EACCES`，旧文件保留 | `EACCES`，**被删除** |
| 源文件不存在 | `ENOENT`，旧文件保留 | `ENOENT`，旧文件保留 |
| 目标文件只读（`444`） | `EACCES`，旧文件保留 | 成功，**新内容** |
| 源文件无法读取 + `COPYFILE_EXCL` | `EACCES`，旧文件保留 | `EACCES`，**被删除** |
| 源文件可读 + `COPYFILE_EXCL` | `EEXIST`，旧文件保留 | 成功，**新内容** |
| 源文件无法读取 + `force: false` | — | 不报错，旧文件保留 |
| 源文件无法读取 + `force: false, errorOnExist: true` | — | `ERR_FS_CP_EEXIST`，旧文件保留 |
| 源文件无法读取 + `errorOnExist: true` | — | `EACCES`，**被删除** |

- **如果源文件根本不存在，`cp` 也会保留目标文件。** 它在删除之前会先查询源文件的信息。所以不要只测试了路径写错的情况，就认定脚本是安全的。
- **在 `cp` 中，`COPYFILE_EXCL` 保护不了已有文件。** 这个标志的意思是目标存在就失败，但此时 `cp` 已经把目标删掉了。
- **`force: false` 不是解决办法。** 旧文件能留下，是因为根本没有覆盖。新内容没有写进去，也没有任何报错。`errorOnExist` 要和 `force: false` 一起使用才有效。

<a id="folders"></a>

## 复制文件夹时中途失败

`tree.mjs` 把一个有 5 个文件的文件夹覆盖到文件名相同的旧文件夹上，只让复制顺序中的第三个文件无法读取。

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

下面是 `node tree.mjs` 的输出，从左到右是复制的顺序。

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

`fs.promises.cp` 失败后，文件夹里混着**两个新文件、一个消失的文件和两个旧文件**。已经复制的文件不会回滚。复制顺序就是文件系统返回的顺序，这里并不是按名称排列，在其他环境中也可能不同。

`cpSync` 则不一样。复制文件夹时，失败的那个文件保留了旧内容，但只要加上一个放行所有文件的 `filter`，它就消失了。从源码看，没有 `filter` 时，C++ 的文件夹复制用 `copy_file()` 覆盖；有 `filter` 时，则对每个文件调用前面提到的 `CpSyncOverrideFile()`。即使旧文件留了下来，得到的仍然是新旧文件混在一起的文件夹。

<a id="disk-full"></a>

## copyFile 也不安全的情况：磁盘已满

[Node.js 文档](https://nodejs.org/docs/latest-v26.x/api/fs.html#fspromisescopyfilesrc-dest-mode)说明，`copyFile` 不保证原子性；如果在以写入方式打开目标文件之后出错，会尝试删除目标文件。我在一个 32 MB 的磁盘映像里验证了这一点：用 40 MB 的源文件覆盖 1 MB 的旧文件，造成空间不足。这个示例还需要下一节的 `safe-copy.mjs`。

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

`disk-full.sh` 仅适用于 macOS。它会创建磁盘映像，结束时卸载并删除。请通过这个脚本运行 `disk-full.mjs`，不要直接运行它。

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

下面是 `bash disk-full.sh` 的输出。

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

- `copyFile` 系列和 `fs.promises.cp` 删除了目标文件。
- **`cpSync` 留下了一个没写完的文件。** 源文件有 41,943,040 字节，它却停在 31,457,280 字节。如果只检查文件是否存在，很容易误以为复制成功。
- 只有使用临时文件的 `replaceFile` 完整保留了旧内容。

复制之前用 `fs.access()` 检查读取权限，也防不住这种中途失败。

<a id="fixes"></a>

## 对策：全部复制完再替换

在新文件完成之前，不去碰已有的文件。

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

临时文件要建在**目标文件所在的文件夹**里。正如上一个实验的最后一行所示，跨文件系统时 `rename` 会报 `EXDEV` 错误，所以不要建在 `os.tmpdir()` 里。`COPYFILE_EXCL` 可以在临时文件名已被占用时，避免覆盖别人的文件。

`replaceDir` 先复制到一个空位置，因此原本由 `cp` 完成的源与目标比较，需要自己来做。没有这些检查时，如果把源路径误写成一个文件，目标文件夹就会在不报错的情况下变成那个文件。所以只要源或目标不是文件夹，或者两者有重叠，它就会停止。

`safe-test.mjs` 检查失败后的状态，以及与 `copyFile`、`cp` 的差异。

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

下面是 `node safe-test.mjs` 的输出。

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

在这些测试中，失败后文件和文件夹都保持旧内容，也没有留下临时文件。换用之前，还需要了解一些差异。

- **权限：** 三者都会把目标文件的权限改成源文件的权限。要保留目标文件的权限，需要在 `rename` 之前对临时文件执行 `chmod`。所有者、ACL 和扩展属性没有测试。
- **只读的目标文件：** `copyFile` 会报 `EACCES` 并停止，而 `replaceFile` 和 `cp` 一样会替换它。`rename` 需要的是文件夹的写权限，而不是文件的写权限。
- **符号链接：** 如果目标是链接，`copyFile` 和 `replaceFile` 会修改链接指向的文件，`cp` 则把链接本身换成普通文件。如果链接指向的文件不存在，`replaceFile` 也会把链接换成普通文件。
- **硬链接：** `rename` 换上的是一个新文件，所以旧文件的其他硬链接仍是旧内容。`cp` 也一样。
- **文件夹内的相对链接：** `cp` 默认会把它们改成指向源文件夹的绝对路径。删除源文件夹后链接就会失效，所以 `replaceDir` 使用 `verbatimSymlinks: true`。
- **只存在于目标文件夹的文件：** `cp` 会合并文件夹，而 `replaceDir` 会整个替换，因此 `only-in-dest` 消失了。不要把它用在混有上传文件或日志的文件夹上。

磁盘空间也必须同时容得下新旧两份。如果 `replaceDir` 在替换完成后无法删除旧文件夹，它会给出警告而不是报错，旧文件夹则以 `.old` 结尾的名称保留下来。如果进程中途被强制结束，清理代码不会执行。我在 v26.15.1 上复制 300 MB 文件的途中用 `SIGKILL` 结束进程，旧文件完好，但留下了 `.tmp` 文件。此外，这段代码没有调用 `fsync`。**仅仅使用 `rename`，并不能保证断电之后的状态**，这一点我也没有测试。

### 替换文件夹时有空档

`replaceDir` 要执行两次 `rename`：先移走旧文件夹，再移入新文件夹。两次之间，目标文件夹并不存在。`swap-gap.mjs` 重复替换 300 次，同时由另一个线程不断读取同一个文件，并与另一种做法比较：用一次 `rename` 切换名称固定的符号链接。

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

下面是 `node swap-gap.mjs` 的输出。

```text
Node.js v26.15.1
replaceDir (two renames): 300 swaps, 48525 reads, 10622 found nothing
symlink switch (one rename): 300 swaps, 3329 reads, 0 found nothing
```

对文件夹执行两次 `rename` 时，有些读取找不到文件；切换链接时则一次也没有。这个测试是不停顿地连续替换，所以这个比例不是实际部署的失败率。读取次数每次运行也会不同。

如果有服务正在读取这个文件夹，更好的做法是先全部复制到 `releases/v2` 这样的新文件夹，再只切换 `current` 链接。不过，在切换的瞬间依次读取多个文件的进程，仍可能混读两个版本。如果进程在两次 `rename` 之间终止，目标文件夹会一直缺失，旧文件夹则会以 `.old` 结尾的名称保留下来。

## 在自己的代码中查找

在项目文件夹里查找 `cp` 调用。

```sh
grep -rnE --include='*.[jt]s' --include='*.[jt]sx' --include='*.[cm][jt]s' --exclude-dir=node_modules '\b(cp|cpSync)\(' .
```

这条命令会漏掉以其他名称导入的调用，也可能匹配到同名的其他函数。对找到的每处调用，检查以下几点。

1. 目标是否可能已经存在？如果总是复制到新文件夹，就不受这个问题影响。
2. 目标能否重新生成？构建产物可以重新构建，配置和备份则不行。
3. 代码是否假定失败后还能靠旧文件继续运行？如果是，请改用 `replaceFile` 或 `replaceDir` 的做法。

如果使用 `fs-extra`，也要查找 `copy` 和 `copySync`。在 Node.js 26.15.1 上用 11.4.1 复制单个无法读取的文件时，两者都报 `EACCES` 错误，目标文件也消失了。

想确认复制成功后内容是否也正确，可以参考[用哈希对照原件和副本](/zh-CN/posts/2026-12-20-immich-backup-file-check/)。

## 小结

- 覆盖单个文件时，像 `replaceFile` 那样先复制到同一文件夹的临时文件，再执行 `rename`。只把 `cp` 换成 `copyFile`，能应对读取失败，但防不住磁盘已满。
- 对于文件夹，先全部复制到新文件夹再替换。如果连短暂的空档都不能接受，就改为切换链接。
- 如果 `cp` 失败了，不要假定目标没有变化。既要确认它是否存在，也要确认内容是否完整。

我只在 macOS 的 APFS 上做了测试。在 Linux、Windows 和网络文件系统上，结果可能不同。尤其是磁盘已满时 `cpSync` 的结果，取决于平台的 C++ 标准库。应用之前，请查看 [issue #68521](https://github.com/nodejs/node/issues/68521) 是否有新的答复。
