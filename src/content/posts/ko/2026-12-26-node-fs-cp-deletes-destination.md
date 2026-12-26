---
{
  "language": "ko",
  "translationKey": "2026-12-26-node-fs-cp-deletes-destination",
  "routeSlug": "2026-12-26-node-fs-cp-deletes-destination",
  "title": "복사에 실패했는데 기존 파일까지 사라졌다: Node.js fs.cp와 copyFile의 차이",
  "description": "Node.js의 fs.cp는 기존 파일을 먼저 지우고 복사하므로 원본을 읽지 못하면 대상이 사라집니다. Node.js 22·24·26에서 copyFile과 비교하고, 임시 파일과 rename으로 기존 파일을 지키는 코드를 시험합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2)의 APFS에서 Node.js 22.24.0, 24.24.0, 26.15.1을 실행했습니다. 디스크 부족은 32MB 디스크 이미지에서 시험했습니다. Linux, Windows, 네트워크 파일 시스템, 전원 장애는 시험하지 않았습니다.",
  "reviewSources": [
    "https://github.com/nodejs/node/issues/68521",
    "https://github.com/nodejs/node/blob/v26.15.1/lib/internal/fs/cp/cp.js",
    "https://github.com/nodejs/node/blob/v26.15.1/src/node_file.cc",
    "https://github.com/nodejs/node/blob/v26.15.1/deps/uv/src/unix/fs.c",
    "https://nodejs.org/docs/latest-v26.x/api/fs.html"
  ]
}
---

설정 파일을 새 파일로 덮어쓰다 복사가 실패했습니다. 오류가 났으니 옛 설정은 그대로일 것 같지만, `fs.cp`나 `fs.cpSync`를 썼다면 **옛 파일까지 사라졌을 수 있습니다**. 이 함수들은 기존 대상을 먼저 지우고 나서 원본을 엽니다.

Node.js 22.24.0, 24.24.0, 26.15.1에서 읽을 수 없는 원본으로 시험한 결과는 세 버전이 같았습니다.

- `copyFileSync`, `fs.promises.copyFile`: `EACCES`로 실패하고 **기존 파일이 남습니다**.
- `cpSync`, `fs.promises.cp`, 콜백 `fs.cp`: 똑같이 `EACCES`로 실패하지만 **기존 파일이 없어집니다**.

그렇다고 `copyFile`이 늘 안전하지는 않습니다. 쓰는 도중 디스크가 가득 차자 `copyFile`도 대상을 지웠습니다. 두 경우 모두 기존 파일을 지킨 방법은 [임시 파일에 복사한 뒤 `rename`으로 바꾸는 것](#fixes)이었습니다.

이 글은 2026년 12월 22일 등록된 [Node.js 이슈 #68521](https://github.com/nodejs/node/issues/68521)에서 출발했습니다. 12월 26일에 확인했을 때 이슈는 열려 있었고, 고쳐 보겠다는 댓글 하나 외에 Node.js 팀의 답이나 연결된 PR은 없었습니다. 확정된 버그가 아니라 **제보와 직접 재현한 결과**로 읽어 주세요.

실습은 2026년 12월 26일 macOS 27.2.1(Apple M2)에서 했습니다. 예제는 새로 만든 임시 폴더와 전용 디스크 이미지 안에서만 파일을 지우고 덮어씁니다.

## 원인: 지우는 순서가 다르다

![기존 대상 파일이 있고 원본을 읽을 수 없을 때의 세 경로. copyFile은 원본 열기에 실패하고 대상은 건드리지 않아 기존 파일이 남는다. cp는 대상을 먼저 지운 뒤 원본 열기에 실패해 파일이 사라진다. replaceFile은 임시 파일로 복사하다 실패하면 임시 파일만 정리하고 rename을 하지 않아 기존 파일이 남는다.](/assets/img/architecture/2026-12-26-node-fs-cp-deletes-destination-ko.svg)

그림은 파일 하나를 복사할 때입니다. 폴더는 [뒤에서](#folders) 따로 다룹니다. v26.15.1 소스에서 순서를 확인했습니다.

- `fs.promises.cp`와 콜백 `fs.cp`: [`cp.js`의 `mayCopyFile()`](https://github.com/nodejs/node/blob/v26.15.1/lib/internal/fs/cp/cp.js#L237)이 `unlink(dest)`를 부른 다음 `copyFile()`을 부릅니다.
- `cpSync`: [`node_file.cc`의 `CpSyncOverrideFile()`](https://github.com/nodejs/node/blob/v26.15.1/src/node_file.cc#L5230)이 대상을 지운 다음 복사합니다.
- `copyFile` 계열: [libuv](https://github.com/nodejs/node/blob/v26.15.1/deps/uv/src/unix/fs.c)가 원본을 먼저 엽니다. 여기서 실패하면 대상은 열지도 않습니다.

22.24.0과 24.24.0의 소스도 순서가 같았고, 12월 26일의 `main` 브랜치에서도 바뀌지 않았습니다.

## 다섯 API 비교하기

Node.js 22 이상만 있으면 됩니다. 파일을 한 폴더에 모아 두고, **일반 사용자로 실행하세요.** root는 권한이 `000`인 파일도 읽을 수 있어 이 실패가 재현되지 않습니다. 그래서 권한을 이용하는 예제는 root면 바로 종료합니다.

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

v26.15.1의 출력 앞부분입니다.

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

나머지 조건까지 정리하면 다음과 같습니다. `copyFile` 2종과 `cp` 3종은 각각 결과가 같았습니다.

| 조건 | `copyFile` 계열 | `cp` 계열 |
| --- | --- | --- |
| 정상 원본(대조군) | 성공, 새 내용 | 성공, 새 내용 |
| 원본을 읽을 수 없음 | `EACCES`, 기존 유지 | `EACCES`, **사라짐** |
| 원본이 없음 | `ENOENT`, 기존 유지 | `ENOENT`, 기존 유지 |
| 대상이 읽기 전용(`444`) | `EACCES`, 기존 유지 | 성공, **새 내용** |
| 읽을 수 없는 원본 + `COPYFILE_EXCL` | `EACCES`, 기존 유지 | `EACCES`, **사라짐** |
| 정상 원본 + `COPYFILE_EXCL` | `EEXIST`, 기존 유지 | 성공, **새 내용** |
| 읽을 수 없는 원본 + `force: false` | — | 오류 없음, 기존 유지 |
| 읽을 수 없는 원본 + `force: false, errorOnExist: true` | — | `ERR_FS_CP_EEXIST`, 기존 유지 |
| 읽을 수 없는 원본 + `errorOnExist: true` | — | `EACCES`, **사라짐** |

- **원본이 아예 없으면 `cp`도 대상을 남깁니다.** 지우기 전에 원본의 정보를 확인하기 때문입니다. 경로 오타만 시험해 보고 안전하다고 판단하면 안 됩니다.
- **`cp`에서는 `COPYFILE_EXCL`이 기존 파일을 지켜 주지 않습니다.** 이 플래그는 대상이 있으면 실패하라는 뜻이지만, `cp`가 대상을 먼저 지우니 걸릴 것이 없습니다.
- **`force: false`는 해결책이 아닙니다.** 기존 파일이 남는 것은 덮어쓰기를 아예 하지 않아서입니다. 새 내용도 들어가지 않고 오류도 없습니다. `errorOnExist`는 `force: false`와 함께 써야 효과가 있습니다.

<a id="folders"></a>

## 폴더를 복사하다 중간에 실패하면

`tree.mjs`는 파일 5개가 든 폴더를 같은 이름의 옛 폴더에 덮어씁니다. 복사 순서로 세 번째인 파일만 읽을 수 없게 만듭니다.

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

`node tree.mjs`의 출력입니다. 왼쪽부터 복사된 순서입니다.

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

`fs.promises.cp`가 실패한 폴더에는 **새 파일 2개, 사라진 파일 1개, 옛 파일 2개**가 섞였습니다. 이미 복사한 파일을 되돌리지는 않습니다. 순서는 파일 시스템이 돌려주는 순서라 이름순이 아니었고, 다른 환경에서는 달라질 수 있습니다.

`cpSync`는 달랐습니다. 폴더를 복사할 때는 실패한 파일의 옛 내용이 남았지만, 모든 파일을 통과시키는 `filter`를 하나 넣자 사라졌습니다. 소스를 보면 `filter`가 없을 때는 C++의 폴더 복사가 `copy_file()`로 덮어쓰고, 있으면 파일마다 앞의 `CpSyncOverrideFile()`을 부릅니다. 옛 파일이 남더라도 새 파일과 섞인 폴더인 것은 같습니다.

<a id="disk-full"></a>

## copyFile도 안전하지 않은 경우: 디스크 부족

[Node.js 문서](https://nodejs.org/docs/latest-v26.x/api/fs.html#fspromisescopyfilesrc-dest-mode)는 `copyFile`의 원자성을 보장하지 않으며, 대상을 쓰기용으로 연 뒤 오류가 나면 대상을 지우려 시도한다고 설명합니다. 이를 32MB 디스크 이미지 안에서 확인했습니다. 1MB짜리 옛 파일을 40MB 원본으로 덮어써 공간 부족을 일으킵니다. 이 예제는 뒤에 나오는 `safe-copy.mjs`도 필요합니다.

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

`disk-full.sh`는 macOS 전용입니다. 디스크 이미지를 만들고, 끝나면 분리해 지웁니다. `disk-full.mjs`는 직접 실행하지 말고 이 스크립트로 실행하세요.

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

`bash disk-full.sh`의 출력입니다.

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

- `copyFile` 계열과 `fs.promises.cp`는 대상을 지웠습니다.
- **`cpSync`는 덜 쓰인 파일을 남겼습니다.** 원본은 41,943,040바이트인데 31,457,280바이트에서 끊겼습니다. 파일이 있는지만 확인하면 정상으로 착각하기 쉽습니다.
- 임시 파일을 쓰는 `replaceFile`만 옛 내용을 온전히 남겼습니다.

복사하기 전에 `fs.access()`로 읽기 권한을 확인해도 이런 도중 실패는 막지 못합니다.

<a id="fixes"></a>

## 대책: 다 복사한 다음 바꾸기

기존 파일은 새 파일이 완성될 때까지 건드리지 않습니다.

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

임시 파일은 **대상과 같은 폴더**에 만듭니다. 위 실험의 마지막 줄처럼 다른 파일 시스템에서는 `rename`이 `EXDEV`로 실패하므로 `os.tmpdir()`에 만들면 안 됩니다. `COPYFILE_EXCL`은 임시 이름이 이미 있을 때 남의 파일을 덮어쓰지 않게 합니다.

`replaceDir`은 빈 자리에 먼저 복사하므로, `cp`가 해 주던 원본과 대상의 비교를 직접 해야 합니다. 이 검사가 없으면 원본 경로를 파일로 잘못 적었을 때 대상 폴더가 오류 없이 그 파일로 바뀝니다. 그래서 원본이나 대상이 폴더가 아니거나 서로 겹치면 멈춥니다.

`safe-test.mjs`로 실패했을 때의 상태와 `copyFile`·`cp`와 달라지는 점을 함께 확인합니다.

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

`node safe-test.mjs`의 출력입니다.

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

이 시험에서는 파일도 폴더도 실패하면 옛 내용이 그대로였고 임시 파일은 남지 않았습니다. 바꿔 쓰기 전에 알아 둘 차이도 있습니다.

- **권한:** 셋 다 대상의 권한이 원본의 권한으로 바뀝니다. 대상의 권한을 유지하려면 `rename` 전에 임시 파일에 `chmod`를 해야 합니다. 소유자, ACL, 확장 속성은 시험하지 않았습니다.
- **읽기 전용 대상:** `copyFile`은 `EACCES`로 멈추지만 `replaceFile`은 `cp`처럼 바꿉니다. `rename`에는 파일이 아니라 폴더의 쓰기 권한이 필요하기 때문입니다.
- **심볼릭 링크:** 대상이 링크면 `copyFile`과 `replaceFile`은 링크가 가리키는 파일을 바꿉니다. `cp`는 링크 자체를 일반 파일로 바꿉니다. 가리키는 파일이 없는 링크라면 `replaceFile`도 링크를 일반 파일로 바꿉니다.
- **하드 링크:** `rename`은 새 파일로 갈아 끼우므로 다른 이름의 하드 링크에는 옛 내용이 남습니다. `cp`도 마찬가지입니다.
- **폴더 안의 상대 링크:** `cp`의 기본값은 링크를 원본 폴더의 절대 경로로 바꿉니다. 원본을 지우면 깨지므로 `replaceDir`은 `verbatimSymlinks: true`를 씁니다.
- **대상에만 있던 파일:** `cp`는 폴더를 합치지만 `replaceDir`은 통째로 바꾸므로 `only-in-dest`가 없어졌습니다. 업로드 파일이나 로그가 섞인 폴더에는 쓰지 마세요.

디스크에는 옛 파일과 새 파일이 함께 들어갈 공간이 있어야 합니다. `replaceDir`이 교체를 마친 뒤 옛 폴더를 지우지 못하면 오류 대신 경고를 남기고, 옛 폴더는 `.old`로 끝나는 이름으로 남습니다. 도중에 프로세스가 강제 종료되면 정리 코드가 실행되지 않습니다. v26.15.1로 300MB 파일을 복사하다 `SIGKILL`로 끝내 보니 옛 파일은 온전했지만 `.tmp` 파일이 남았습니다. 또 이 코드는 `fsync`를 하지 않습니다. **`rename`을 썼다고 전원 장애 뒤의 상태까지 보장되지는 않으며**, 시험하지도 않았습니다.

### 폴더 교체에는 빈틈이 있다

`replaceDir`은 옛 폴더를 치우고 새 폴더를 넣느라 `rename`을 두 번 합니다. 그 사이에는 대상 폴더가 없습니다. `swap-gap.mjs`는 교체를 300번 반복하는 동안 다른 스레드에서 같은 파일을 계속 읽습니다. 이름이 고정된 심볼릭 링크를 `rename` 한 번으로 바꾸는 방식과 비교합니다.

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

`node swap-gap.mjs`의 출력입니다.

```text
Node.js v26.15.1
replaceDir (two renames): 300 swaps, 48525 reads, 10622 found nothing
symlink switch (one rename): 300 swaps, 3329 reads, 0 found nothing
```

폴더를 두 번 `rename`한 쪽에서는 파일을 찾지 못한 읽기가 나왔고, 링크를 바꾼 쪽에서는 한 번도 없었습니다. 쉬지 않고 교체한 시험이라 이 비율이 실제 배포의 실패율은 아닙니다. 읽기 횟수도 실행할 때마다 달라집니다.

서비스가 읽고 있는 폴더라면 `releases/v2`처럼 새 폴더에 모두 복사한 뒤 `current` 링크만 바꾸는 편이 낫습니다. 다만 링크가 바뀌는 순간 여러 파일을 차례로 읽던 프로세스는 두 버전을 섞어 읽을 수 있습니다. 두 `rename` 사이에 프로세스가 죽으면 대상은 없는 채로 남고, 옛 폴더는 `.old`로 끝나는 이름에 있습니다.

## 내 코드에서 찾기

프로젝트 폴더에서 `cp` 호출을 찾습니다.

```sh
grep -rnE --include='*.[jt]s' --include='*.[jt]sx' --include='*.[cm][jt]s' --exclude-dir=node_modules '\b(cp|cpSync)\(' .
```

이름을 바꿔 import한 호출은 놓치고, 이름만 같은 다른 함수도 나올 수 있습니다. 찾은 호출마다 이렇게 봅니다.

1. 대상이 이미 있을 수 있는가? 늘 새 폴더에 복사한다면 이 문제와 무관합니다.
2. 대상을 다시 만들 수 있는가? 빌드 결과라면 다시 빌드하면 되지만, 설정과 백업은 그렇지 않습니다.
3. 실패한 뒤 옛 파일로 계속 동작한다고 가정하는가? 그렇다면 `replaceFile`이나 `replaceDir` 방식으로 바꿉니다.

`fs-extra`를 쓴다면 `copy`와 `copySync`도 찾으세요. 11.4.1을 Node.js 26.15.1에서 실행해 읽을 수 없는 원본으로 파일 하나를 복사하니 둘 다 `EACCES`로 실패하고 대상이 사라졌습니다.

복사는 성공했지만 내용까지 맞는지 확인하려면 [원본과 사본을 해시로 대조하는 글](/ko/posts/2026-12-20-immich-backup-file-check/)을 참고하세요.

## 정리

- 파일 하나를 덮어쓴다면 `replaceFile`처럼 같은 폴더의 임시 파일에 복사한 뒤 `rename`합니다. `cp`를 `copyFile`로 바꾸기만 하면 읽기 실패에는 도움이 되지만 디스크 부족은 막지 못합니다.
- 폴더는 새 폴더에 모두 복사한 다음 교체합니다. 잠깐의 공백도 안 된다면 링크를 바꿉니다.
- `cp`가 실패했다면 대상이 그대로라고 가정하지 말고, 있는지와 내용이 온전한지 모두 확인합니다.

macOS의 APFS에서만 시험했습니다. Linux와 Windows, 네트워크 파일 시스템에서는 결과가 다를 수 있습니다. 특히 `cpSync`의 디스크 부족 결과는 플랫폼의 C++ 표준 라이브러리에 따라 달라집니다. 적용하기 전에 [이슈 #68521](https://github.com/nodejs/node/issues/68521)에 새 답이 있는지 확인하세요.
