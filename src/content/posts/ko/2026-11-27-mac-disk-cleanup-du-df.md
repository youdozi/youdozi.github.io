---
kind: "post"
updatedAt: "2026-12-16T02:34:53Z"
publishedAt: "2026-11-27T07:37:09+09:00"
language: "ko"
translationKey: "2026-11-27-mac-disk-cleanup-du-df"
routeSlug: "2026-11-27-mac-disk-cleanup-du-df"
title: "맥에서 빌드가 멈췄다 — du와 df로 확인한 디스크 정리"
description: "폴더별 사용량과 데이터 볼륨의 가용 공간을 따로 측정해, 수동 정리 뒤 실제로 얼마나 여유가 생겼는지 확인했습니다."
categories: ["tips"]
tags: ["macos", "disk-usage", "git"]
reviewScope: "당시 수동 정리 기록의 경로별 사용량과 데이터 볼륨 여유 공간, PR #202의 원격 검사와 배포 결과, Apple의 APFS 공간 공유 설명을 대조했습니다. 임시 파일 실험은 macOS에서 Python으로 실행했습니다."
reviewSources: ["https://docs.python.org/3.13/library/os.html#os.link", "https://github.com/youdozi/youdozi.github.io/pull/202", "https://support.apple.com/ko-kr/guide/security/seca6147599e/web"]
---

디스크 공간이 부족해 Mac에서 PostgreSQL 작업 큐 글의 전체 빌드를 끝내지 못했습니다. 원격 검사는 통과했고 GitHub Pages 배포도 성공했습니다. 앞서 다른 작업자가 보고한 `hostFault`가 이번 디스크 부족과 같은 사건인지는 확인되지 않았습니다. [게시 PR #202](https://github.com/youdozi/youdozi.github.io/pull/202)

## 어떤 폴더를 정리했나

별도로 수동 정리를 하면서 이미 끝난 작업에서 다시 만들 수 있는 폴더만 골랐습니다. 빌드가 만든 `dist`와 `.astro`, 일회성 검증에 쓴 의존성 폴더와 빌드 폴더를 합쳐 20개였습니다. 실행 중인 작업이 쓰는 경로는 제외했습니다.

아래는 두 빌드 폴더가 있는 macOS의 Git 저장소 루트에서 실행할 수 있는 읽기 전용 예시입니다. `du`는 지정한 경로별 사용량을 보여 줍니다. `git ls-files`는 그 안에서 Git이 추적하는 파일을, `git check-ignore`는 무시 규칙이 적용되는 경로를 보여 줍니다.

```sh
du -sh ./dist ./.astro
git ls-files -- dist .astro
git check-ignore -- dist .astro
```

Git이 무시하는 경로에도 작업 중인 파일이 있을 수 있습니다. 각 폴더를 다시 만들 수 있는지, 지금 사용하는 작업이 없는지 따로 확인한 뒤 정리 대상을 정했습니다.

## 얼마나 여유가 생겼나

![경로별 사용량과 데이터 볼륨의 가용 공간 변화를 각각 측정한 흐름](/assets/img/architecture/mac-disk-cleanup-du-df-ko.svg)

선택한 폴더의 사용량 합계는 1.61 GiB였습니다. 정리 전후에 같은 데이터 볼륨을 확인하니 가용 공간은 6.41 GiB에서 7.46 GiB로 약 1.05 GiB 늘었습니다.

아래 명령의 `Avail` 열을 전후로 비교하면 됩니다. `df`는 지정한 경로가 속한 파일시스템의 가용 공간을 보여 줍니다. APFS에서는 한 컨테이너 안의 여러 볼륨이 남은 공간을 공유할 수 있습니다. 이번에 폴더 사용량 합계와 가용 공간 증가량이 달랐던 원인은 확인하지 못했습니다. [Apple의 APFS 공간 공유 설명](https://support.apple.com/ko-kr/guide/security/seca6147599e/web)

```sh
df -h /System/Volumes/Data
```

## 파일 이름 하나를 지우면 1 MiB가 돌아올까?

빌드 결과를 두 경로에서 발견했다면 두 파일이 디스크를 각각 차지하는지부터 확인하세요. 아래 예제는 임시 폴더 안에서만 실행됩니다. `copy.bin`은 같은 파일을 가리키는 두 번째 이름인 하드 링크입니다. 첫 줄은 두 경로가 같은 파일인지, 둘째 줄은 원래 경로가 남아 있는지 보여 줍니다. 나머지 두 열은 링크 수와 파일 크기(바이트)입니다.

![1 MiB 파일에 이름을 하나 더 붙이고 원래 이름을 지워도 남은 경로로 1 MiB 파일에 접근할 수 있다.](/assets/img/architecture/hardlink-mac-ko.svg)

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

macOS 27.2.1, Python 3.13.0에서 직접 실행한 결과입니다.

```text
True 2 1048576
False 1 1048576
```

원래 이름은 사라졌지만 링크가 하나 남아 1 MiB 파일을 계속 읽을 수 있습니다. 실제 후보 두 개는 `ls -li`로 확인하세요. 같은 파일시스템에서 맨 앞의 inode 번호가 같다면 두 경로의 크기를 합산하면 회수량을 과대평가합니다. [Python 하드 링크 문서](https://docs.python.org/3.13/library/os.html#os.link)

당시 1.61 GiB와 1.05 GiB의 차이를 하드 링크 탓으로 단정할 기록은 없습니다. 다음 빌드에 1.5 GiB를 추가로 확보해야 했다면 실제 증가량 기준으로는 약 0.45 GiB가 더 필요했을 겁니다.

[Docker.raw의 파일 크기와 실제 할당량 비교](../2026-11-27-docker-desktop-mac-disk-space/)
