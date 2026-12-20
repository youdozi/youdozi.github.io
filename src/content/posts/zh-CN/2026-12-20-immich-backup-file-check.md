---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-immich-backup-file-check",
  "routeSlug": "2026-12-20-immich-backup-file-check",
  "title": "Immich 自动备份包含照片吗？用 Python 核对原件和副本",
  "description": "即使文件数量和总字节数相同，也能用相对路径和 SHA-256 找出缺失、多出和内容变化的文件。",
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
  "reviewScope": "核对官方备份指南，并在 Python 3.13.0 中验证模拟文件的差异和修复结果。",
  "reviewSources": [
    "https://docs.immich.app/administration/backup-and-restore/",
    "https://docs.python.org/3/library/hashlib.html#hashlib.file_digest",
    "https://github.com/immich-app/immich"
  ]
}
---

昨晚 Immich 生成了数据库备份，现在可以删除手机里的照片吗？仅凭数据库备份无法恢复原件。[Immich 官方备份指南](https://docs.immich.app/administration/backup-and-restore/)说明，自动生成的数据库备份存放在 `UPLOAD_LOCATION/backups`，照片和视频原件需要另行复制。

本次实验的两个目录各有两个文件，总大小都是 8 字节。副本中一个文件改了名，另一个只改了最后一个字节。我们来找出这两处差异。

## 为什么先比较路径

即使两块磁盘的挂载位置不同，也能以各自的目录为起点比较相对路径。只比较哈希值集合会忽略 b.jpg 和 c.jpg 的路径差异，因为它们的内容相同。

![先核对相对路径，再比较相同路径的 SHA-256，找出缺失、多出或内容变化的文件](/assets/img/architecture/2026-12-20-immich-backup-file-check-zh-CN.svg)

## 在临时目录中制造差异

将代码保存为 check.py，使用 Python 3.11 或更高版本运行 `python3 check.py`。脚本通过 [file_digest](https://docs.python.org/3/library/hashlib.html#hashlib.file_digest) 读取文件。每个 .jpg 都是 4 字节的模拟文件，无需真实照片或 Immich 服务器。退出时临时目录会自动清理。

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

## Python 3.13.0 实测输出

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

![修复副本后，两条路径差异和一处内容差异全部消失](/assets/img/architecture/2026-12-20-immich-backup-file-check-terminal.png)

a.jpg 的最后一个字节从 D 变成 E，因此显示 changed。本例中一次改名同时产生了 missing b.jpg 和 extra c.jpg 两条记录。实际备份中，仅凭这两条记录无法判断文件是移动还是复制的。请先核对源文件和复制日志，避免误删标为 extra 的文件。

## 恢复前还要检查什么

请比较同一时刻的只读快照。扫描时有新上传的文件，可能会造成文件缺失的假象。示例适用于没有符号链接的小目录，会读取所有文件并在内存中按路径保存摘要，不比较权限和空目录。

equal True 仅说明脚本读取的路径和文件内容一致。本次没有安装 Immich 或恢复数据库。正式使用备份前，应在隔离环境中一起恢复数据库和原件，再从相册下载原图或播放视频。

[相关实验 · 用 Trivy 比较 Docker 镜像的组件清单](/zh-CN/posts/2026-12-20-trivy-docker-image-sbom-diff/)
