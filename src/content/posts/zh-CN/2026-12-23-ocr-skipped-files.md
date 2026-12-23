---
{
  "language": "zh-CN",
  "translationKey": "2026-12-23-ocr-skipped-files",
  "routeSlug": "2026-12-23-ocr-skipped-files",
  "title": "找出 AI 代码评审跳过的文件：用 ocr delegate preview 检查 Spring PR",
  "description": "将 Open Code Review 1.15.0 的筛选结果与 Git 变更列表比对，查看 Spring PR 的 12 个文件中哪些被排除，并实测查找遗漏文件的脚本和 rule.json 配置。",
  "categories": [
    "ai"
  ],
  "tags": [
    "code-review",
    "ai-agent",
    "spring-boot",
    "git"
  ],
  "kind": "post",
  "publishedAt": "2026-12-23T11:48:42+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Git 2.42.0、Node.js 22.17.0、Python 3.13.0 上运行 Open Code Review 1.15.0，验证了文件选择、include 与 exclude、网络使用情况，以及与 1.14.5、1.14.6 的差异。未验证评审质量。",
  "reviewSources": [
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/README.md",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/cmd/opencodereview/delegate_cmd.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/selection.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/preview.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/diff/git.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/config/allowlist/default_exclude_patterns.json",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/pages/src/content/docs/en/review-rules.md",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/scripts/update.js",
    "https://github.com/alibaba/open-code-review/issues/1804",
    "https://github.com/alibaba/open-code-review/pull/1805"
  ]
}
---

AI 代码评审提示“已完成”时，仍然需要另外确认它没有看哪些文件。我用阿里巴巴的开源评审工具 Open Code Review（下称 OCR）v1.15.0 检查了一个改动 12 个文件的 Spring 风格 PR，**结果只有 4 个文件进入评审，连位于 `vendor` 包中的生产代码也被排除了。** 被排除的 8 个文件都附有原因。但是，`target/` 下一个尚未提交的新文件，既没有出现在列表里，也没有计入总数。

`ocr delegate preview` 无需调用 LLM 就能显示这份筛选结果。本文再用一个脚本把它与 Git 的变更列表进行比对，区分“有原因的排除”和“完全消失的文件”。本文**只验证文件选择**，不涉及评审质量。

以下结果均为 2026 年 12 月 23 日在 macOS 27.2.1（Apple M2）、Git 2.42.0、Node.js 22.17.0、Python 3.13.0 上实际运行所得。仅通过文档或源码确认的内容会另行说明。根据 [README](https://github.com/alibaba/open-code-review/blob/v1.15.0/README.md)，OCR 需要 Git 2.41 或更高版本。

## 固定版本并安装到本地

本文命令适用于 macOS 或 Linux 上的 bash 和 zsh。这里不做全局安装，只装在实验目录中。

```sh
mkdir ocr-skip-lab && cd ocr-skip-lab
npm init -y
npm install --ignore-scripts @alibaba-group/open-code-review@1.15.0
export OCR_NO_UPDATE=1
export PATH="$PWD/node_modules/.bin:$PATH"
ocr version
```

`OCR_NO_UPDATE=1` 用于阻止启动器在后台尝试全局升级，详见[后文的实测](#network)。在 macOS arm64 上，即使加了 `--ignore-scripts`，OCR 也能正常运行，因为可执行文件包含在对应平台的包中。

## 创建一个改动 12 个文件的仓库

将以下内容保存为 `make-repo.sh`。它会修改生产代码、测试、配置、文档和一个只含假数据的 `.env`，并包含一次重命名和一次删除。`config/local/pricing.yml` 虽然匹配 `.gitignore`，但已通过 `git add -f` 加入 Git，属于已跟踪文件。

```bash
set -eu
mkdir repo && cd repo
git init -q -b main
git config user.name lab
git config user.email lab@example.invalid
git config commit.gpgsign false

main=src/main/java/com/example
test=src/test/java/com/example
mkdir -p "$main/order" "$main/vendor" "$test/order" src/main/resources scripts docs config/local

printf 'config/local/\n' > .gitignore
printf 'class OrderService { int total(int n) { return n; } }\n' > "$main/order/OrderService.java"
printf 'class OrderMapper {\n  String id;\n  String name;\n  int price;\n  int count;\n}\n' > "$main/order/OrderMapper.java"
printf 'class LegacyClient {}\n' > "$main/order/LegacyClient.java"
printf 'class VendorClient { int retry = 1; }\n' > "$main/vendor/VendorClient.java"
printf 'class OrderServiceTest {}\n' > "$test/order/OrderServiceTest.java"
printf 'limit: 10\n' > src/main/resources/application-prod.yml
printf 'RETRY = 1\n' > scripts/sync_orders.py
printf 'def test_retry(): pass\n' > scripts/test_sync_orders.py
printf '# Runbook\n' > docs/runbook.md
printf 'requests==2.32.0\n' > requirements.txt
printf 'rate: 1\n' > config/local/pricing.yml
git add .
git add -f config/local/pricing.yml
git commit -qm "base"

git switch -qc feature
printf 'class OrderService { int total(int n) { return n * 2; } }\n' > "$main/order/OrderService.java"
git mv "$main/order/OrderMapper.java" "$main/order/OrderConverter.java"
printf 'class OrderConverter {\n  String id;\n  String name;\n  int price;\n  int count;\n}\n' > "$main/order/OrderConverter.java"
git rm -q "$main/order/LegacyClient.java"
printf 'class VendorClient { int retry = 5; }\n' > "$main/vendor/VendorClient.java"
printf 'class OrderServiceTest { void total() {} }\n' > "$test/order/OrderServiceTest.java"
printf 'limit: 500\n' > src/main/resources/application-prod.yml
printf 'RETRY = 5\n' > scripts/sync_orders.py
printf 'def test_retry(): assert True\n' > scripts/test_sync_orders.py
printf '# Runbook v2\n' > docs/runbook.md
printf 'requests==2.32.3\n' > requirements.txt
printf 'rate: 9\n' > config/local/pricing.yml
printf 'TOKEN=dummy\n' > .env
git add -A
git add -f .env
git commit -qm "change"
```

创建仓库并运行预览。

```sh
bash make-repo.sh
cd repo
git diff --name-status main...feature
ocr delegate preview --from main --to feature
```

`git diff` 列出了 12 个文件。下面是省略模式和提交信息后的 `ocr` 输出，用 `~~` 包围的行是被排除的文件。

```text
# Files (4 reviewable / 12 total)

~~- `.env` [added] +1/-0 (excluded: secret_exclude)~~
~~- `config/local/pricing.yml` [modified] +1/-1 (excluded: gitignore)~~
~~- `docs/runbook.md` [modified] +1/-1 (excluded: unsupported_ext)~~
~~- `requirements.txt` [modified] +1/-1 (excluded: unsupported_ext)~~
  - `scripts/sync_orders.py` [modified] +1/-1
~~- `scripts/test_sync_orders.py` [modified] +1/-1 (excluded: default_path)~~
~~- `src/main/java/com/example/order/LegacyClient.java` [deleted] +0/-1 (excluded: deleted)~~
  - `src/main/java/com/example/order/OrderConverter.java` [renamed] +1/-1
  - `src/main/java/com/example/order/OrderService.java` [modified] +1/-1
~~- `src/main/java/com/example/vendor/VendorClient.java` [modified] +1/-1 (excluded: default_path)~~
  - `src/main/resources/application-prod.yml` [modified] +1/-1
~~- `src/test/java/com/example/order/OrderServiceTest.java` [modified] +1/-1 (excluded: default_path)~~
```

根据文档，在[委托模式](https://github.com/alibaba/open-code-review/blob/v1.15.0/pages/src/content/docs/zh/integrations/delegate.md)中，OCR 负责选择文件和规则，实际评审则交给 Claude Code 等宿主智能体。对这个仓库，由 OCR 直接评审的 `ocr review` 加上 `--preview` 后，选出的也是同样的 4 个文件。

不过，两条命令的结果并不总是一致。一个 6 万行的新 Python 文件在 `delegate preview` 中属于评审对象，在 `ocr review --preview` 中却因 `too_large` 被排除。请查看你实际要用的那条命令的预览。

## 看懂排除原因

默认跳过测试和构建产物可以减少评审成本和噪声，所以默认排除本身并没有错。问题出在它与仓库自身的约定不一致时。`**/vendor/**` 本来用于过滤第三方依赖，但如果团队把供应商对接代码放在 `com.example.vendor` 中，生产代码就会被跳过。[默认排除列表](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/config/allowlist/default_exclude_patterns.json)中还有 `**/target/**` 和 `**/dist/**`。

下图概括了比较提交范围时，[文件选择源码](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/selection.go)的判断顺序，省略了 `ocr review` 的大小限制。

![变更文件如果位于仓库根目录下的 vendor 等固定目录，或匹配 .gitignore，会最先被排除；随后依次排除二进制文件、机密文件和匹配团队 exclude 的文件。匹配团队 include 的文件会跳过扩展名和默认路径检查。最后去掉已删除的文件，剩下的就是评审对象。](/assets/img/architecture/2026-12-23-ocr-skipped-files-zh-CN.svg)

顺序之所以重要，是因为 `include` 只能恢复因特定原因被排除的文件。我用匹配所有文件的 `"include": ["**/*"]` 做了验证。

| 原因 | 实验中命中的文件 | 能否用 `include` 恢复 |
| --- | --- | --- |
| `default_path` | 测试、`com/example/vendor/` | 能 |
| `unsupported_ext` | `.md`、`.txt` | 能 |
| `gitignore` | 已跟踪的 `config/local/pricing.yml` | 不能 |
| `provider_directory` | 仓库根目录下的 `vendor/` | 不能 |
| `secret_exclude` | `.env` | 不能 |
| `binary`、`deleted` | 二进制文件、已删除的文件 | 不能 |

`provider_directory` 和 `binary` 是在另一个仓库中验证的。已删除的文件会以 `deleted` 为由被排除，因此能不能删，仍需要由人查看调用方后判断。

## 找出消失文件的比对脚本

只要输出中写明了原因，就可以据此判断。风险更大的是根本没有出现在输出中的文件。将以下内容保存为 `ocr-skip-lab/check_skipped.py`。传入两个参数时比对提交范围，不传参数时比对尚未提交的工作区。

```python
import json
import subprocess
import sys


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def parse_name_status(raw):
    fields = iter(raw.split("\0")[:-1])
    changes = {}
    for status in fields:
        old = next(fields)
        new = next(fields) if status[0] in "RC" else old
        changes[new] = (status[0], old)
    return changes


refs = sys.argv[1:]
if len(refs) not in (0, 2):
    sys.exit("usage: check_skipped.py [<from> <to>]")

diff = ["git", "diff", "--name-status", "-z", "--find-renames"]
if refs:
    changes = parse_name_status(run(*diff, f"{refs[0]}...{refs[1]}", "--"))
    scope = ["--from", refs[0], "--to", refs[1]]
else:
    changes = parse_name_status(run(*diff, "HEAD", "--"))
    untracked = run("git", "ls-files", "-z", "--others", "--exclude-standard")
    changes.update({path: ("?", path) for path in untracked.split("\0")[:-1]})
    scope = []

preview = json.loads(run("ocr", "delegate", "preview", *scope, "--format", "json"))
listed = {f["path"]: "REVIEW" for f in preview["reviewable_files"]}
listed.update({f["path"]: f["exclude_reason"] for f in preview["excluded_files"]})

for path, (status, old) in sorted(changes.items()):
    name = f"{old} -> {path}" if status in "RC" else path
    print(f"{listed.get(path, 'MISSING'):18} {status} {name}")

missing = changes.keys() - listed.keys()
extra = listed.keys() - changes.keys()
review = sum(result == "REVIEW" for result in listed.values())
print(f"git={len(changes)} review={review} excluded={len(listed) - review} "
      f"missing={len(missing)} extra={len(extra)}")
sys.exit(1 if missing or extra else 0)
```

重命名的文件按新路径比对，并同时显示旧路径。输出中没有的文件会标为 `MISSING`，脚本以退出码 1 结束。

```sh
python3 ../check_skipped.py main feature
```

以下是最后两行。使用 v1.15.0 比较提交范围时，没有文件消失，退出码为 0。

```text
default_path       M src/test/java/com/example/order/OrderServiceTest.java
git=12 review=4 excluded=8 missing=0 extra=0
```

### 在 1.14.5 中，已跟踪文件消失了

用 npm 上的旧版本检查同一个仓库，结果有所不同。

| 版本 | `config/local/pricing.yml` | 汇总 |
| --- | --- | --- |
| 1.14.5 | `MISSING` | `excluded=7 missing=1` |
| 1.14.6、1.15.0 | `gitignore` | `excluded=8 missing=0` |

1.14.5 只显示共有 11 个文件，没有任何迹象表明漏了一个。这个问题由 [issue #1804](https://github.com/alibaba/open-code-review/issues/1804) 报告，12 月 1 日合并 [PR #1805](https://github.com/alibaba/open-code-review/pull/1805) 后，该文件会连同原因一起列出。但也只是列出而已，1.15.0 仍然不会评审它。

### 在工作区中，文件现在仍可能消失

接下来制造 3 处未提交的变更，不带参数运行脚本。

```sh
mkdir target
printf 'class Report {}\n' > target/Report.java
printf 'class OrderFilter {}\n' > src/main/java/com/example/order/OrderFilter.java
printf 'rate: 12\n' > config/local/pricing.yml
python3 ../check_skipped.py; echo "exit=$?"
```

```text
REVIEW             M config/local/pricing.yml
REVIEW             ? src/main/java/com/example/order/OrderFilter.java
MISSING            ? target/Report.java
git=3 review=2 excluded=0 missing=1 extra=0
exit=1
```

`ocr` 自己显示的是 `2 reviewable / 2 total`。根据[源码注释](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/preview.go)，`target/`、`vendor/`、`node_modules/` 等目录中的未跟踪文件在生成 diff 之前就会被丢弃，因此也不计入总数。这是有意为之，目的是避免每次都读取庞大的依赖目录。

还有一点值得注意：`pricing.yml` 的结果正好相反。同一个文件，在提交范围中因 `gitignore` 被排除，在工作区中却是评审对象。也就是说，提交前评审过的文件，到了 PR 评审时可能会被跳过。

## 重新纳入测试和 vendor 包

撤销工作区中的实验变更，然后在仓库中创建 `.opencodereview/rule.json`。

```sh
git restore config/local/pricing.yml
rm target/Report.java src/main/java/com/example/order/OrderFilter.java
mkdir .opencodereview
```

```json
{
  "include": [
    "src/test/java/**/*.java",
    "**/test_*.py",
    "src/main/java/**/vendor/**"
  ],
  "exclude": ["docs/**"]
}
```

```sh
python3 ../check_skipped.py main feature
```

| 文件 | 无规则 | 应用规则后 |
| --- | --- | --- |
| `OrderServiceTest.java` | `default_path` | `REVIEW` |
| `test_sync_orders.py` | `default_path` | `REVIEW` |
| `vendor/VendorClient.java` | `default_path` | `REVIEW` |
| `docs/runbook.md` | `unsupported_ext` | `user_exclude` |
| 合计 | 评审 4，排除 8 | 评审 7，排除 5 |

`include` 的意思并不是“只评审这些文件”。`OrderService.java` 和 `application-prod.yml` 不匹配任何一条模式，却依然是评审对象。可以把它理解为绕过默认排除的例外列表。同一个文件同时匹配 `include` 和 `exclude` 时，以 `exclude` 为准。

因 `gitignore` 被排除的已跟踪文件，无法通过 `rule.json` 恢复。把 `.gitignore` 改为 `config/local/*` 和 `!config/local/pricing.yml` 并提交后，它才成为评审对象。只修改而不提交时，提交范围的比较结果不变。

<a id="network"></a>

## 没有 LLM 密钥和网络也能运行吗

我在一个没有 API 密钥和 OCR 配置的空主目录中运行了它，并用 macOS 的 `sandbox-exec` 设定：进程一旦使用网络就强制终止。作为对照的 `curl` 被终止，而设置了 `OCR_NO_UPDATE=1` 的 `ocr delegate preview` 正常完成。可见在本次实验条件下，它没有使用网络。

npm 版的启动器则不同。不设置这个变量时，它会在后台向 npm 注册表查询最新版本。根据源码，默认的检查间隔为 18 分钟。我把 `npm` 换成只记录参数的假命令，再运行 1.14.5，记录到了以下调用。

```text
i -g @alibaba-group/open-code-review@1.15.0
```

明明是安装在项目本地，它却**尝试进行全局升级**。设置该变量后，就没有出现这个调用。在 CI 等需要可复现结果的环境中，请在固定版本的同时设置 `OCR_NO_UPDATE=1`。

## 在团队中使用

1. **先用几个有代表性的 PR 做比对。** 查看 `default_path` 和 `unsupported_ext` 中有没有生产代码或重要文档。
2. **明确哪些有意跳过，哪些要重新纳入。** AI 是否也要评审测试，取决于成本和团队的评审方式。`include` 中只写需要恢复的文件。
3. **在 CI 中同时保留 `missing` 和排除列表。** 这个脚本不会把有原因的排除视为失败。在“评审完成”旁边注明“12 个中的 4 个”，需要人工查看哪些文件就一目了然。
4. **`rule.json` 的变更由人来评审。** 即使尚未提交，`rule.json` 也会立即生效。如果 CI 检出的是 PR 分支，PR 就有可能改变自身的评审范围。

没有进入 AI 评审的 Java 文件，仍可以交给测试和静态分析把关。各工具的分工可参考[提高 AI 生成的 Java 代码质量](/zh-CN/posts/2026-12-04-ai-java-code-quality/)。

本文没有验证 Linux、Windows 和实际的 LLM 评审结果。尤其要注意，文件被选为评审对象，并不保证智能体把它完整读完。
