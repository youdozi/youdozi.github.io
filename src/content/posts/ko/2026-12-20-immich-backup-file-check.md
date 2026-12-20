---
{
  "language": "ko",
  "translationKey": "2026-12-20-immich-backup-file-check",
  "routeSlug": "2026-12-20-immich-backup-file-check",
  "title": "Immich 자동 백업에 사진도 들어갈까? Python으로 원본과 사본 대조하기",
  "description": "파일 수와 전체 크기가 같아도 사본에서 사진이 사라질 수 있습니다. Python으로 상대 경로와 SHA-256을 비교해 누락, 추가, 내용 변경을 구분합니다.",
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
  "reviewScope": "공식 백업 문서를 확인하고 Python 3.13.0에서 모의 파일의 변경과 복구를 검증했습니다.",
  "reviewSources": [
    "https://docs.immich.app/administration/backup-and-restore/",
    "https://docs.python.org/3/library/hashlib.html#hashlib.file_digest",
    "https://github.com/immich-app/immich"
  ]
}
---

Immich가 어젯밤 데이터베이스 백업을 만들었다면 휴대폰 사진을 지워도 될까요? 덤프만 보고 지우면 안 됩니다. [Immich 공식 백업 가이드](https://docs.immich.app/administration/backup-and-restore/)에 따르면 자동 덤프는 `UPLOAD_LOCATION/backups`에 저장되며 사진과 영상 원본은 별도로 복사해야 합니다.

원본 두 파일과 사본 두 파일은 각각 총 8바이트입니다. 사본에서 한 파일은 이름을 바꾸고 다른 파일은 마지막 한 바이트만 바꿨습니다. 합계로는 드러나지 않는 두 문제를 찾아봅니다.

## 경로를 먼저 비교하는 이유

두 디스크의 마운트 위치가 달라도 각 폴더를 기준으로 한 경로는 비교할 수 있습니다. 반대로 해시 목록만 비교하면 내용이 같은 b.jpg와 c.jpg가 서로 다른 경로에 있다는 사실을 놓칩니다.

![상대 경로 → 같은 경로의 SHA-256 비교 → 누락·추가·내용 변경 판정](/assets/img/architecture/2026-12-20-immich-backup-file-check-ko.svg)

## 임시 폴더에서 차이 만들기

Python 3.11 이상에서 아래 코드를 check.py로 저장하고 `python3 check.py`를 실행하세요. [file_digest](https://docs.python.org/3/library/hashlib.html#hashlib.file_digest)로 파일을 읽습니다. 확장자만 jpg인 4바이트짜리 모의 파일을 사용합니다. 실제 사진이나 Immich 서버는 필요 없고 종료 시 임시 폴더는 사라집니다.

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

## Python 3.13.0에서 확인한 결과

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

![수정 전 경로 두 건과 내용 한 건의 차이가 수정 후 모두 사라진 실행 결과](/assets/img/architecture/2026-12-20-immich-backup-file-check-terminal.png)

a.jpg는 ABCD가 ABCE로 바뀌어 changed로 표시됩니다. b.jpg의 missing과 c.jpg의 extra는 이 실습에서 이름 변경 한 번으로 생긴 두 줄입니다. 실제 백업에서 같은 결과가 나와도 이동인지 복제인지 단정할 수 없습니다. extra를 바로 삭제하지 말고 원본과 복사 기록을 확인하세요.

## 복구 전에 확인할 것

실제 점검에는 같은 시점의 읽기 전용 사본을 사용하세요. 업로드 중에 목록을 만들면 복사 시점 차이가 누락처럼 보일 수 있습니다. 이 코드는 링크 없는 작은 폴더를 가정합니다. 모든 파일을 읽고 경로별 해시를 메모리에 보관하며, 권한과 빈 폴더는 비교하지 않습니다.

equal True는 읽어 들인 경로와 파일 내용이 일치했다는 뜻입니다. 이번에는 Immich를 설치하거나 DB를 복원하지 않았습니다. 운영에 앞서 격리된 환경에서 덤프와 원본을 함께 복원하고, 앨범에서 사진 원본을 내려받거나 동영상을 재생해 보세요.

[관련 실습 · Trivy로 Docker 이미지 구성 목록 비교하기](/ko/posts/2026-12-20-trivy-docker-image-sbom-diff/)
