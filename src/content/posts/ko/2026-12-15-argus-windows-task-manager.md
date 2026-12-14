---
kind: post
publishedAt: "2026-12-15T00:08:48+09:00"
language: ko
translationKey: 2026-12-15-argus-windows-task-manager
routeSlug: 2026-12-15-argus-windows-task-manager
title: "어제 내 PC는 왜 느려졌을까? Rust로 만든 Windows 작업 관리자 Argus"
description: "Argus의 History 기록으로 Gradle 빌드 중 느려진 Windows 개발 PC를 조사하는 방법과 5초 집계, 보관 한계, MCP의 조회 범위를 살펴봅니다."
categories: [dev, rust]
tags: [argus, windows, monitoring, gradle, mcp]
reviewedAt: "2026-12-15"
reviewStatus: source-audited
reviewScope: "Argus v0.8.0의 지원 환경과 기능, History 보관 방식, MCP의 조회 범위, 프로젝트의 비교 측정 조건을 공식 자료와 대조했다. Gradle 사례는 가상 예시이며 Windows에서 직접 실행하거나 독립적으로 성능을 측정하지 않았다."
reviewSources:
  - https://github.com/Ray-lea/Argus/blob/v0.8.0/readme/README.ko.md
  - https://github.com/Ray-lea/Argus/blob/v0.8.0/LICENSE
  - https://github.com/Ray-lea/Argus/releases/tag/v0.8.0
  - https://github.com/Ray-lea/Argus/blob/v0.8.0/docs/architecture/core/history.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/history.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/architecture/core/history.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/settings/ai-access.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs/start/comparison.md
  - https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/website/src/data/README.md
  - https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html
---

IntelliJ에서 Gradle 빌드를 돌리던 개발 PC가 갑자기 느려진다. Docker Desktop과 Chrome도 켜져 있다. 뒤늦게 Windows 작업 관리자를 열었을 때는 CPU 사용률이 이미 평소 수준으로 돌아왔다. **느려진 시각에 Argus가 기록 중이었다면, History에서 당시의 시스템 부하와 주요 프로세스를 찾아 빌드 로그와 대조할 수 있다.**

Argus는 Rust에서 Windows 네이티브 API를 호출해 시스템 정보를 읽고, GPUI Kit으로 화면을 그리는 오픈소스 작업 관리자다. Windows 10 22H2(빌드 19045) 이상과 Windows 11의 x64·ARM64를 지원한다. DirectX 11을 지원하는 그래픽 장치와 드라이버가 필요하며, 한국어 UI를 선택할 수 있다. 라이선스는 AGPL-3.0-or-later다. 2026년 12월 15일 확인한 최신 안정판은 12월 7일에 공개된 v0.8.0이다. 이 글은 공식 자료를 바탕으로 작성했으며 Windows에서 직접 실행하거나 독립적으로 성능을 측정하지 않았다. [공식 한국어 README와 프로세스 화면](https://github.com/Ray-lea/Argus/blob/v0.8.0/readme/README.ko.md) · [라이선스](https://github.com/Ray-lea/Argus/blob/v0.8.0/LICENSE) · [v0.8.0 릴리스](https://github.com/Ray-lea/Argus/releases/tag/v0.8.0)

## Windows 기본 작업 관리자와의 차이

두 도구 모두 실시간 CPU·메모리·디스크·네트워크·GPU 사용량을 보고 프로세스나 프로세스 트리를 종료할 수 있다. 설치 없이 지금 실행 중인 프로세스를 확인하려면 Windows 기본 작업 관리자로 충분하다. Argus는 며칠 전의 부하를 되짚거나 포트와 파일을 점유한 프로세스까지 같은 앱에서 찾아야 할 때 쓸 만하다.

| 확인할 내용 | Windows 기본 작업 관리자 | Argus |
| --- | --- | --- |
| 과거 부하와 주요 프로세스 | 성능 그래프에 최근 60초 표시 | 기록을 켰다면 과거 시점과 주요 프로세스 조회 |
| CPU 온도·전력과 디스크 SMART | CPU 온도와 SMART는 별도 도구로 확인 | 하드웨어와 권한이 허용하는 범위에서 표시 |
| 포트와 파일 점유 | 리소스 모니터 등 별도 도구로 조회 | 연결 화면의 포트 검색과 파일·폴더 끌어놓기 |
| 핸들·프로세스 누수 | 수치와 프로세스 목록을 직접 관찰 | 의심되는 핸들 증가나 잔류 프로세스를 표시 |

v0.8.0에서 새 CPU 온도 기록은 지원되는 x64 시스템에서 커널 센서를 켜야 수집된다. 기기나 권한이 제공하지 않는 값은 기록에서 비어 있다. [공식 기능 비교](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs/start/comparison.md) · [v0.8.0 센서 변경 사항](https://github.com/Ray-lea/Argus/releases/tag/v0.8.0)

## Gradle 빌드 중 느려진 시각 되짚기

History에서 시간 범위를 좁힌 뒤 CPU 그래프의 상승 구간을 고르면 아래 프로세스 표에서 당시의 사용량을 확인할 수 있다. 메모리·디스크·네트워크·GPU 그래프도 같은 구간에서 살펴본다. 앱의 프로세스 화면과 아래 History 화면은 Argus 프로젝트의 공식 자료에서 볼 수 있다. [공식 프로세스 화면](https://github.com/Ray-lea/Argus/blob/v0.8.0/docs/images/screenshot-en-light.png) · [공식 History 화면과 읽는 법](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/history.md#charts)

다음은 Gradle 빌드가 진행되던 10분을 가정한 예시다. CPU와 사용 중인 메모리는 **PC 전체 수치**이며, 마지막 열은 해당 시점에 살펴볼 프로세스다. 표의 값은 실측이 아니다.

| 시각 | 시스템 CPU | 시스템 메모리 | 주요 프로세스 |
| --- | ---: | ---: | --- |
| 14:00 | 18% | 12 GB | `idea64.exe` |
| 14:02 | 94% | 18 GB | `java.exe` |
| 14:05 | 87% | 22 GB | `vmmemWSL` |
| 14:08 | 45% | 24 GB | `chrome.exe` |
| 14:10 | 15% | 16 GB | `idea64.exe` |

14:02의 94%는 PC 전체 CPU 사용률이다. `java.exe`의 프로세스별 CPU 사용률과 PID를 확인하고, 시각과 시간대를 맞춰 Gradle 태스크 및 JVM 로그와 대조하면 빌드 자체가 바빴는지 좁혀 갈 수 있다. 14:05에 `vmmemWSL`의 사용량이 높았다면 WSL과 Docker 컨테이너 상태를 확인한다. 14:08 전후의 메모리 증가는 JVM 힙과 브라우저 탭의 사용량을 따로 살펴볼 단서다. 실행 파일 이름과 시간의 일치만으로 원인을 확정할 수는 없다.

## 포트, 파일 점유, 누수 확인

- **8080 포트.** Spring Boot가 포트 사용 중 오류로 시작하지 못하면 Argus 연결 화면에서 `8080`을 검색한다. 로컬 포트가 8080이고 수신 대기 중인 행의 PID를 보면 기존 개발 서버가 남았는지 확인할 수 있다.
- **파일 점유.** Gradle `clean`이 디렉터리를 삭제하지 못하면 해당 파일이나 폴더를 Argus 창에 끌어다 놓는다. 점유 프로세스가 표시되면 IDE, Gradle 데몬, 다른 프로그램 중 어디서 파일을 열었는지 확인한다.
- **핸들·프로세스 누수.** 같은 작업을 반복한 뒤에도 핸들 수가 계속 늘거나 자식 프로세스가 남는다면 Argus에 표시된 의심 시각과 프로세스를 확인한다. JVM 쪽에서는 같은 Windows 계정에서 실행한 JDK의 `jcmd <PID> GC.heap_info`와 `jcmd <PID> Thread.print`로 힙과 스레드를 살펴볼 수 있다. `<PID>`는 대상 JVM의 실제 PID로 바꾼다.

[Argus 사용 가이드](https://github.com/Ray-lea/Argus/blob/v0.8.0/readme/README.ko.md#features) · [JDK의 jcmd 명령](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html)

Windows PowerShell에서도 로컬 TCP 8080 수신 소켓의 PID를 조회할 수 있다. 아래 예제는 실행 중인 수신 프로세스의 이름과 PID가 표시되고, 수신 소켓이 없으면 결과가 비어 있을 것으로 예상한다.

```powershell
$listeners = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
$listeners | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {
    Get-Process -Id $_
}
```

## History가 기록을 보관하는 방식

Argus가 실행 중이고 기록을 켜 두면 개별 샘플은 최근 10분 동안 메모리에 남는다. 디스크에는 보통 5초 동안 수집한 값을 집계해 프레임 하나로 저장한다. 프레임은 시스템 수치와 지표별 사용량 상위 프로세스 약 20개를 기본으로 담는다. 백그라운드에서 새로 고침 간격을 5초보다 길게 설정하면 그 간격으로 기록한다. [History 사용 가이드](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/history.md)

![샘플을 최근 10분간 메모리에 보관하고 일반적으로 5초마다 UTC 날짜별 파일에 기록한다. 유지 관리가 오래된 날짜를 정리한 뒤 7일이 지난 일별 파일을 1분 단위로 합친다.](/assets/img/architecture/argus-history-ko.svg)

다음은 기본 설정의 처리 순서를 보여 주는 의사코드다. 기록이 켜진 상태를 가정하고, 샘플링 간격 예외와 파일 형식 세부 사항은 생략했다. 기본 보관 한도는 30일과 2 GiB다. 유지 관리에서는 먼저 한도를 맞춰 오래된 날짜의 파일부터 정리한 뒤, 남은 일별 파일 가운데 7일이 지난 데이터를 분 단위로 합친다. [History 아키텍처](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/architecture/core/history.md) · [v0.8.0의 보관 구조](https://github.com/Ray-lea/Argus/blob/v0.8.0/docs/architecture/core/history.md)

```text
on_sample(sample):
    recent.keep_for(10 minutes, sample)
    window.add(sample)
    if window.is_ready(5 seconds):
        frame = aggregate(window, top_processes ≈ 20)
        append_to_utc_day(frame)
        window.clear()

maintain_history():
    prune_oldest_days(max_age=30 days, max_size=2 GiB)
    merge_remaining_days_older_than(7 days, bucket=1 minute)
```

공백 없이 24시간을 기록하면 `24 × 60 × 60 ÷ 5 = 17,280`프레임이 생긴다. 하루를 분 단위로 합치면 `24 × 60 = 1,440`프레임으로 약 91.7% 줄어든다. 저장 용량은 프레임 구성에 따라 달라진다. 분 단위 집계에도 평균과 최댓값 등은 남지만 분 안에서 부하가 시작된 정확한 순서는 복원하기 어렵다. 짧은 스파이크는 평균에 묻힐 수 있고, 상위 목록 밖의 프로세스나 Argus가 기록하지 않았던 시점은 이력에서 조사하기 어렵다. [집계와 기록 공백 설명](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/architecture/core/history.md)

## MCP로 조회할 수 있는 데이터

v0.8.0에 추가된 AI 액세스는 기본으로 꺼져 있다. 켜면 같은 Windows 사용자의 로컬 AI 클라이언트가 MCP를 통해 프로세스, 성능, 이력, 서비스와 시작 항목을 읽기 전용으로 조회할 수 있다. 예를 들어 어제 오후 2시부터 3시까지 CPU 사용량이 높았던 구간과 당시의 주요 프로세스를 물을 수 있다. 포트나 네트워크 연결 조회는 Argus 화면에서 한다. MCP는 명령줄, 창 제목, 계정명, IP·MAC 주소, 열린 핸들과 파일 잠금을 노출하지 않는다. 경로 일부를 가려도 앱 이름과 경로로 설치된 소프트웨어나 작업 맥락을 추정할 수 있다. AI 클라이언트가 응답을 외부 모델 제공업체로 보낼 수 있으므로 켜기 전에 전송 범위를 확인한다. [공식 AI 액세스 문서](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs-en/guide/settings/ai-access.md)

## 프로젝트가 측정한 응답 시간

아래는 Argus 프로젝트가 공개한 조작 응답 시간 중앙값이다. 두 물리 PC에서 Windows 11 26H2와 Argus 0.8.0+1736을 사용했고, 두 도구 모두 관리자 권한과 1240×800 DIP 창에서 실행했다. 유휴 환경은 Ryzen 9 9950X 데스크톱(전체 CPU 약 12%), 부하 환경은 Core i5-13500HX 노트북(약 76%)이었다.

| 조작 | 유휴 Argus | 유휴 작업 관리자 | 부하 Argus | 부하 작업 관리자 |
| --- | ---: | ---: | ---: | ---: |
| 프로세스 → CPU 성능 | 30 ms | 204 ms | 70 ms | 604 ms |
| PID 정렬 | 52 ms | 871 ms | 73 ms | 2,550 ms |
| 콜드 스타트 | 739 ms | 2,970 ms | 1,015 ms | 6,215 ms |

클릭이나 실행부터 목표 화면이 처음 완전히 표시될 때까지를 캡처로 측정했다. 페이지 전환과 시작은 각 6회, 정렬은 12회 측정했다. 이 콜드 스타트는 프로그램 프로세스를 종료한 뒤 시스템 파일 캐시는 유지한 조건이다. 이 결과를 다른 PC의 응답 시간이나 백그라운드 기록 오버헤드로 일반화할 수 없다. [공식 비교 결과](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/docs/start/comparison.md) · [측정법과 원자료](https://github.com/Ray-lea/Argus/blob/edf5b0a80a593af8440a9bc61c71d0ab7562ebc9/website/src/data/README.md)

## 설치 후 빌드 전후 비교하기

1. 릴리스에서 PC 아키텍처에 맞는 x64 또는 ARM64 설치판을 선택한다. 포터블 실행 파일도 있다. [공식 다운로드](https://github.com/Ray-lea/Argus/releases/tag/v0.8.0)
2. 인터페이스 언어를 한국어로 바꾸고, 설정에서 기록이 켜져 있는지와 보관 한도를 확인한다.
3. 빌드 직전 시각을 기록하고 평소와 같은 Gradle 빌드를 실행한다. 종료 시각과 Gradle 로그도 남긴다.
4. History에서 빌드 전·중·후의 시스템 CPU, 메모리, 디스크 사용량을 비교한다. 부하가 높았던 구간의 프로세스별 사용량을 열고, 빌드 로그의 태스크 시각과 대조한다.
