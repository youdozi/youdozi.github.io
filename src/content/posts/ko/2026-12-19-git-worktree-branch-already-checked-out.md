---
{
  "title": "Git worktree 브랜치가 이미 체크아웃됐을 때 미커밋 변경 보존하기",
  "description": "Git의 already checked out 오류를 재현하고, 브랜치가 열린 작업 트리를 찾아 미커밋 변경을 이어 가거나 별도 브랜치로 병렬 작업하는 방법을 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-19-git-worktree-branch-already-checked-out",
  "routeSlug": "2026-12-19-git-worktree-branch-already-checked-out",
  "kind": "post",
  "publishedAt": "2026-12-19T23:10:55+09:00",
  "categories": [
    "util"
  ],
  "tags": [
    "git",
    "git-worktree",
    "troubleshooting"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS(arm64)의 Git 2.42.0과 독립 임시 저장소에서 중복 체크아웃 거부, 경로별 상태, 새 브랜치 생성 전후의 스테이징·미스테이징 diff와 미추적 파일 바이트를 자체 검토했습니다.",
  "reviewSources": [
    "https://git-scm.com/docs/git-worktree/2.42.0",
    "https://git-scm.com/docs/git-status#_short_format"
  ]
}
---
`git worktree add`가 `already checked out at`으로 실패하면 오류에 나온 경로에서 브랜치를 찾으세요. **미커밋 변경을 이어 가려면 그 작업 트리를 다시 열고, 별도 작업이라면 필요한 커밋에서 새 이름의 브랜치를 만듭니다.** 작업 트리는 브랜치 참조를 공유하지만 각자 작업 디렉터리와 인덱스를 갖습니다. [Git 2.42.0 worktree 문서](https://git-scm.com/docs/git-worktree/2.42.0)

[Orca 작업 트리 입문](/ko/posts/2026-11-12-orca-worktree-guide/)은 작업 공간을 열고 검증하는 법을, [Spring Boot 병렬 실습](/ko/posts/2026-12-17-orca-worktree-spring-boot/)은 이미 열린 두 작업 트리에서 앱의 포트가 충돌할 때의 대응을 다룹니다. 이번 오류는 앱 실행 전에 Git이 같은 브랜치의 중복 체크아웃을 거부할 때 발생합니다.

![이미 체크아웃된 브랜치의 경로와 상태를 확인한 뒤 기존 변경을 이어 가거나, 같은 커밋에서 새 브랜치를 만들고 두 작업 트리의 상태를 확인한다.](/assets/img/architecture/2026-12-19-git-worktree-branch-already-checked-out-ko.svg)

그림은 오류가 가리킨 경로의 상태를 확인한 뒤, 기존 변경을 이어 갈지 별도 작업을 시작할지 고르는 흐름입니다.

## 임시 저장소에서 오류 재현

macOS(arm64)에서 Git 2.42.0과 POSIX 셸로 확인했습니다. 아래 블록을 같은 새 셸에서 순서대로 실행합니다. 첫 블록은 `/tmp`에 실습 저장소를 만들고, 그 셸에서 글로벌·시스템 Git 설정을 건너뜁니다. `report`의 한 파일에 스테이징된 수정과 스테이징되지 않은 수정을 각각 넣고, 미추적 메모를 하나 만듭니다.

```sh
lab=$(mktemp -d /tmp/git-worktree-lab.XXXXXX) || exit 1
export LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
git --version
git init -q -b main "$lab/main"
printf 'base\n' > "$lab/main/feature.txt"
git -C "$lab/main" add feature.txt
git -C "$lab/main" -c user.name='Lab' -c user.email='lab@example.invalid' \
  commit -qm 'Add feature file'
git -C "$lab/main" worktree add -b feature/report "$lab/report"
printf 'staged edit\n' >> "$lab/report/feature.txt"
git -C "$lab/report" add feature.txt
printf 'unstaged edit\n' >> "$lab/report/feature.txt"
printf 'draft note\n' > "$lab/report/notes.txt"
```

`parallel`에도 같은 `feature/report`를 체크아웃합니다. 첫 명령의 실패는 실습에서 의도한 결과입니다. 이어서 목록과 각 경로의 상태를 읽습니다.

```sh
git -C "$lab/main" worktree add "$lab/parallel" feature/report
git -C "$lab/main" worktree list --porcelain
git -C "$lab/main" status --short --branch --untracked-files=all
git -C "$lab/report" status --short --branch --untracked-files=all
```

`worktree list --porcelain`에서 `branch refs/heads/feature/report`와 같은 레코드의 `worktree` 줄이 기존 경로입니다. `HEAD`는 체크아웃된 커밋이므로 미커밋 변경은 각 경로의 `status`에서 따로 확인합니다. 실습에서 `main`은 깨끗했고, `report`의 `MM feature.txt`는 인덱스와 작업 디렉터리 양쪽의 수정, `?? notes.txt`는 미추적 파일을 나타냈습니다. `--untracked-files=all`은 무시 설정에 걸린 파일을 표시하지 않습니다. [Git status 단축 형식](https://git-scm.com/docs/git-status#_short_format)

![Git 2.42.0 터미널 출력. feature/report의 중복 체크아웃이 거부됐다. 새 브랜치의 상태는 깨끗했고 기존 경로에는 MM feature.txt와 ?? notes.txt가 남았다.](/assets/img/architecture/2026-12-19-git-worktree-branch-already-checked-out-terminal.png)

실제 터미널 출력 발췌입니다. 중복 추가는 종료 코드 128을 반환했고 `parallel` 경로는 생기지 않았습니다. 경로가 열리지 않거나 목록에 `locked` 또는 `prunable`이 표시되면 해당 경로의 위치와 사용 여부부터 확인하세요. 깨끗한 상태의 작업 트리도 브랜치를 체크아웃한 상태일 수 있습니다.

## 기존 변경을 이어 가기

같은 작업이라면 다른 셸이나 에디터에서 그 경로를 사용 중인지 확인한 후 `report`를 엽니다. 스테이징된 diff, 스테이징되지 않은 diff, 미추적 파일을 각각 읽어서 이어 갈 변경이 맞는지 확인합니다.

```sh
cd "$lab/report" || exit 1
git status --short --branch --untracked-files=all
git --no-pager diff --cached
git --no-pager diff
cat notes.txt
```

실측에서 `git diff --cached`에는 `staged edit`, `git diff`에는 `unstaged edit`, `cat`에는 `draft note`가 나왔습니다.

## 다른 브랜치로 병렬 작업하기

별도 작업은 비어 있는 새 경로와 사용하지 않은 브랜치 이름을 고릅니다. 이 예제는 `feature/report`의 현재 커밋을 출발점으로 사용합니다. 원하는 기준이 `main`이라면 마지막 인수에 `main`을 씁니다.

```sh
git -C "$lab/main" worktree add -b feature/report-followup \
  "$lab/parallel" feature/report
git -C "$lab/main" worktree list --porcelain
git -C "$lab/main" status --short --branch --untracked-files=all
git -C "$lab/parallel" status --short --branch --untracked-files=all
git -C "$lab/report" status --short --branch --untracked-files=all
```

두 결과를 비교하려면 앞의 diff와 메모 확인 명령을 다시 실행합니다. 실측에서 두 기능 작업 트리의 `HEAD`는 같았습니다. 새 `parallel`에는 커밋된 `base`만 있었고 상태는 깨끗했습니다. `report`의 상태, 두 diff와 `notes.txt`의 내용은 새 브랜치를 만들기 전과 바이트 단위로 같았습니다. 이어서 작업할 때 미커밋 변경이 필요하다면 그 내용이 남아 있는 `report`로 돌아가세요.
