---
{
  "language": "ko",
  "translationKey": "2026-12-24-codegraph-java-same-name-callers",
  "routeSlug": "2026-12-24-codegraph-java-same-name-callers",
  "title": "호출부가 없다던 메서드에 호출부가 있었다: CodeGraph의 Java 호출 관계 확인하기",
  "description": "CodeGraph 1.6.7은 이름이 같은 Java 클래스가 있으면 상속한 메서드의 호출을 다른 패키지의 클래스로 연결할 수 있습니다. 파일 네 개와 Commons CLI에서 재현하고, 컴파일 결과와 대조하는 스크립트를 제공합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple Silicon), Java 21.0.1, Node.js 22.17.0, Maven 3.10.0에서 CodeGraph 1.6.7을 실행했습니다. 스크립트는 JDK 17과 19에서도 확인했습니다. 수정 PR의 빌드, Windows와 Linux, Lombok, Kotlin, Gradle 다중 모듈은 시험하지 않았고, AI 에이전트도 실행하지 않았습니다.",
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

CodeGraph 1.6.7에서 Java 메서드의 호출부를 조회했더니 "호출부 없음"이 나왔습니다. 실제로는 호출하는 코드가 있었고, 그 호출은 **다른 패키지에 있는 같은 이름의 클래스**에 연결돼 있었습니다. 이 결과만 믿고 메서드를 지우거나 이름을 바꾸면 고쳐야 할 곳을 놓칠 수 있습니다.

두 조건이 겹칠 때 재현됐습니다.

- 호출한 메서드를 변수의 클래스가 직접 선언하지 않고 부모에게서 상속받는다.
- 단순 이름이 같은 다른 클래스가 같은 이름의 메서드를 직접 선언한다.

예를 들어 새 `help.HelpFormatter`와 예전 `HelpFormatter`가 함께 있는 [Apache Commons CLI](https://github.com/apache/commons-cli/tree/ef1162e8ff788607cb23cb907824f9ec6f45c98c)가 그렇습니다. 여기서는 호출 28건이 예전 클래스로 연결됐습니다. 이 글에서는 파일 네 개로 문제를 재현하고, 컴파일 결과와 대조하는 스크립트로 확인합니다.

실행 결과는 모두 2026년 12월 24일 macOS 27.2.1(Apple Silicon), Java 21.0.1, Node.js 22.17.0에서 얻었습니다.

## 어디서 잘못 이어지나

[CodeGraph](https://github.com/colbymchenry/codegraph)는 코드를 색인해 "누가 무엇을 호출하는가"를 그래프로 저장하고, AI 코딩 도구가 조회할 수 있게 하는 도구입니다. 명령줄에서도 쓸 수 있습니다. `callers`는 어떤 메서드를 호출하는 쪽을, `impact`는 그 메서드를 바꾸면 영향받는 코드를 보여 줍니다.

![CodeGraph 1.6.7이 f.printHelp 호출을 연결하는 흐름. f의 타입은 a.help.HelpFormatter다. 먼저 이 클래스가 printHelp를 직접 선언하는지 본다. 예이면 a.help.HelpFormatter에 맞게 연결한다. 아니요이면 이름이 HelpFormatter.printHelp로 끝나는 메서드를 찾는다. 없으면 부모 클래스로 올라가 a.help.AbstractHelpFormatter에 맞게 연결한다. 있으면 다른 패키지의 a.HelpFormatter에 잘못 연결한다.](/assets/img/architecture/2026-12-24-codegraph-java-same-name-callers-ko.svg)

문제는 오른쪽 경로입니다. 부모 클래스를 보기 전에 단순 이름으로 메서드를 찾고, 다른 패키지의 것이라도 나오면 거기에 연결합니다. [이슈 #3730](https://github.com/colbymchenry/codegraph/issues/3730)의 작성자는 후보가 하나일 때의 원인을 이렇게 추정했고, 설치된 1.6.7의 `name-matcher.js`를 읽어 보니 같은 구조였습니다. 동명 클래스를 하나 더 만들어 후보를 두 개로 늘려도 잘못 연결됐습니다. 그림은 이 사례에 필요한 분기만 옮긴 것입니다.

## 실습 준비

Node.js, JDK 17 이상, Git, Maven이 필요합니다. Maven은 마지막 실제 프로젝트 확인에만 씁니다. 패키지는 설치 후 약 300MB입니다.

```sh
mkdir codegraph-lab && cd codegraph-lab
npm init -y >/dev/null
npm install --save-exact @colbymchenry/codegraph@1.6.7
mkdir -p demo/src/a/help
```

`env.sh`는 `HOME`을 실습 폴더로 돌리고 사용 통계 전송을 끕니다.

```sh
# Load this in a terminal you use only for this lab: . ./env.sh
export HOME="$PWD/home" CODEGRAPH_TELEMETRY=0 PATH="$PWD/node_modules/.bin:$PATH"
mkdir -p "$HOME"
```

```sh
. ./env.sh
codegraph --version # 1.6.7
```

`codegraph install`은 실행하지 않습니다. Claude Code나 Cursor 같은 도구의 설정을 바꾸는 명령이며, 이 실습에는 필요 없습니다.

예제는 이슈 #3730의 네 파일입니다.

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

`Use`는 `a.help` 패키지에 있고 `a.HelpFormatter`를 import하지 않습니다. 따라서 4번 줄은 `AbstractHelpFormatter`에서 상속한 `printHelp`를 호출합니다.

## 호출부 조회하기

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

`Use.java:4`가 `a.HelpFormatter`의 호출부로 나오고, 실제로 호출되는 `AbstractHelpFormatter.printHelp`에는 호출부가 없습니다. 변경 영향을 물어도 자기 자신만 나옵니다.

```sh
codegraph impact a.help.AbstractHelpFormatter.printHelp --path demo
```

```text
Impact of changing "a.help.AbstractHelpFormatter.printHelp" — 1 affected symbols:

method a.help::AbstractHelpFormatter::printHelp (java) — src/a/help/AbstractHelpFormatter.java:4
src/a/help/AbstractHelpFormatter.java
  method      printHelp:4
```

`codegraph explore`도 이 메서드를 `nothing in the index refers to it`이라고 설명했습니다. 도움말에 따르면 AI 도구가 쓰는 MCP 도구 `codegraph_explore`와 같은 출력입니다. 에이전트를 실제로 실행해 보지는 않았지만, 이런 잘못된 입력을 받을 수 있습니다.

조건을 바꾸면 연결도 달라졌습니다.

| 조건 | 연결된 메서드 | 결과 |
| --- | --- | --- |
| 원래 네 파일 | `a.HelpFormatter.printHelp` | 틀림 |
| `a.HelpFormatter` 삭제 | `AbstractHelpFormatter.printHelp` | 맞음 |
| `a.help.HelpFormatter`가 `printHelp`를 직접 선언 | `a.help.HelpFormatter.printHelp` | 맞음 |
| 직접 선언한 `render` 호출 | `a.help.HelpFormatter.render` | 맞음 |

## 정답은 컴파일러에게 묻기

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

바이트코드에는 `a/help/HelpFormatter.printHelp`라고 적혀 있습니다. 이는 변수의 타입이며, 메서드를 선언한 클래스가 아닐 수 있습니다. 그 클래스에는 `printHelp`가 없고 부모인 `AbstractHelpFormatter`에 있으므로 실제 선언 위치는 부모입니다. `a.HelpFormatter`는 상속 관계 어디에도 없습니다.

## 바꾸기 전에 대조하기

먼저 텍스트 검색으로 이름이 같은 클래스와 메서드를 찾습니다.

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

클래스가 두 개 나오면 `callers` 결과를 그대로 믿지 말고 확인합니다. 이때 `callers`에는 `printHelp`처럼 메서드 이름만 넣어 보세요. 같은 이름의 메서드가 모두 나와 잘못 붙은 호출도 보입니다.

호출이 많으면 눈으로 대조하기 어렵습니다. `check-callers.mjs`는 앞에서 손으로 한 판정을 모든 클래스 파일에 반복하고, 그 결과를 CodeGraph의 답과 `파일:줄` 단위로 비교합니다.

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

문제가 있는 `demo`와 동명 클래스를 뺀 `control`에서 실행합니다. 마지막에는 소스만 고친 상태를 흉내 냅니다.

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

- **0:** 양쪽의 호출 위치가 모두 같습니다.
- **1:** 다릅니다. `graph missed`는 CodeGraph가 놓친 곳, `graph only`는 CodeGraph에만 있는 곳입니다.
- **2:** 판정할 수 없습니다. 색인이 없거나 오래됨, 소스보다 오래된 클래스 파일, 컴파일되지 않은 소스, `codegraph` 실행 실패를 각각 만들어 확인했습니다. 양쪽 모두 호출이 0건일 때도 2입니다.

`codegraph callers`는 호출부가 없을 때도, 메서드 이름을 찾지 못했을 때도 종료 코드가 0이었습니다. 그래서 종료 코드만으로 판단하면 안 됩니다.

## 실제 프로젝트에서 확인하기

Commons CLI의 커밋 `ef1162e`에서 실행했습니다. 테스트 코드의 클래스 폴더도 함께 넘깁니다.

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

| 메서드 | 컴파일러 | CodeGraph | 일치 |
| --- | --- | --- | --- |
| `help.AbstractHelpFormatter.printHelp` | 26 | 2 | 2 |
| `help.AbstractHelpFormatter.printOptions` | 5 | 2 | 2 |
| `help.AbstractHelpFormatter.getSyntaxPrefix` | 2 | 0 | 0 |
| `help.AbstractHelpFormatter.setSyntaxPrefix` | 1 | 0 | 0 |
| `CommandLine.hasOption` | 244 | 244 | 244 |

앞의 네 메서드에서 놓친 호출은 30건입니다. 그중 28건(`printHelp` 22, `printOptions` 3, `getSyntaxPrefix` 2, `setSyntaxPrefix` 1)은 예전 `HelpFormatter`에 연결돼 있었습니다. 나머지 2건은 `builder().get().printHelp(...)`처럼 길게 이어 쓴 호출로, 어디에도 연결되지 않았습니다. 반면 `hasOption`은 244건이 모두 맞았습니다. 이 결함 하나로 CodeGraph 전체의 정확도를 판단할 수는 없습니다.

컴파일러 쪽 숫자는 javac의 구문 트리 API로 따로 세어도 같았습니다.

### 중첩 클래스에서도 비슷한 문제

[이슈 #3729](https://github.com/colbymchenry/codegraph/issues/3729)도 재현됐습니다. `Option.builder("a").get()`이 `Option.Builder.get`이 아니라 `CommandLine.Builder.get`으로 이어집니다. 둘 다 중첩 클래스 이름이 `Builder`입니다. Commons CLI에서 `CommandLine.Builder.get`에 연결된 호출은 58건이었고, 그중 56건은 다른 `Builder`의 메서드를 부르는 코드였습니다.

## 스크립트가 놓치는 것

- **리플렉션:** `getMethod("printHelp", ...)` 같은 호출은 CodeGraph와 스크립트 모두 찾지 못했습니다. 문자열, 설정 파일, 템플릿에 적힌 이름도 마찬가지이므로 텍스트 검색을 함께 합니다.
- **오버라이드:** 부모 타입 변수로 부른 호출은 부모 메서드의 호출부로 셉니다. 오버라이드한 메서드를 바꿀 때는 부모 메서드도 확인합니다.
- **오버로드와 같은 줄의 호출:** 이름이 같은 오버로드는 합치고, 한 줄에 여러 번 부르면 한 곳으로 셉니다. 그 줄에 잘못된 연결이 섞여 있어도 `SAME`이 나올 수 있습니다.
- **여러 줄에 걸친 호출:** 두 도구가 서로 다른 줄 번호를 기록해, 맞는 연결도 `DIFFERENT`로 나올 수 있습니다.
- **프로젝트 밖의 호출부:** 다른 저장소에서 이 라이브러리를 쓰는 코드는 알 수 없습니다.

`SAME`은 두 결과가 같다는 뜻일 뿐, 바꿔도 안전하다는 보장은 아닙니다. 변경한 뒤에는 테스트 코드까지 다시 컴파일하고 테스트를 실행합니다. Lombok, Kotlin, Gradle 다중 모듈 프로젝트에서는 스크립트를 시험하지 않았습니다.

## 지금 할 일

12월 24일 기준 최신 정식판은 1.6.7이고, 두 이슈와 수정 PR([#3763](https://github.com/colbymchenry/codegraph/pull/3763), [#3746](https://github.com/colbymchenry/codegraph/pull/3746))은 모두 열려 있습니다. 수정된 버전이 나오면 `codegraph index`로 다시 색인하고 같은 스크립트를 실행해 보세요.

그전까지는 메서드를 지우거나 이름을 바꾸기 전에 동명 클래스부터 찾고, 있으면 컴파일 결과와 대조합니다. AI 도구의 결과에서 빠진 범위를 확인하는 다른 예는 [AI 코드 리뷰가 건너뛴 파일 찾기](/ko/posts/2026-12-23-ocr-skipped-files/)에서 다뤘습니다.

실습이 끝나면 터미널을 닫고 `codegraph-lab` 폴더를 지웁니다.
