---
{
  "language": "en",
  "translationKey": "2026-12-20-immich-backup-file-check",
  "routeSlug": "2026-12-20-immich-backup-file-check",
  "title": "Does an Immich database backup include photos? Check a copy with Python",
  "description": "Compare relative paths and SHA-256 digests to find missing, extra and changed files even when two folders have the same file count and byte total.",
  "categories": [
    "security"
  ],
  "tags": [
    "immich",
    "python",
    "backup",
    "sha256"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T15:41:59+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked the official backup guide and reproduced file differences and recovery with Python 3.13.0.",
  "reviewSources": [
    "https://docs.immich.app/administration/backup-and-restore/",
    "https://docs.python.org/3/library/hashlib.html#hashlib.file_digest",
    "https://github.com/immich-app/immich"
  ]
}
---

Immich created a database dump last night. Can you delete the photos on your phone? A dump alone cannot recover the originals. The [Immich backup guide](https://docs.immich.app/administration/backup-and-restore/) explains that automatic dumps go to `UPLOAD_LOCATION/backups`. Keep separate copies of your photos and videos.

Both folders in this lab hold two files totaling eight bytes. In the copy, one file has a different name and the other has a different last byte. Can we spot both changes without relying on totals?

## Why compare paths first?

A relative path works even when the disks have different mount points. Comparing only a set of hashes would hide the difference between b.jpg and c.jpg because they contain identical bytes.

![Relative paths, then SHA-256 for matching paths, then missing, extra or changed files](/assets/img/architecture/2026-12-20-immich-backup-file-check-en.svg)

## Build a mismatch in a temporary folder

Save the script as check.py and run `python3 check.py` with Python 3.11 or later. It reads files with [file_digest](https://docs.python.org/3/library/hashlib.html#hashlib.file_digest). Each .jpg is a four-byte stand-in. You need no photos or Immich server. The temporary directory disappears on exit.

```python
from hashlib import file_digest
from pathlib import Path
from tempfile import TemporaryDirectory


def inventory(root):
    files = {}
    for path in sorted(root.rglob("*")):
        if path.is_file():
            with path.open("rb") as f:
                files[path.relative_to(root)] = file_digest(f, "sha256").digest()
    return files


def compare(src, dst):
    a, b = inventory(src), inventory(dst)
    for root, files in [(src, a), (dst, b)]:
        size = sum((root / key).stat().st_size for key in files)
        print(root.name, len(files), size)
    for key in sorted(a.keys() | b.keys()):
        if key not in b:
            print("missing", key)
        elif key not in a:
            print("extra", key)
        elif a[key] != b[key]:
            print("changed", key)
    print("equal", a == b)


with TemporaryDirectory() as tmp:
    src, dst = Path(tmp) / "source", Path(tmp) / "copy"
    for root in (src, dst):
        (root / "upload").mkdir(parents=True)
    (src / "upload/a.jpg").write_bytes(b"ABCD")
    (src / "upload/b.jpg").write_bytes(b"1234")
    (dst / "upload/a.jpg").write_bytes(b"ABCE")
    (dst / "upload/c.jpg").write_bytes(b"1234")
    compare(src, dst)
    (dst / "upload/c.jpg").rename(dst / "upload/b.jpg")
    (dst / "upload/a.jpg").write_bytes(b"ABCD")
    compare(src, dst)
```

## Observed output on Python 3.13.0

```text
source 2 8
copy 2 8
changed upload/a.jpg
missing upload/b.jpg
extra upload/c.jpg
equal False
source 2 8
copy 2 8
equal True
```

![Two path differences and one content change disappear after correcting the copy](/assets/img/architecture/2026-12-20-immich-backup-file-check-terminal.png)

The last byte of a.jpg changes from D to E, so the script reports changed. A single rename explains both missing b.jpg and extra c.jpg here. In a real backup, this output alone cannot establish whether a file was moved or duplicated. Check the source and copy logs before removing anything marked extra.

## Before you restore

Compare read-only snapshots from the same point in time. Uploads during a scan can look like missing files. This example assumes small folders without symlinks. It reads every file, keeps one digest per path in memory and ignores permissions and empty directories.

equal True covers the paths and bytes read by this script. We did not install Immich or restore a database. Before relying on a backup, restore the dump and originals together in an isolated environment. Open an album and download an original photo or play a video.

[Related lab · Compare Docker image inventories with Trivy](/en/posts/2026-12-20-trivy-docker-image-sbom-diff/)
