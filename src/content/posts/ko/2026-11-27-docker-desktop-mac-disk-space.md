---
kind: "post"
updatedAt: "2026-12-16T02:34:53Z"
publishedAt: "2026-11-27T10:18:02+09:00"
language: "ko"
translationKey: "2026-11-27-docker-desktop-mac-disk-space"
routeSlug: "2026-11-27-docker-desktop-mac-disk-space"
title: "Docker 캐시를 지웠는데 왜 Mac 여유 공간은 그대로일까?"
description: "Docker가 회수할 수 있는 빌드 캐시, Docker.raw에 할당된 블록, Mac 볼륨의 가용 공간을 각각 확인하는 방법입니다."
categories: ["tips"]
tags: ["docker","macos","disk-usage"]
reviewScope: "Docker 공식 문서와 macOS에서 읽기 전용으로 확인한 명령 출력을 대조했습니다. 정리 전후의 용량은 측정하지 않았습니다. 임시 파일 실험은 macOS에서 Python으로 실행했습니다."
reviewSources: ["https://docs.python.org/3.13/library/os.html#os.stat_result.st_blocks", "https://docs.docker.com/desktop/troubleshoot-and-support/faqs/macfaqs/","https://docs.docker.com/reference/cli/docker/buildx/du/","https://docs.docker.com/reference/cli/docker/buildx/prune/","https://docs.docker.com/reference/cli/docker/system/df/"]
---

Docker가 표시하는 회수 가능 용량과 Mac의 여유 공간은 서로 다른 곳에서 잰 값입니다. Docker는 가상 머신 안의 이미지와 캐시를 집계합니다. macOS는 가상 머신의 디스크 이미지 `Docker.raw`에 실제로 할당한 공간까지 포함해 여유 공간을 계산합니다. 이미지와 공유하는 레이어는 빌드 캐시를 지워도 디스크에 남을 수 있습니다. [Docker Desktop FAQ](https://docs.docker.com/desktop/troubleshoot-and-support/faqs/macfaqs/) · [Buildx du](https://docs.docker.com/reference/cli/docker/buildx/du/)

## 어디에서 잰 숫자일까?

Mac에서 Docker Desktop을 실행하고 로컬 컨텍스트와 빌더를 확인하세요. 빌더 목록에서 별표가 붙은 행이 현재 선택입니다.

```sh
docker context show
docker buildx ls
docker system df -v
docker buildx du
df -k /
```

![Docker 엔진, 선택한 빌더, Mac 파일시스템 순서로 디스크 사용량과 여유 공간을 확인한다.](/assets/img/architecture/docker-desktop-mac-disk-space-ko.svg)

첫 번째 사용량 보고서는 이미지·컨테이너·볼륨·빌드 캐시를 다룹니다. 두 번째 보고서의 `Reclaimable`은 선택한 빌더에서 회수 가능한 캐시입니다. 마지막 명령의 `Available`은 Mac의 루트 파일시스템에서 쓸 수 있는 공간이며 단위는 KiB입니다. [Docker system df](https://docs.docker.com/reference/cli/docker/system/df/)

## Docker.raw는 실제로 얼마나 차지할까?

Docker Desktop의 Settings → Resources → Advanced에서 디스크 이미지 위치를 확인하고 아래 예시 경로를 실제 파일 경로에 맞추세요. `ls -klsh`의 첫 열은 할당량(KiB), 크기 열은 논리 크기입니다. 마지막 명령은 이미지가 다른 볼륨에 있을 때도 해당 파일시스템의 여유 공간을 보여줍니다.

```sh
image="$HOME/Library/Containers/com.docker.docker/Data/vms/0/data/Docker.raw"
ls -klsh "$image"
stat -f 'bytes=%z blocks=%b' "$image"
df -k "$image"
```

로컬 Mac의 `desktop-linux`에서 읽기 전용으로 확인한 빌드 캐시 회수 가능 용량은 61.76 MB였습니다. 디스크 이미지의 논리 크기는 63,999,836,160바이트, 실제 할당량은 12,272,488블록이었습니다. 블록당 512바이트로 약 6.28 GB입니다.

빌드 캐시만 정리할 때는 선택한 빌더를 먼저 확인하세요. 정리 직전과 몇 분 뒤에 같은 명령을 실행해 비교할 수 있습니다. 이번 확인에서는 캐시를 삭제하지 않아 Mac에 실제로 돌아온 용량은 측정하지 않았습니다. [Buildx prune](https://docs.docker.com/reference/cli/docker/buildx/prune/)

[관련 글 · du와 df로 확인한 Mac 디스크 정리](../2026-11-27-mac-disk-cleanup-du-df/)

## 파일 길이가 같은데 할당량이 늘어나는 이유

Docker.raw를 건드리지 않고 두 열의 차이를 확인해 봅시다. Python으로 임시 파일의 길이를 64 MiB로 정하고 맨 앞과 맨 끝에 각각 1 MiB를 씁니다. 중간 62 MiB는 비워 둡니다. 출력은 왼쪽이 파일 길이, 오른쪽이 할당량이며 둘 다 바이트입니다.

![64 MiB 파일의 처음과 끝에 1 MiB씩 쓰면 할당량이 1 MiB에서 2 MiB로 늘어난다.](/assets/img/architecture/sparse-mac-ko.svg)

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

macOS 27.2.1, Python 3.13.0에서 직접 실행한 결과입니다.

```text
67108864 1048576
67108864 2097152
```

이 Mac에서는 두 번째 쓰기로 할당량만 1 MiB 늘었습니다. 빈 구간에 블록을 할당하는 방식에 따라 다른 파일시스템에서는 값이 달라질 수 있습니다. [Python의 파일 통계](https://docs.python.org/3.13/library/os.html#os.stat_result.st_blocks)에서 블록 단위를 확인할 수 있습니다.

실제 정리 전후에도 같은 이미지 경로에서 `blocks`를 비교하세요. 예를 들어 2,048블록 줄었다면 이미지 할당량은 1 MiB 줄었습니다. 이때도 `df -k "$image"`의 가용량이 그대로라면 같은 볼륨에서 진행 중인 빌드나 다운로드가 끝난 뒤 다시 측정하세요. 이 실험은 Docker의 캐시 회수 속도를 측정하지 않습니다.
