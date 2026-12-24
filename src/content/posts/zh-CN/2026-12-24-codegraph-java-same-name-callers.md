---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-codegraph-java-same-name-callers",
  "routeSlug": "2026-12-24-codegraph-java-same-name-callers",
  "title": "CodeGraph 说没有调用方，其实有：核对 Java 调用关系",
  "description": "存在同名 Java 类时，CodeGraph 1.6.7 可能把对继承方法的调用连到另一个包的类。本文用四个文件和 Commons CLI 复现问题，并提供与编译结果核对的脚本。",
  "categories": [
    "ai"
  ],
  "tags": [
    "codegraph",
    "java",
    "code-graph",
    "ai-coding",
    "refactoring"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T10:30:03+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1（Apple Silicon）、Java 21.0.1、Node.js 22.17.0、Maven 3.10.0 上运行了 CodeGraph 1.6.7。脚本也在 JDK 17 和 19 上确认过。没有测试修复 PR 的构建、Windows 和 Linux、Lombok、Kotlin 以及 Gradle 多模块项目，也没有运行 AI 智能体。",
  "reviewSources": [
    "https://github.com/colbymchenry/codegraph/issues/3730",
    "https://github.com/colbymchenry/codegraph/issues/3729",
    "https://github.com/colbymchenry/codegraph/pull/3763",
    "https://github.com/colbymchenry/codegraph/pull/3746",
    "https://github.com/colbymchenry/codegraph/releases/tag/v1.6.7",
    "https://github.com/apache/commons-cli/tree/ef1162e8ff788607cb23cb907824f9ec6f45c98c"
  ]
}
---

我用 CodeGraph 1.6.7 查询一个 Java 方法的调用方，得到的答案是“没有调用方”。实际上有代码在调用它，只是这次调用被连到了**另一个包里的同名类**。如果只凭这个结果删除方法或改名，就可能漏掉需要修改的地方。

同时满足下面两个条件时，问题可以复现：

- 变量所属的类没有自己声明被调用的方法，而是从父类继承。
- 另一个简单名称相同的类，自己声明了同名方法。

[Apache Commons CLI](https://github.com/apache/commons-cli/tree/ef1162e8ff788607cb23cb907824f9ec6f45c98c) 就是一个例子：新的 `help.HelpFormatter` 和旧的 `HelpFormatter` 同时存在，有 28 处调用被连到了旧类。本文先用四个文件复现问题，再用脚本与编译结果核对。

所有运行结果均于 2026 年 12 月 24 日在 macOS 27.2.1（Apple Silicon）、Java 21.0.1、Node.js 22.17.0 上取得。

## 连接错在哪里

[CodeGraph](https://github.com/colbymchenry/codegraph) 会为代码建立索引，把“谁调用了什么”存成图，供 AI 编程工具查询，也可以在命令行使用。`callers` 显示某个方法的调用方，`impact` 显示修改该方法会影响到的代码。

![CodeGraph 1.6.7 连接 f.printHelp 调用的流程。f 的类型是 a.help.HelpFormatter。先检查这个类自己是否声明了 printHelp。是，则正确连到 a.help.HelpFormatter。否，则查找名称以 HelpFormatter.printHelp 结尾的方法。没有找到时，向上查找父类，正确连到 a.help.AbstractHelpFormatter。找到时，错误连到另一个包的 a.HelpFormatter。](/assets/img/architecture/2026-12-24-codegraph-java-same-name-callers-zh-CN.svg)

问题出在右侧这条路径：CodeGraph 在查看父类之前，先按简单名称查找方法，即使找到的方法在另一个包里，也会连过去。[issue #3730](https://github.com/colbymchenry/codegraph/issues/3730) 的作者针对只有一个候选的情况推测了这一原因。我阅读了已安装的 1.6.7 中的 `name-matcher.js`，结构与此一致。再添加一个同名类、让候选变成两个后，连接仍然是错的。图中只画出了与本例有关的分支。

## 准备实验

需要 Node.js、JDK 17 或更高版本、Git 和 Maven。Maven 只在最后检查真实项目时使用。安装后的软件包约占 300 MB。

```sh
mkdir codegraph-lab && cd codegraph-lab
npm init -y >/dev/null
npm install --save-exact @colbymchenry/codegraph@1.6.7
mkdir -p demo/src/a/help
```

`env.sh` 把 `HOME` 指向实验目录，并关闭使用统计上报。

```sh
# Load this in a terminal you use only for this lab: . ./env.sh
export HOME="$PWD/home" CODEGRAPH_TELEMETRY=0 PATH="$PWD/node_modules/.bin:$PATH"
mkdir -p "$HOME"
```

```sh
. ./env.sh
codegraph --version # 1.6.7
```

不要运行 `codegraph install`。它会修改 Claude Code、Cursor 等工具的设置，本实验不需要。

示例使用 issue #3730 中的四个文件。

`demo/src/a/HelpFormatter.java`

```java
package a;

public class HelpFormatter {
    public void printHelp(String syntax, boolean auto) { }
}
```

`demo/src/a/help/AbstractHelpFormatter.java`

```java
package a.help;

public abstract class AbstractHelpFormatter {
    public void printHelp(String syntax, boolean auto) { }
}
```

`demo/src/a/help/HelpFormatter.java`

```java
package a.help;

public class HelpFormatter extends AbstractHelpFormatter {
    public void render() { }
}
```

`demo/src/a/help/Use.java`

```java
package a.help;

public class Use {
    void inherited(HelpFormatter f) { f.printHelp("x", true); }
    void own(HelpFormatter f) { f.render(); }
}
```

`Use` 位于 `a.help` 包，没有导入 `a.HelpFormatter`。因此第 4 行调用的是从 `AbstractHelpFormatter` 继承的 `printHelp`。

## 查询调用方

```sh
codegraph init -y demo
codegraph callers printHelp --path demo
```

```text
Callers of "printHelp" — 2 distinct definitions (narrow with --file):

method a::HelpFormatter::printHelp (java) — src/a/HelpFormatter.java:4 (1):

method      inherited
  src/a/help/Use.java:4


method a.help::AbstractHelpFormatter::printHelp (java) — src/a/help/AbstractHelpFormatter.java:4 (0):

  (no callers)
```

`Use.java:4` 被列为 `a.HelpFormatter` 的调用方，而真正被调用的 `AbstractHelpFormatter.printHelp` 却没有调用方。查询修改影响时，也只返回方法自身。

```sh
codegraph impact a.help.AbstractHelpFormatter.printHelp --path demo
```

```text
Impact of changing "a.help.AbstractHelpFormatter.printHelp" — 1 affected symbols:

method a.help::AbstractHelpFormatter::printHelp (java) — src/a/help/AbstractHelpFormatter.java:4
src/a/help/AbstractHelpFormatter.java
  method      printHelp:4
```

`codegraph explore` 对这个方法的描述也是 `nothing in the index refers to it`。根据帮助信息，它的输出与 AI 工具使用的 MCP 工具 `codegraph_explore` 相同。我没有实际运行智能体，但它有可能收到这样的错误输入。

改变条件后，连接目标也随之变化：

| 条件 | 连到的方法 | 结果 |
| --- | --- | --- |
| 原来的四个文件 | `a.HelpFormatter.printHelp` | 错误 |
| 删除 `a.HelpFormatter` | `AbstractHelpFormatter.printHelp` | 正确 |
| `a.help.HelpFormatter` 自己声明 `printHelp` | `a.help.HelpFormatter.printHelp` | 正确 |
| 调用该类自己声明的 `render` | `a.help.HelpFormatter.render` | 正确 |

## 以编译器的结果为准

```sh
javac -d demo/out $(find demo/src -name '*.java')
javap -p -c -cp demo/out a.help.Use | grep invokevirtual
javap -p -cp demo/out a.help.HelpFormatter a.help.AbstractHelpFormatter
```

```text
       4: invokevirtual #9                  // Method a/help/HelpFormatter.printHelp:(Ljava/lang/String;Z)V
       1: invokevirtual #15                 // Method a/help/HelpFormatter.render:()V
Compiled from "HelpFormatter.java"
public class a.help.HelpFormatter extends a.help.AbstractHelpFormatter {
  public a.help.HelpFormatter();
  public void render();
}
Compiled from "AbstractHelpFormatter.java"
public abstract class a.help.AbstractHelpFormatter {
  public a.help.AbstractHelpFormatter();
  public void printHelp(java.lang.String, boolean);
}
```

字节码中写的是 `a/help/HelpFormatter.printHelp`。这是变量的类型，不一定是声明该方法的类。这个类里没有 `printHelp`，它的父类 `AbstractHelpFormatter` 里才有，所以实际的声明位置是父类。`a.HelpFormatter` 完全不在这条继承链上。

## 修改之前先核对

先用文本搜索查找同名的类和方法。

```sh
grep -rnE '(class|interface|enum|record) +HelpFormatter\b' demo/src
grep -rnw printHelp demo/src
```

```text
demo/src/a/HelpFormatter.java:3:public class HelpFormatter {
demo/src/a/help/HelpFormatter.java:3:public class HelpFormatter extends AbstractHelpFormatter {
demo/src/a/HelpFormatter.java:4:    public void printHelp(String syntax, boolean auto) { }
demo/src/a/help/Use.java:4:    void inherited(HelpFormatter f) { f.printHelp("x", true); }
demo/src/a/help/AbstractHelpFormatter.java:4:    public void printHelp(String syntax, boolean auto) { }
```

如果搜到两个类，就不要直接相信 `callers` 的结果，先核对一下。查询时可以只传方法名，例如 `printHelp`。这样会列出所有同名方法，连错的调用也能看到。

调用很多时，靠肉眼很难逐一核对。`check-callers.mjs` 会对所有类文件重复上面的手工判断，再以 `文件:行号` 为单位与 CodeGraph 的答案比较。

```js
// Usage: node check-callers.mjs <project> <package.Class.method> <classes dir>...
// Compares CodeGraph callers with the calls javac wrote into the class files.
// Exit codes: 0 = same call sites, 1 = different, 2 = could not check.
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const stop = (message) => { console.error(`CANNOT CHECK: ${message}`); process.exit(2); };
process.on('uncaughtException', (error) => stop(error.message));
const run = (command, args) => {
  try {
    return execFileSync(command, args, { encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) { return stop(`${command} failed: ${error.stderr || error.message}`); }
};
const json = (text) => { try { return JSON.parse(text); } catch { return stop(`codegraph said: ${text.trim()}`); } };
const skipped = (path, name) => /^(\..*|node_modules)$/.test(name)
  || (/^(target|build|out)$/.test(name) && !/(^|[/\\])src([/\\]|$)/.test(path)); // build output, not a package
const findSources = (dir, path = '') => readdirSync(join(dir, path), { withFileTypes: true }).flatMap((entry) => {
  const child = join(path, entry.name);
  if (entry.isDirectory()) return skipped(path, entry.name) ? [] : findSources(dir, child);
  return entry.name.endsWith('.java') ? [child] : [];
});
const modified = (file) => statSync(file).mtimeMs;
const dotted = (name) => name.replace(/::|[/$]/g, '.');

const [project, target, ...classDirs] = process.argv.slice(2);
if (!project || !target?.includes('.') || classDirs.length === 0) stop('usage: <project> <package.Class.method> <classes dir>...');
const targetClass = target.slice(0, target.lastIndexOf('.'));
const targetMethod = target.slice(target.lastIndexOf('.') + 1);

// 1. The index and the class files must match the current source.
const status = json(run('codegraph', ['status', project, '--json']));
const pending = Object.values(status.pendingChanges ?? { unknown: 1 }).some((count) => count > 0);
if (status.index?.state !== 'complete' || pending) stop('the index is missing or out of date; run codegraph init or codegraph sync');
const sources = findSources(project).filter((file) => !/(package|module)-info\.java$/.test(file));
const classFiles = classDirs.flatMap((dir) => readdirSync(dir, { recursive: true })
  .filter((name) => name.endsWith('.class') && !name.endsWith('module-info.class')).map((name) => join(dir, name)));
if (sources.length === 0 || classFiles.length === 0) stop('no .java or .class files found');

// 2. Read class headers, declared methods and call instructions from javap.
const classes = new Map();
let type, method, classFile;
const closeMethod = () => {
  for (const call of method?.calls ?? []) {
    call.line = method.lines.filter(([, start]) => start <= call.offset).at(-1)?.[0];
    type.calls.push(call);
  }
  method = undefined;
};
const names = (text) => text ? text.split(',').map((name) => dotted(name.trim())) : [];
for (let i = 0; i < classFiles.length; i += 200) {
  for (const line of run('javap', ['-p', '-v', ...classFiles.slice(i, i + 200)]).split('\n')) {
    let m;
    if ((m = /^Classfile (.+)$/.exec(line))) {
      classFile = m[1];
    } else if (/^(\w.* )?(class|interface) \S/.test(line)) {
      closeMethod();
      let header = line;
      while (/<[^<>]*>/.test(header)) header = header.replace(/<[^<>]*>/g, '');
      m = /\b(?:class|interface) (\S+)(?: extends (.+?))?(?: implements (.+?))?$/.exec(header);
      type = { raw: m[1], built: modified(classFile), parents: [...names(m[2]), ...names(m[3])], declared: new Set(),
        calls: [], handles: new Map() };
      classes.set(dotted(m[1]), type);
    } else if ((m = /^  (?![#\d])\S.*?([^\s(]+)\(.*\).*;$|^  static \{\};$/.exec(line))) {
      closeMethod();
      method = { name: m[1] ?? '<clinit>', calls: [], lines: [] };
    } else if (method && (m = /^    descriptor: (\S+)/.exec(line))) {
      method.descriptor = m[1];
    } else if (method && (m = /^    flags: (.*)/.exec(line))) {
      if (!m[1].includes('ACC_SYNTHETIC')) type.declared.add(method.name + method.descriptor);
      method.bridge = m[1].includes('ACC_BRIDGE'); // written by javac, not in the source
    } else if (method && (m = /^\s+(\d+): invoke\w+ .*\/\/ (?:Interface)?Method (?:(\S+)\.)?([^\s.:]+):(\S+)/.exec(line))) {
      const call = { offset: +m[1], owner: dotted(m[2] ?? type.raw), name: m[3], descriptor: m[4] };
      if (!method.bridge) method.calls.push(call);
    } else if (method && (m = /^\s+(\d+): invokedynamic .*\/\/ InvokeDynamic #(\d+):/.exec(line))) {
      const call = { offset: +m[1], bootstrap: m[2] };
      method.calls.push(call);
    } else if (method && (m = /^\s+line (\d+): (\d+)$/.exec(line))) {
      method.lines.push([+m[1], +m[2]]);
    } else if ((m = /^SourceFile: "(.+)"/.exec(line))) {
      closeMethod();
      type.source = [...type.raw.split('.').slice(0, -1), m[1]].join('/');
    } else if ((m = /^  (\d+): #\d+ REF_/.exec(line))) {
      type.bootstrap = m[1];
    } else if ((m = /^\s+#\d+ REF_\w+ (\S+)\.([^\s.:]+):(\S+)/.exec(line))) {
      type.handles.set(type.bootstrap, { owner: dotted(m[1]), name: m[2], descriptor: m[3] }); // Foo::bar
    }
  }
}
const compiled = new Map(); // source file -> time of its oldest class file
for (const { source, built } of classes.values()) compiled.set(source, Math.min(built, compiled.get(source) ?? Infinity));
const inPackage = (file) => [...compiled.keys()].find((source) => `/${file}`.endsWith(`/${source}`));
const uncompiled = sources.filter((file) => !inPackage(file));
if (uncompiled.length > 0) stop(`${uncompiled.length} source files have no class file, e.g. ${uncompiled[0]}`);
const stale = sources.find((file) => modified(join(project, file)) > compiled.get(inPackage(file)));
if (stale) stop(`${stale} is newer than its class file; compile again`);

// 3. The class file names the receiver type. Climb to the class that declares the method.
const declaring = (owner, key) => {
  const item = classes.get(owner);
  if (!item) return undefined;
  if (item.declared.has(key)) return owner;
  for (const parent of item.parents) {
    const found = declaring(parent, key);
    if (found) return found;
  }
};
if (![...(classes.get(targetClass)?.declared ?? [])].some((key) => key.startsWith(`${targetMethod}(`))) {
  stop(`${targetClass} does not declare ${targetMethod}`);
}
const fromCompiler = new Set();
for (const item of classes.values()) {
  for (const { line, bootstrap, ...direct } of item.calls) {
    const call = bootstrap ? item.handles.get(bootstrap) : direct;
    if (call?.name === targetMethod && declaring(call.owner, call.name + call.descriptor) === targetClass) {
      fromCompiler.add(`${item.source}:${line}`);
    }
  }
}

// 4. Ask CodeGraph for the same method. Skip links it guessed for dynamic dispatch.
const answer = json(run('codegraph', ['callers', target, '--path', project, '--limit', '100000', '--json']));
const definitions = answer.definitions.filter(({ definition }) => dotted(definition.qualifiedName) === target);
if (definitions.length === 0 || definitions.some((item) => item.truncated)) stop('no complete CodeGraph answer for this method');
const fromGraph = new Set();
for (const { callers, edges } of definitions) {
  const files = new Map(callers.map((caller) => [caller.id, caller.filePath]));
  for (const edge of edges) {
    if (edge.provenance !== 'heuristic') fromGraph.add(`${inPackage(files.get(edge.source))}:${edge.line}`);
  }
}

// 5. Classes that share a simple name with the target class or one of its subclasses.
const isA = (name) => name === targetClass || (classes.get(name)?.parents ?? []).some(isA);
const simple = (name) => name.slice(name.lastIndexOf('.') + 1);
const family = [...classes.keys()].filter(isA);
const namesakes = [...classes.keys()].filter((name) => !isA(name) && family.some((own) => simple(own) === simple(name)));

const print = (label, items) => items.sort().forEach((item) => console.log(`${label} ${item}`));
print('same-name class:', namesakes);
print('graph missed:', [...fromCompiler].filter((site) => !fromGraph.has(site)));
print('graph only:', [...fromGraph].filter((site) => !fromCompiler.has(site)));
const both = [...fromCompiler].filter((site) => fromGraph.has(site)).length;
console.log(`compiler=${fromCompiler.size} graph=${fromGraph.size} both=${both}`);
if (fromCompiler.size + fromGraph.size === 0) stop('neither side found a call; use text search');
if (both !== fromCompiler.size || both !== fromGraph.size) { console.log('DIFFERENT'); process.exit(1); }
console.log('SAME');
```

分别对有问题的 `demo` 和去掉同名类的 `control` 运行。最后一次模拟编译之后源码又有改动的情况。

```sh
cp -Rp demo control
rm -rf control/.codegraph control/out control/src/a/HelpFormatter.java
codegraph init -y control
javac -d control/out $(find control/src -name '*.java')

check() { node check-callers.mjs "$@"; echo "exit=$?"; }
check demo a.help.AbstractHelpFormatter.printHelp demo/out
check control a.help.AbstractHelpFormatter.printHelp control/out
touch demo/src/a/help/Use.java
check demo a.help.AbstractHelpFormatter.printHelp demo/out
```

```text
same-name class: a.HelpFormatter
graph missed: a/help/Use.java:4
compiler=1 graph=0 both=0
DIFFERENT
exit=1
compiler=1 graph=1 both=1
SAME
exit=0
CANNOT CHECK: src/a/help/Use.java is newer than its class file; compile again
exit=2
```

- **0：** 两边的调用位置完全相同。
- **1：** 存在差异。`graph missed` 是 CodeGraph 漏掉的位置，`graph only` 是只有 CodeGraph 才有的位置。
- **2：** 无法判断。我分别制造了以下情况来验证：没有索引、索引过期、类文件比源码旧、有源码未编译、`codegraph` 无法运行。两边都是 0 处调用时也返回 2。

无论是没有调用方，还是根本找不到方法名，`codegraph callers` 的退出码都是 0。所以不能只看它的退出码。

## 在真实项目中检查

在 Commons CLI 的提交 `ef1162e` 上运行。测试代码的类目录也要一并传入。

```sh
git clone -q https://github.com/apache/commons-cli.git
git -C commons-cli checkout -q ef1162e8ff788607cb23cb907824f9ec6f45c98c
(cd commons-cli && mvn -q -B -Dmaven.repo.local="$HOME/m2" test-compile)
codegraph init -y commons-cli

cli() { check commons-cli "org.apache.commons.cli.$1" commons-cli/target/classes commons-cli/target/test-classes | tail -n 3; }
cli help.AbstractHelpFormatter.printHelp
cli CommandLine.hasOption
```

```text
compiler=26 graph=2 both=2
DIFFERENT
exit=1
compiler=244 graph=244 both=244
SAME
exit=0
```

| 方法 | 编译器 | CodeGraph | 一致 |
| --- | --- | --- | --- |
| `help.AbstractHelpFormatter.printHelp` | 26 | 2 | 2 |
| `help.AbstractHelpFormatter.printOptions` | 5 | 2 | 2 |
| `help.AbstractHelpFormatter.getSyntaxPrefix` | 2 | 0 | 0 |
| `help.AbstractHelpFormatter.setSyntaxPrefix` | 1 | 0 | 0 |
| `CommandLine.hasOption` | 244 | 244 | 244 |

前四个方法共漏掉 30 处调用。其中 28 处（`printHelp` 22、`printOptions` 3、`getSyntaxPrefix` 2、`setSyntaxPrefix` 1）被连到了旧的 `HelpFormatter`。另外 2 处是 `builder().get().printHelp(...)` 这样的长链式调用，没有连到任何方法。不过，`hasOption` 的 244 处全部正确，不能凭这一个缺陷判断 CodeGraph 的整体准确度。

编译器一侧的数字，与我用 javac 语法树 API 另行统计的结果一致。

### 嵌套类也有类似问题

[issue #3729](https://github.com/colbymchenry/codegraph/issues/3729) 也能复现。`Option.builder("a").get()` 没有连到 `Option.Builder.get`，而是连到了 `CommandLine.Builder.get`。两个嵌套类都叫 `Builder`。在 Commons CLI 中，连到 `CommandLine.Builder.get` 的调用有 58 处，其中 56 处实际调用的是其他 `Builder` 的方法。

## 脚本会漏掉什么

- **反射：** 对于 `getMethod("printHelp", ...)` 这样的调用，CodeGraph 和脚本都没有找到。写在字符串、配置文件和模板里的名称也一样，所以还要配合文本搜索。
- **重写：** 通过父类型变量发起的调用，会算作对父类方法的调用。修改重写的方法时，也要检查父类方法。
- **重载与同一行的调用：** 同名重载会合并统计，同一行有多次调用时只算一处。即使其中混有连错的调用，也可能显示 `SAME`。
- **跨行调用：** 两边记录的行号不同，连接正确时也可能显示 `DIFFERENT`。
- **项目之外的调用方：** 看不到其他仓库中使用这个库的代码。

`SAME` 只表示两边结果一致，并不保证修改是安全的。修改后要连同测试代码一起重新编译，并运行测试。我没有在使用 Lombok、Kotlin 或 Gradle 多模块的项目上试过这个脚本。

## 现在可以做什么

截至 12 月 24 日，最新正式版是 1.6.7。两个 issue 均未关闭，对应的修复 PR（[#3763](https://github.com/colbymchenry/codegraph/pull/3763)、[#3746](https://github.com/colbymchenry/codegraph/pull/3746)）也尚未合并。修复版本发布后，用 `codegraph index` 重建索引，再运行同一个脚本。

在此之前，删除方法或改名前先查找同名类；如果有，就与编译结果核对。关于检查 AI 工具遗漏范围的另一个例子，可以参考[找出 AI 代码评审跳过的文件](/zh-CN/posts/2026-12-23-ocr-skipped-files/)。

实验结束后，关闭终端并删除 `codegraph-lab` 目录。
