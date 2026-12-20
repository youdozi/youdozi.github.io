---
{
  "language": "ko",
  "translationKey": "2026-12-20-openai-plugins-marketplace-paths",
  "routeSlug": "2026-12-20-openai-plugins-marketplace-paths",
  "title": "Codex 플러그인 62개가 모두 누락됐다고? openai/plugins 경로를 Python으로 검증하기",
  "description": "같은 GitHub 파일 목록을 읽어도 기준 폴더에 따라 누락 건수가 62개에서 0개로 달라집니다. Linear 경로 하나를 가려 검사기가 실제 누락도 찾는지 확인합니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "codex",
    "python",
    "plugins",
    "github"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:14:40+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "공식 저장소의 기본 목록과 Git 트리를 대조하고 Python 3.13.0에서 경로 오류와 누락을 재현했습니다.",
  "reviewSources": [
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/README.md",
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/.agents/plugins/marketplace.json",
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/linear/.codex-plugin/plugin.json",
    "https://github.com/openai/plugins/commit/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4",
    "https://docs.github.com/en/rest/git/trees#get-a-tree"
  ]
}
---

[openai/plugins](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/README.md)의 기본 마켓플레이스에서 로컬 플러그인 62개를 찾았습니다. 처음에는 62개 모두에 설정 파일이 없다는 결과가 나왔습니다. 파일 목록은 그대로 두고 상대 경로를 붙이는 위치만 바꾸자 누락은 0개가 됐습니다.

## Linear 파일 하나로 기준 폴더 찾기

[기본 목록](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/.agents/plugins/marketplace.json)은 `.agents/plugins/marketplace.json`에 있습니다. Linear 항목의 `source.path`는 `./plugins/linear`입니다. JSON 파일이 있는 폴더에서 출발하면 `.agents/plugins/plugins/linear`가 됩니다. 반면 [실제 매니페스트](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/linear/.codex-plugin/plugin.json)는 저장소 루트 아래 `plugins/linear/.codex-plugin/plugin.json`에 있습니다.

![65개 중 로컬 62개를 고르고 기준 폴더 두 곳에서 경로를 비교한 뒤 Linear 한 건을 제외하는 과정](/assets/img/architecture/2026-12-20-openai-plugins-marketplace-paths-ko.svg)

## 같은 커밋의 목록과 파일 트리 받기

빈 폴더에서 Python 3.9 이상과 curl을 사용합니다. 2026년 12월 18일 UTC의 [커밋](https://github.com/openai/plugins/commit/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4)을 고정했습니다. 기본 목록과 [Git 트리 API](https://docs.github.com/en/rest/git/trees#get-a-tree) 응답 두 개만 저장하므로 플러그인을 설치하거나 실행할 필요가 없습니다.

```sh
rev=9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4
curl -fsSL "https://raw.githubusercontent.com/openai/plugins/$rev/.agents/plugins/marketplace.json" -o market.json
curl -fsSL "https://api.github.com/repos/openai/plugins/git/trees/$rev?recursive=1" -o tree.json
```

아래 코드를 audit.py로 저장하고 `python3 audit.py`를 실행합니다. 트리 응답이 잘렸다면 검사를 중단합니다. 불완전한 목록으로 누락 건수를 세면 정상 파일까지 문제로 표시할 수 있습니다.

```python
import json
from pathlib import Path
from posixpath import normpath

entries = json.loads(Path("market.json").read_text(encoding="utf-8"))["plugins"]
tree = json.loads(Path("tree.json").read_text(encoding="utf-8"))
if tree["truncated"]:
    raise SystemExit("incomplete tree")
files = {x["path"] for x in tree["tree"] if x["type"] == "blob"}
local = [x for x in entries if x["source"]["source"] == "local"]
print("total", len(entries), "local", len(local), "external", len(entries) - len(local))


def missing(paths, base):
    result = []
    for item in local:
        folder = item["source"]["path"]
        name = normpath(f"{base}/{folder}/.codex-plugin/plugin.json")
        if name not in paths:
            result.append(item["name"])
    return result


print("catalog directory", len(missing(files, ".agents/plugins")))
print("repository root", len(missing(files, ".")))
target = "plugins/linear/.codex-plugin/plugin.json"
print("without Linear", missing(files - {target}, "."))
```

### Python 3.13.0에서 확인한 결과

```text
total 65 local 62 external 3
catalog directory 62
repository root 0
without Linear ['linear']
```

![전체 65개 중 로컬 62개, 기준 폴더 수정 후 누락 0개, Linear를 가리면 한 건 검출](/assets/img/architecture/2026-12-20-openai-plugins-marketplace-paths-terminal.png)

## 누락 0개를 어떻게 믿을까?

일부러 `files` 집합에서 Linear 매니페스트 경로 하나를 뺀 사본으로 다시 검사했습니다. 이번에는 linear만 출력됐습니다. 원격 저장소와 내려받은 파일은 그대로입니다. 이 대조 실험은 검사기가 무조건 빈 목록을 돌려주는 실수를 잡는 데 유용합니다.

나머지 3개는 URL 두 건과 git-subdir 한 건입니다. 다른 위치를 가리키므로 이 저장소의 경로 검사에서 제외했습니다. 따라서 0은 로컬 62개에서 해당 경로를 모두 찾았다는 의미입니다. 매니페스트 내용, 로그인, 설치 성공 여부는 확인하지 않았습니다.

내 저장소에서 전부 누락으로 나오면 먼저 실제 플러그인 하나의 경로와 계산한 경로를 나란히 놓으세요. 몇 개만 다르면 그 항목의 이름 변경과 대소문자를 확인하세요. 이 코드는 해당 커밋의 디렉터리 구조를 가정하므로 다른 형식의 플러그인에는 검사할 파일명을 먼저 맞춰야 합니다.

[관련 실습 · Codex에서 Ponytail 설치와 인식 확인하기](/ko/posts/2026-12-19-codex-ponytail-install/)
