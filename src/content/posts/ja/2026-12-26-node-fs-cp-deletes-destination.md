---
{
  "language": "ja",
  "translationKey": "2026-12-26-node-fs-cp-deletes-destination",
  "routeSlug": "2026-12-26-node-fs-cp-deletes-destination",
  "title": "コピーに失敗したら既存ファイルまで消えた：Node.jsのfs.cpとcopyFileの違い",
  "description": "Node.jsのfs.cpは既存ファイルを先に削除してからコピーするため、コピー元を読めないとコピー先が消えます。Node.js 22・24・26でcopyFileと比べ、一時ファイルとrenameで守るコードを試します。",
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
  "reviewScope": "macOS 27.2.1（Apple M2）のAPFSでNode.js 22.24.0、24.24.0、26.15.1を実行しました。ディスク不足は32MBのディスクイメージで試しました。Linux、Windows、ネットワークファイルシステム、停電は試していません。",
  "reviewSources": [
    "https://github.com/nodejs/node/issues/68521",
    "https://github.com/nodejs/node/blob/v26.15.1/lib/internal/fs/cp/cp.js",
    "https://github.com/nodejs/node/blob/v26.15.1/src/node_file.cc",
    "https://github.com/nodejs/node/blob/v26.15.1/deps/uv/src/unix/fs.c",
    "https://nodejs.org/docs/latest-v26.x/api/fs.html"
  ]
}
---

新しい設定ファイルで古いファイルを上書きしようとして、コピーに失敗しました。エラーになったのだから古い設定は残っていそうですが、`fs.cp`や`fs.cpSync`を使っていたなら、**古いファイルまで消えているかもしれません**。これらの関数は、既存のコピー先を先に削除してからコピー元を開きます。

Node.js 22.24.0、24.24.0、26.15.1で、読み取れないコピー元を使って試したところ、結果は3バージョンとも同じでした。

- `copyFileSync`、`fs.promises.copyFile`：`EACCES`で失敗し、**既存ファイルは残ります**。
- `cpSync`、`fs.promises.cp`、コールバック版の`fs.cp`：同じく`EACCES`で失敗しますが、**既存ファイルは消えます**。

だからといって、`copyFile`がいつも安全なわけではありません。書き込みの途中でディスクがいっぱいになると、`copyFile`もコピー先を削除しました。どちらの場合も既存ファイルを守れたのは、[一時ファイルにコピーしてから`rename`で置き換える方法](#fixes)でした。

この記事のきっかけは、2026年12月22日に登録された[Node.jsのissue #68521](https://github.com/nodejs/node/issues/68521)です。12月26日に確認した時点でissueは開いたままで、修正を申し出るコメントが1件あるほかは、Node.jsチームの回答も関連PRもありませんでした。確定したバグではなく、**報告と自分で再現した結果**として読んでください。

実験は2026年12月26日にmacOS 27.2.1（Apple M2）で行いました。サンプルがファイルを削除・上書きするのは、自分で作った一時フォルダーと専用ディスクイメージの中だけです。

## 原因：処理の順序が違う

![既存のコピー先ファイルがあり、コピー元を読めないときの3つの経路。copyFileはコピー元を開くのに失敗し、コピー先に触れないので既存ファイルが残る。cpはコピー先を先に削除してからコピー元を開くのに失敗し、ファイルが消える。replaceFileは一時ファイルへのコピーに失敗すると一時ファイルだけを片付け、renameをしないので既存ファイルが残る。](/assets/img/architecture/2026-12-26-node-fs-cp-deletes-destination-ja.svg)

図はファイル1つをコピーする場合です。フォルダーは[後半](#folders)で別に扱います。順序はv26.15.1のソースで確認しました。

- `fs.promises.cp`とコールバック版の`fs.cp`：[`cp.js`の`mayCopyFile()`](https://github.com/nodejs/node/blob/v26.15.1/lib/internal/fs/cp/cp.js#L237)が`unlink(dest)`を呼んでから`copyFile()`を呼びます。
- `cpSync`：[`node_file.cc`の`CpSyncOverrideFile()`](https://github.com/nodejs/node/blob/v26.15.1/src/node_file.cc#L5230)がコピー先を削除してからコピーします。
- `copyFile`系：[libuv](https://github.com/nodejs/node/blob/v26.15.1/deps/uv/src/unix/fs.c)がコピー元を先に開きます。ここで失敗すれば、コピー先は開かれません。

22.24.0と24.24.0のソースも同じ順序で、12月26日の`main`ブランチでも変わっていませんでした。

## 5つのAPIを比べる

必要なのはNode.js 22以降だけです。ファイルを1つのフォルダーにまとめ、**一般ユーザーで実行してください**。rootはパーミッションが`000`のファイルも読めるため、この失敗を再現できません。そのため、パーミッションを利用するサンプルはrootで実行するとすぐに終了します。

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

v26.15.1の出力の先頭部分です。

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

残りの条件も含めると次のとおりです。`copyFile`系の2つは常に同じ結果で、`cp`系の3つも同様でした。

| 条件 | `copyFile`系 | `cp`系 |
| --- | --- | --- |
| 読み取れるコピー元（対照） | 成功、新しい内容 | 成功、新しい内容 |
| コピー元を読み取れない | `EACCES`、既存を維持 | `EACCES`、**消える** |
| コピー元がない | `ENOENT`、既存を維持 | `ENOENT`、既存を維持 |
| コピー先が読み取り専用（`444`） | `EACCES`、既存を維持 | 成功、**新しい内容** |
| 読み取れないコピー元 + `COPYFILE_EXCL` | `EACCES`、既存を維持 | `EACCES`、**消える** |
| 読み取れるコピー元 + `COPYFILE_EXCL` | `EEXIST`、既存を維持 | 成功、**新しい内容** |
| 読み取れないコピー元 + `force: false` | — | エラーなし、既存を維持 |
| 読み取れないコピー元 + `force: false, errorOnExist: true` | — | `ERR_FS_CP_EEXIST`、既存を維持 |
| 読み取れないコピー元 + `errorOnExist: true` | — | `EACCES`、**消える** |

- **コピー元がまったく存在しなければ、`cp`もコピー先を残します。** 削除する前にコピー元の情報を調べるからです。パスの書き間違いだけを試して、安全だと判断しないでください。
- **`cp`では、`COPYFILE_EXCL`は既存ファイルを守りません。** コピー先があれば失敗させるフラグですが、`cp`が先にコピー先を削除してしまいます。
- **`force: false`は解決策ではありません。** 既存ファイルが残るのは、そもそも上書きしないからです。新しい内容は書き込まれず、エラーも出ません。`errorOnExist`は`force: false`と組み合わせて初めて効きます。

<a id="folders"></a>

## フォルダーのコピーが途中で失敗したら

`tree.mjs`は、ファイルが5つ入ったフォルダーを、同じファイル名の古いフォルダーに上書きします。コピー順で3番目のファイルだけを読み取れなくします。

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

`node tree.mjs`の出力です。左からコピーされた順に並んでいます。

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

`fs.promises.cp`が失敗したフォルダーには、**新しいファイル2つ、消えたファイル1つ、古いファイル2つ**が混在しました。コピー済みのファイルは元に戻りません。順序はファイルシステムが返す順で、ここでは名前順ではなく、ほかの環境では変わる可能性があります。

`cpSync`は違いました。フォルダーのコピーでは失敗したファイルの古い内容が残りましたが、すべてのファイルを通す`filter`を1つ加えると消えました。ソースを見ると、`filter`がなければC++のフォルダーコピーが`copy_file()`で上書きし、あればファイルごとに先ほどの`CpSyncOverrideFile()`を呼びます。古いファイルが残っても、新旧のファイルが混在したフォルダーになる点は同じです。

<a id="disk-full"></a>

## copyFileも安全ではない場合：ディスク不足

[Node.jsのドキュメント](https://nodejs.org/docs/latest-v26.x/api/fs.html#fspromisescopyfilesrc-dest-mode)には、`copyFile`は原子性を保証せず、コピー先を書き込み用に開いた後でエラーが起きるとコピー先の削除を試みる、と書かれています。これを32MBのディスクイメージの中で確かめました。1MBの古いファイルを40MBのコピー元で上書きし、容量不足を起こします。このサンプルには次の節の`safe-copy.mjs`も必要です。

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

`disk-full.sh`はmacOS専用です。ディスクイメージを作り、終わったら取り外して削除します。`disk-full.mjs`は直接実行せず、このスクリプトから実行してください。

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

`bash disk-full.sh`の出力です。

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

- `copyFile`系と`fs.promises.cp`はコピー先を削除しました。
- **`cpSync`は書きかけのファイルを残しました。** コピー元は41,943,040バイトですが、31,457,280バイトで途切れています。ファイルの有無だけを確認すると、正常だと勘違いしやすい状態です。
- 一時ファイルを使う`replaceFile`だけが、古い内容を完全に残しました。

コピーの前に`fs.access()`で読み取り権限を確認しても、このような途中の失敗は防げません。

<a id="fixes"></a>

## 対策：コピーを終えてから置き換える

新しいファイルが完成するまで、既存ファイルには触れません。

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

一時ファイルは**コピー先と同じフォルダー**に作ります。先ほどの実験の最後の行のとおり、ファイルシステムをまたぐ`rename`は`EXDEV`で失敗するので、`os.tmpdir()`には作らないでください。`COPYFILE_EXCL`は、一時ファイル名がすでに使われていた場合に、ほかのファイルを上書きしないためのものです。

`replaceDir`は先に空の場所へコピーするため、`cp`が行うはずのコピー元とコピー先の比較を自分で行う必要があります。この確認がないと、コピー元のパスを誤ってファイルにした場合、コピー先のフォルダーがエラーなしでそのファイルに変わってしまいます。そこで、どちらかがフォルダーでない場合や、互いに重なっている場合は中止します。

`safe-test.mjs`では、失敗後の状態と、`copyFile`や`cp`との違いを確認します。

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

`node safe-test.mjs`の出力です。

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

この実験では、ファイルもフォルダーも失敗したときは古い内容のままで、一時ファイルは残りませんでした。切り替える前に知っておきたい違いもあります。

- **パーミッション：** 3つとも、コピー先のパーミッションがコピー元のものに変わります。コピー先のものを維持するには、`rename`の前に一時ファイルへ`chmod`を実行します。所有者、ACL、拡張属性は試していません。
- **読み取り専用のコピー先：** `copyFile`は`EACCES`で止まりますが、`replaceFile`は`cp`と同じく置き換えます。`rename`に必要なのはファイルではなくフォルダーの書き込み権限だからです。
- **シンボリックリンク：** コピー先がリンクの場合、`copyFile`と`replaceFile`はリンク先のファイルを変更します。`cp`はリンク自体を通常のファイルに置き換えます。リンク先のファイルが存在しない場合は、`replaceFile`もリンクを通常のファイルに置き換えます。
- **ハードリンク：** `rename`は新しいファイルに差し替えるので、別名のハードリンクには古い内容が残ります。`cp`も同じです。
- **フォルダー内の相対リンク：** `cp`は既定で、コピー元フォルダーを指す絶対パスに書き換えます。コピー元を削除するとリンクが切れるため、`replaceDir`では`verbatimSymlinks: true`を使います。
- **コピー先にしかないファイル：** `cp`はフォルダーを統合しますが、`replaceDir`は丸ごと置き換えるので`only-in-dest`は消えました。アップロードされたファイルやログが混ざったフォルダーには使わないでください。

ディスクには、新旧の両方が収まる空き容量が必要です。`replaceDir`が置き換えの後に古いフォルダーを削除できなかった場合は、エラーではなく警告を出し、古いフォルダーは`.old`で終わる名前で残ります。途中でプロセスが強制終了されると、後片付けのコードは実行されません。v26.15.1で300MBのファイルをコピーしている途中に`SIGKILL`で終了させると、古いファイルは無事でしたが`.tmp`ファイルが残りました。また、このコードは`fsync`を呼びません。**`rename`を使うだけでは、停電後の状態までは保証されません**。これは試してもいません。

### フォルダーの置き換えには隙間がある

`replaceDir`は、古いフォルダーを退避し、新しいフォルダーを入れるために`rename`を2回実行します。その間、コピー先のフォルダーは存在しません。`swap-gap.mjs`は置き換えを300回繰り返し、その間に別スレッドが同じファイルを読み続けます。名前を固定したシンボリックリンクを1回の`rename`で切り替える方法と比べます。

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

`node swap-gap.mjs`の出力です。

```text
Node.js v26.15.1
replaceDir (two renames): 300 swaps, 48525 reads, 10622 found nothing
symlink switch (one rename): 300 swaps, 3329 reads, 0 found nothing
```

フォルダーを2回`rename`するほうでは、ファイルが見つからない読み取りが発生し、リンクを切り替えるほうでは一度もありませんでした。休みなく置き換える実験なので、この割合は実際のデプロイの失敗率ではありません。読み取り回数も実行のたびに変わります。

サービスが読んでいるフォルダーなら、`releases/v2`のような新しいフォルダーにすべてコピーしてから、`current`リンクだけを切り替えるほうがよいでしょう。ただし、切り替えの瞬間に複数のファイルを順に読んでいたプロセスは、2つのバージョンを混ぜて読む可能性があります。2回の`rename`の間にプロセスが落ちると、コピー先はないままになり、古いフォルダーは`.old`で終わる名前で残ります。

## 自分のコードから探す

プロジェクトのフォルダーで`cp`の呼び出しを探します。

```sh
grep -rnE --include='*.[jt]s' --include='*.[jt]sx' --include='*.[cm][jt]s' --exclude-dir=node_modules '\b(cp|cpSync)\(' .
```

別名でimportした呼び出しは見逃しますし、同じ名前の無関係な関数が出ることもあります。見つかった呼び出しごとに、次の点を確認します。

1. コピー先がすでに存在する可能性はあるか。いつも新しいフォルダーにコピーするなら、この問題とは無関係です。
2. コピー先を作り直せるか。ビルド結果なら再ビルドできますが、設定やバックアップはそうはいきません。
3. 失敗しても古いファイルで動き続けられると想定しているか。そうなら、`replaceFile`や`replaceDir`の方法に変えます。

`fs-extra`を使っているなら、`copy`と`copySync`も探してください。11.4.1をNode.js 26.15.1で実行し、読み取れないファイル1つをコピーすると、どちらも`EACCES`で失敗し、コピー先は消えました。

コピーが成功した後、内容まで正しいか確かめる方法は、[元のファイルとコピーをハッシュで照合する記事](/ja/posts/2026-12-20-immich-backup-file-check/)を参考にしてください。

## まとめ

- ファイル1つを上書きするなら、`replaceFile`のように同じフォルダーの一時ファイルへコピーしてから`rename`します。`cp`を`copyFile`に変えるだけでは、読み取りの失敗には対応できますが、ディスク不足は防げません。
- フォルダーは、新しいフォルダーにすべてコピーしてから置き換えます。わずかな空白も許されないなら、リンクを切り替えます。
- `cp`が失敗したら、コピー先が元のままだと考えず、存在するかと内容が無事かの両方を確認します。

試したのはmacOSのAPFSだけです。Linux、Windows、ネットワークファイルシステムでは結果が違う可能性があります。特に、ディスク不足のときの`cpSync`の結果は、プラットフォームのC++標準ライブラリに左右されます。適用する前に、[issue #68521](https://github.com/nodejs/node/issues/68521)に新しい回答がないか確認してください。
