---
kind: "post"
updatedAt: "2026-12-16T02:34:53Z"
publishedAt: "2026-11-27T10:18:02+09:00"
language: "en"
translationKey: "2026-11-27-docker-desktop-mac-disk-space"
routeSlug: "2026-11-27-docker-desktop-mac-disk-space"
title: "Why does free space on my Mac stay the same after clearing Docker’s cache?"
description: "Measure reclaimable build cache, blocks allocated to Docker.raw, and space available on the Mac volume separately."
categories: ["tips"]
tags: ["docker","macos","disk-usage"]
reviewScope: "I ran the temporary file experiment on macOS with Python. The Docker measurements were read-only. I did not prune the cache."
reviewSources: ["https://docs.python.org/3.13/library/os.html#os.stat_result.st_blocks", "https://docs.docker.com/desktop/troubleshoot-and-support/faqs/macfaqs/","https://docs.docker.com/reference/cli/docker/buildx/du/","https://docs.docker.com/reference/cli/docker/buildx/prune/","https://docs.docker.com/reference/cli/docker/system/df/"]
---

Docker measures reclaimable space inside its virtual machine, where it stores images and caches. macOS measures free space on the host filesystem, which includes the blocks allocated to the VM’s disk image, `Docker.raw`. A layer shared with an image can stay on disk after its build cache entry is removed. [Docker Desktop FAQ](https://docs.docker.com/desktop/troubleshoot-and-support/faqs/macfaqs/) · [Buildx du](https://docs.docker.com/reference/cli/docker/buildx/du/)

## Where is each number measured?

With Docker Desktop running on the Mac, check the local context and builder. An asterisk marks the selected builder in the list.

```sh
docker context show
docker buildx ls
docker system df -v
docker buildx du
df -k /
```

![Read the engine’s disk usage, then the selected builder’s cache, then the Mac filesystem’s available space.](/assets/img/architecture/docker-desktop-mac-disk-space-en.svg)

The first usage report covers images, containers, volumes and build cache. In the second, `Reclaimable` refers to the selected builder’s cache. In the last command, `Available` is the free space on the Mac’s root filesystem in KiB. [Docker system df](https://docs.docker.com/reference/cli/docker/system/df/)

## How much space does Docker.raw occupy?

Find the disk image location under Settings → Resources → Advanced in Docker Desktop and adjust the example path to point to the file. In `ls -klsh`, the first column shows allocated space in KiB and the size column shows logical size. The last command checks the filesystem containing the image, even if it is on another volume.

```sh
image="$HOME/Library/Containers/com.docker.docker/Data/vms/0/data/Docker.raw"
ls -klsh "$image"
stat -f 'bytes=%z blocks=%b' "$image"
df -k "$image"
```

In a read-only check on a local Mac, `desktop-linux` reported 61.76 MB of reclaimable build cache. The disk image had a logical size of 63,999,836,160 bytes and occupied 12,272,488 blocks of 512 bytes each, about 6.28 GB.

To clear only build cache, check the selected builder first. Compare the same readings just before cleanup and a few minutes later. This check did not delete cache or measure how much space the Mac recovered. [Buildx prune](https://docs.docker.com/reference/cli/docker/buildx/prune/)

[Related article · Measuring a Mac disk cleanup with du and df](../2026-11-27-mac-disk-cleanup-du-df/)

## Why can allocation grow while file length stays fixed?

Leave Docker.raw untouched. Use Python to set the length of a temporary file to 64 MiB, then write 1 MiB at each end. The middle 62 MiB stays unwritten. The first column gives the file length and the second gives the allocation, both in bytes.

![Writing 1 MiB at each end of a 64 MiB file increases allocation from 1 MiB to 2 MiB.](/assets/img/architecture/sparse-mac-en.svg)

```python
from tempfile import TemporaryFile
import os

with TemporaryFile() as f:
    f.truncate(64 * 1024**2)
    for offset in (0, 63 * 1024**2):
        f.seek(offset)
        f.write(b"x" * 1024**2)
        f.flush()
        os.fsync(f.fileno())
        s = os.fstat(f.fileno())
        print(s.st_size, s.st_blocks * 512)
```

I ran this on macOS 27.2.1 with Python 3.13.0.

```text
67108864 1048576
67108864 2097152
```

On this Mac the second write added 1 MiB to the allocation while the length stayed fixed. Filesystems can allocate unwritten regions differently. See [Python file statistics](https://docs.python.org/3.13/library/os.html#os.stat_result.st_blocks) for the block unit.

Compare `blocks` for the same image path before and after cleanup. A drop of 2,048 blocks means the image allocation fell by 1 MiB. If available space in `df -k "$image"` stays flat, repeat the measurement after builds or downloads on that volume finish. This experiment does not measure how quickly Docker reclaims cache.
