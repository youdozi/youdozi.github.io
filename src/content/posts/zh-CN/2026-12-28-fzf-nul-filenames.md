---
{
  "language": "zh-CN",
  "translationKey": "2026-12-28-fzf-nul-filenames",
  "routeSlug": "2026-12-28-fzf-nul-filenames",
  "title": "用 find 和 fzf 保留文件名中的换行符",
  "description": "通过实际传入的参数个数和字节表示，对比 find 的默认按行输出、fzf 仅使用 --read0 和全程使用 NUL 分隔这三种情况。",
  "categories": [
    "shell"
  ],
  "tags": [
    "shell",
    "find",
    "fzf",
    "xargs"
  ],
  "kind": "post",
  "publishedAt": "2026-12-28T17:49:22+09:00",
  "reviewedAt": "2026-12-28",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1 arm64 上使用 Bash 3.2.57、fzf 0.77.0 和 Python 3.13.0，以非交互方式验证了实验文件名作为参数传递的五种情况。",
  "reviewSources": [
    "https://github.com/junegunn/fzf/blob/v0.77.0/man/man1/fzf.1"
  ]
}
---

要将含有换行符的文件名从 `find` 经 `fzf` 传给另一个命令，可以用 `find -print0`、`fzf --read0 --print0` 和 `xargs -0`，让每个环节都用 NUL（字节值 `0x00`）分隔路径。文件名可以包含空格和换行符，但不能包含 NUL。fzf 的 `--read0` 决定如何拆分输入条目，`--print0` 则决定每个选中条目后输出哪个分隔符。[fzf 0.77.0 手册](https://github.com/junegunn/fzf/blob/v0.77.0/man/man1/fzf.1)

## 用同样两个文件对比分隔符

实验在 macOS 27.2.1（26B131，arm64）上运行，使用系统自带的 BSD `find` 和 `xargs`，以及 Bash 3.2.57、fzf 0.77.0（d93e5f50）和 Python 3.13.0。BSD `find -s` 固定路径的输出顺序。空查询 `--filter=''` 让全部条目以非交互模式通过 fzf。测试范围限于这一配置，交互式选择界面、其他 Shell 和平台均未验证。

将代码保存为 `demo.sh`，再用 `/bin/bash --noprofile --norc demo.sh` 运行。脚本会在新建的临时目录里创建两个空文件，并将目录位置写到标准错误。Python 只打印收到的路径参数个数和每个参数的字节表示。

![三种流程都依次经过 find、fzf 和 xargs -0。A 在输入处遇到 LF 就拆分路径，得到三个参数。B 的输出以 LF 分隔，两条路径合成一个参数。C 全程以 NUL 分隔，传入原来的两条路径。](/assets/img/architecture/2026-12-28-fzf-nul-filenames-zh-CN.svg)

图中的 LF 是换行字节（`0x0a`）。在 A 到 C 中，`xargs -0` 始终期待同一种分隔符，变化的是 `find` 和 fzf 使用的分隔符。

```bash
set -eo pipefail
unset FZF_DEFAULT_OPTS FZF_DEFAULT_OPTS_FILE

demo=$(mktemp -d "${TMPDIR:-/tmp}/fzf-nul.XXXXXXXX")
printf 'fixture: %s\n' "$demo" >&2
cd "$demo"
touch $'line\nbreak.txt' 'two words.txt'

show_argv='import os, sys
args = sys.argv[1:]
print(f"argc={len(args)}")
for arg in args:
    print(repr(os.fsencode(arg)))'

selected() {
    find -s . -type f -print0 | fzf --no-sort --filter='' --read0 --print0
}

printf '%s\n' 'A: newline input, NUL output'
find -s . -type f | fzf --no-sort --filter='' --print0 |
    xargs -0 python3 -c "$show_argv"

printf '%s\n' 'B: NUL input, newline output'
find -s . -type f -print0 | fzf --no-sort --filter='' --read0 |
    xargs -0 python3 -c "$show_argv"

printf '%s\n' 'C: NUL input and output'
selected | xargs -0 python3 -c "$show_argv"

printf '%s\n' 'D: command substitution in Bash'
paths=$(selected)
python3 -c "$show_argv" "$paths"

printf '%s\n' 'E: newline reader'
selected | while IFS= read -r path; do
    python3 -c "$show_argv" "$path"
done
```

## 从实际输出看路径边界在哪里丢失

以下是标准输出。`b'…'` 中的 `\n` 表示参数中实际含有一个换行字节。

```text
A: newline input, NUL output
argc=3
b'./line'
b'break.txt'
b'./two words.txt'
B: NUL input, newline output
argc=1
b'./line\nbreak.txt\n./two words.txt\n'
C: NUL input and output
argc=2
b'./line\nbreak.txt'
b'./two words.txt'
D: command substitution in Bash
argc=1
b'./line\nbreak.txt./two words.txt'
E: newline reader
argc=1
b'./line'
```

**A 在输入时拆开了路径。** `find` 默认输出中，文件名里的 LF 和路径末尾的 LF 是同一个字节。fzf 将 `./line` 和 `break.txt` 读作两个条目。`--print0` 在已经分开的每个条目后写入 NUL。

**B 在输出时把路径合在一起。** `--read0` 完整地读入两条路径。fzf 在每个结果后写入 LF，寻找 NUL 分隔符的 `xargs -0` 因此只传出一个参数，连最后的 LF 也包含在内。

**C 保留了两条路径。** `xargs -0` 只在 NUL 处拆分。`./line\nbreak.txt` 中的 LF 和 `./two words.txt` 中的空格都留在各自的参数内。

## Shell 也可能破坏以 NUL 分隔的输出

在 D 中，测试用的 Bash 3.2.57 执行命令替换 `$(selected)` 时丢弃了 NUL 字节。即使给变量展开加引号，两条路径也会拼成一个参数。在 E 中，`IFS= read -r` 仍然读到 LF 就结束。它只处理文件名中 LF 之前的部分。余下的数据在遇到 LF 前就到达 EOF，因此不会进入循环体。这两个例子都从 C 的输出流开始。把该输出直接通过管道交给 `xargs -0` 就能保留 NUL 边界。
