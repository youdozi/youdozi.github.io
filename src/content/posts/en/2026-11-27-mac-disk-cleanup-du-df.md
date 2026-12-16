---
kind: "post"
updatedAt: "2026-12-16T02:34:53Z"
publishedAt: "2026-11-27T07:37:09+09:00"
language: "en"
translationKey: "2026-11-27-mac-disk-cleanup-du-df"
routeSlug: "2026-11-27-mac-disk-cleanup-du-df"
title: "When a Mac build ran out of space: measuring cleanup with du and df"
description: "Directory usage and free space on the data volume answered two different questions after a manual cleanup."
categories: ["tips"]
tags: ["macos", "disk-usage", "git"]
reviewScope: "I ran the temporary file experiment on macOS with Python. I compared the earlier cleanup measurements with the deployment record and Apple’s APFS documentation."
reviewSources: ["https://docs.python.org/3.13/library/os.html#os.link", "https://github.com/youdozi/youdozi.github.io/pull/202", "https://support.apple.com/ko-kr/guide/security/seca6147599e/web"]
---

The full local build of the PostgreSQL job queue article stopped when the Mac ran out of disk space. The remote checks passed and the GitHub Pages deployment succeeded. Whether an earlier worker’s `hostFault` was part of the same incident remains unknown. [Publication PR #202](https://github.com/youdozi/youdozi.github.io/pull/202)

## Which directories were safe to remove?

During a separate manual cleanup, I selected 20 directories from completed jobs. These included regenerable `dist` and `.astro` output, plus dependency and build directories from one-off checks. I excluded paths still in use.

These read-only examples assume a Git repository on macOS with both build directories at its root. From that root, `du` reports usage for each named path. `git ls-files` lists tracked files under those paths, and `git check-ignore` shows which paths match an ignore rule.

```sh
du -sh ./dist ./.astro
git ls-files -- dist .astro
git check-ignore -- dist .astro
```

An ignored directory can still contain work in progress. For each candidate, I checked that I could recreate it and that no running job was using it before selecting it for removal.

## How much space became available?

![Directory usage measured for the selected paths and free space measured on the data volume before and after cleanup](/assets/img/architecture/mac-disk-cleanup-du-df-en.svg)

The selected directories totaled 1.61 GiB. Free space on the same data volume went from 6.41 GiB before cleanup to 7.46 GiB afterward, a gain of about 1.05 GiB.

Compare the `Avail` column before and after cleanup using the command below. `df` reports free space on the filesystem containing the given path. APFS volumes in a single container can share its free space. I did not establish why the directory total differed from the observed gain in this case. [Apple’s guide to APFS space sharing](https://support.apple.com/ko-kr/guide/security/seca6147599e/web)

```sh
df -h /System/Volumes/Data
```

## Does removing one name free 1 MiB?

If a build artifact appears in two directories, check whether the paths share storage. This example works entirely inside a temporary directory. The hard link `copy.bin` gives the file a second name. The first row tests whether both paths refer to the same file. The second tests whether the original path still exists. The remaining columns give the link count and size in bytes.

![A second name keeps the 1 MiB file accessible after the original name is removed.](/assets/img/architecture/hardlink-mac-en.svg)

```python
from pathlib import Path
from tempfile import TemporaryDirectory
import os

with TemporaryDirectory() as tmp:
    a = Path(tmp) / "build.bin"
    b = Path(tmp) / "copy.bin"
    a.write_bytes(b"x" * 1048576)
    os.link(a, b)
    print(a.samefile(b), b.stat().st_nlink, b.stat().st_size)
    a.unlink()
    print(a.exists(), b.stat().st_nlink, b.stat().st_size)
```

I ran this on macOS 27.2.1 with Python 3.13.0.

```text
True 2 1048576
False 1 1048576
```

One link survives, so the 1 MiB file remains accessible. For two real candidates, run `ls -li` on both paths. If the first column shows the same inode on the same filesystem, adding the two sizes overstates potential savings. See [Python hard links](https://docs.python.org/3.13/library/os.html#os.link).

There is no evidence tying hard links to the gap between 1.61 GiB and 1.05 GiB in this incident. If the next build had required an extra 1.5 GiB, the measured gain would have left a shortfall of about 0.45 GiB.

[Compare Docker.raw length and allocated space](../2026-11-27-docker-desktop-mac-disk-space/)
