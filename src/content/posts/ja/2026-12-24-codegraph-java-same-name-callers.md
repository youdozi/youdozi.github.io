---
{
  "language": "ja",
  "translationKey": "2026-12-24-codegraph-java-same-name-callers",
  "routeSlug": "2026-12-24-codegraph-java-same-name-callers",
  "title": "呼び出し元なしのはずが、実はあった：CodeGraph の Java 呼び出し関係を確かめる",
  "description": "CodeGraph 1.6.7 では、同名の Java クラスがあると、継承したメソッドの呼び出しが別パッケージのクラスに結び付くことがあります。4 つのファイルと Commons CLI で再現し、コンパイル結果と突き合わせるスクリプトを紹介します。",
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
  "reviewScope": "macOS 27.2.1（Apple Silicon）、Java 21.0.1、Node.js 22.17.0、Maven 3.10.0 で CodeGraph 1.6.7 を実行しました。スクリプトは JDK 17 と 19 でも確認しました。修正 PR のビルド、Windows と Linux、Lombok、Kotlin、Gradle のマルチモジュールは試しておらず、AI エージェントも実行していません。",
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

CodeGraph 1.6.7 で Java メソッドの呼び出し元を調べたところ、「呼び出し元なし」と返ってきました。実際には呼び出しているコードがあり、その呼び出しは**別パッケージにある同名のクラス**に結び付けられていました。この結果だけを信じてメソッドを削除したり名前を変えたりすると、直すべき箇所を見落とすおそれがあります。

次の 2 つの条件が重なると再現しました。

- 呼び出したメソッドを、変数のクラス自身は宣言しておらず、親クラスから継承している。
- 単純名が同じ別のクラスが、同じ名前のメソッドを自身で宣言している。

たとえば、新しい `help.HelpFormatter` と古い `HelpFormatter` が同居している [Apache Commons CLI](https://github.com/apache/commons-cli/tree/ef1162e8ff788607cb23cb907824f9ec6f45c98c) が当てはまります。ここでは 28 件の呼び出しが古いクラスに結び付いていました。この記事では 4 つのファイルで問題を再現し、コンパイル結果と突き合わせるスクリプトで確認します。

実行結果はすべて、2026 年 12 月 24 日に macOS 27.2.1（Apple Silicon）、Java 21.0.1、Node.js 22.17.0 で得たものです。

## どこで結び付けを誤るのか

[CodeGraph](https://github.com/colbymchenry/codegraph) は、コードをインデックス化して「何が何を呼び出しているか」をグラフとして保存し、AI コーディングツールから検索できるようにするツールです。コマンドラインでも使えます。`callers` はあるメソッドの呼び出し元を、`impact` はそのメソッドを変えたときに影響を受けるコードを表示します。

![CodeGraph 1.6.7 が f.printHelp の呼び出しを結び付ける流れ。f の型は a.help.HelpFormatter。まず、このクラス自身が printHelp を宣言しているかを調べる。はいなら a.help.HelpFormatter に正しく結び付ける。いいえなら、名前が HelpFormatter.printHelp で終わるメソッドを探す。なければ親クラスへさかのぼり、a.help.AbstractHelpFormatter に正しく結び付ける。あれば、別パッケージの a.HelpFormatter に誤って結び付ける。](/assets/img/architecture/2026-12-24-codegraph-java-same-name-callers-ja.svg)

問題は右側の経路です。親クラスを調べる前に単純名でメソッドを探し、別パッケージのものでも見つかればそこに結び付けます。[Issue #3730](https://github.com/colbymchenry/codegraph/issues/3730) の作成者は、候補が 1 つの場合の原因をこのように推定しており、インストールした 1.6.7 の `name-matcher.js` を読むと、同じ構造になっていました。同名クラスをもう 1 つ追加して候補を 2 つに増やしても、結び付けは誤ったままでした。図には、この例に必要な分岐だけを載せています。

## 検証の準備

Node.js、JDK 17 以降、Git、Maven が必要です。Maven は最後に実際のプロジェクトを確認するときだけ使います。パッケージはインストール後に約 300 MB になります。

```sh
mkdir codegraph-lab && cd codegraph-lab
npm init -y >/dev/null
npm install --save-exact @colbymchenry/codegraph@1.6.7
mkdir -p demo/src/a/help
```

`env.sh` は `HOME` を検証用フォルダーに向け、利用統計の送信を止めます。

```sh
# Load this in a terminal you use only for this lab: . ./env.sh
export HOME="$PWD/home" CODEGRAPH_TELEMETRY=0 PATH="$PWD/node_modules/.bin:$PATH"
mkdir -p "$HOME"
```

```sh
. ./env.sh
codegraph --version # 1.6.7
```

`codegraph install` は実行しません。Claude Code や Cursor などの設定を書き換えるコマンドで、この検証には不要です。

例に使うのは Issue #3730 の 4 つのファイルです。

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

`Use` は `a.help` パッケージにあり、`a.HelpFormatter` を import していません。したがって 4 行目が呼び出すのは、`AbstractHelpFormatter` から継承した `printHelp` です。

## 呼び出し元を調べる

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

`Use.java:4` は `a.HelpFormatter` の呼び出し元として表示され、実際に呼び出される `AbstractHelpFormatter.printHelp` には呼び出し元がありません。変更の影響を調べても、メソッド自身しか出てきません。

```sh
codegraph impact a.help.AbstractHelpFormatter.printHelp --path demo
```

```text
Impact of changing "a.help.AbstractHelpFormatter.printHelp" — 1 affected symbols:

method a.help::AbstractHelpFormatter::printHelp (java) — src/a/help/AbstractHelpFormatter.java:4
src/a/help/AbstractHelpFormatter.java
  method      printHelp:4
```

`codegraph explore` も、このメソッドを `nothing in the index refers to it` と説明しました。ヘルプによると、AI ツールが使う MCP ツール `codegraph_explore` と同じ出力です。エージェントを実際に動かしてはいませんが、このような誤った入力を受け取る可能性があります。

条件を変えると、結び付く先も変わりました。

| 条件 | 結び付いたメソッド | 結果 |
| --- | --- | --- |
| 元の 4 ファイル | `a.HelpFormatter.printHelp` | 誤り |
| `a.HelpFormatter` を削除 | `AbstractHelpFormatter.printHelp` | 正しい |
| `a.help.HelpFormatter` 自身が `printHelp` を宣言 | `a.help.HelpFormatter.printHelp` | 正しい |
| クラス自身が宣言した `render` の呼び出し | `a.help.HelpFormatter.render` | 正しい |

## 正解はコンパイラーに聞く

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

バイトコードには `a/help/HelpFormatter.printHelp` と書かれています。これは変数の型であり、メソッドを宣言したクラスとは限りません。このクラスに `printHelp` はなく、親の `AbstractHelpFormatter` にあるので、実際の宣言場所は親クラスです。`a.HelpFormatter` は継承関係のどこにも出てきません。

## 変更する前に突き合わせる

まずテキスト検索で、同じ名前のクラスとメソッドを探します。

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

クラスが 2 つ出てきたら、`callers` の結果をうのみにせず確認します。その際は、`printHelp` のようにメソッド名だけを渡してみてください。同名のメソッドがすべて表示されるので、誤って結び付いた呼び出しも見えます。

呼び出しが多いと、目で突き合わせるのは大変です。`check-callers.mjs` は、上で手作業で行った判定をすべてのクラスファイルに対して繰り返し、CodeGraph の答えと `ファイル:行` の単位で比較します。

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

問題のある `demo` と、同名クラスを除いた `control` で実行します。最後に、コンパイル後にソースだけが変わった状態を再現します。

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

- **0:** 両者の呼び出し箇所がすべて一致しています。
- **1:** 違いがあります。`graph missed` は CodeGraph が見落とした箇所、`graph only` は CodeGraph にだけある箇所です。
- **2:** 判定できません。インデックスがない、または古い、クラスファイルがソースより古い、コンパイルされていないソースがある、`codegraph` を実行できない、という状態をそれぞれ作って確かめました。両者とも呼び出しが 0 件の場合も 2 です。

`codegraph callers` の終了コードは、呼び出し元がないときも、メソッド名が見つからないときも 0 でした。終了コードだけで判断しないでください。

## 実際のプロジェクトで確認する

Commons CLI のコミット `ef1162e` で実行しました。テストコードのクラスフォルダーも一緒に渡します。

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

| メソッド | コンパイラー | CodeGraph | 一致 |
| --- | --- | --- | --- |
| `help.AbstractHelpFormatter.printHelp` | 26 | 2 | 2 |
| `help.AbstractHelpFormatter.printOptions` | 5 | 2 | 2 |
| `help.AbstractHelpFormatter.getSyntaxPrefix` | 2 | 0 | 0 |
| `help.AbstractHelpFormatter.setSyntaxPrefix` | 1 | 0 | 0 |
| `CommandLine.hasOption` | 244 | 244 | 244 |

最初の 4 つのメソッドで見落とされた呼び出しは 30 件です。そのうち 28 件（`printHelp` 22、`printOptions` 3、`getSyntaxPrefix` 2、`setSyntaxPrefix` 1）は、古い `HelpFormatter` に結び付いていました。残りの 2 件は `builder().get().printHelp(...)` のように長くつないだ呼び出しで、どこにも結び付いていませんでした。一方、`hasOption` は 244 件すべてが正しく結び付いていました。この不具合だけで CodeGraph 全体の精度を判断することはできません。

コンパイラー側の件数は、javac の構文木 API で別に数えた結果とも一致しました。

### ネストしたクラスでも似た問題

[Issue #3729](https://github.com/colbymchenry/codegraph/issues/3729) も再現しました。`Option.builder("a").get()` が、`Option.Builder.get` ではなく `CommandLine.Builder.get` に結び付きます。どちらもネストしたクラスの名前が `Builder` です。Commons CLI では `CommandLine.Builder.get` に 58 件の呼び出しが結び付いており、そのうち 56 件は別の `Builder` のメソッドを呼び出すコードでした。

## スクリプトが見落とすもの

- **リフレクション：** `getMethod("printHelp", ...)` のような呼び出しは、CodeGraph でもスクリプトでも見つかりませんでした。文字列、設定ファイル、テンプレートに書かれた名前も同様なので、テキスト検索も併用します。
- **オーバーライド：** 親の型の変数を通した呼び出しは、親メソッドの呼び出しとして数えます。オーバーライドしたメソッドを変えるときは、親メソッドも確認します。
- **オーバーロードと同じ行の呼び出し：** 同名のオーバーロードはまとめ、1 行に複数の呼び出しがあっても 1 か所と数えます。その行に誤った結び付けが混じっていても、`SAME` になることがあります。
- **複数行にまたがる呼び出し：** 両者が記録する行番号が異なるため、正しい結び付けでも `DIFFERENT` になることがあります。
- **プロジェクト外の呼び出し元：** このライブラリを使う別リポジトリのコードは分かりません。

`SAME` は 2 つの結果が一致したという意味にすぎず、変更しても安全だという保証ではありません。変更後はテストコードも含めて再コンパイルし、テストを実行します。Lombok、Kotlin、Gradle のマルチモジュールを使うプロジェクトでは、スクリプトを試していません。

## 今できること

12 月 24 日時点の最新安定版は 1.6.7 です。2 つの Issue と修正 PR（[#3763](https://github.com/colbymchenry/codegraph/pull/3763)、[#3746](https://github.com/colbymchenry/codegraph/pull/3746)）は、いずれもオープンのままです。修正版が出たら、`codegraph index` でインデックスを作り直し、同じスクリプトを実行してみてください。

それまでは、メソッドの削除や名前の変更の前に同名クラスを探し、見つかったらコンパイル結果と突き合わせます。AI ツールの結果から漏れた範囲を確かめる別の例は、[AI コードレビューが飛ばしたファイルを見つける](/ja/posts/2026-12-23-ocr-skipped-files/)で扱いました。

検証が終わったら、ターミナルを閉じて `codegraph-lab` フォルダーを削除します。
