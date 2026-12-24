---
{
  "language": "en",
  "translationKey": "2026-12-24-codegraph-java-same-name-callers",
  "routeSlug": "2026-12-24-codegraph-java-same-name-callers",
  "title": "CodeGraph Found No Callers, but There Was One: Checking Java Call Links",
  "description": "When two Java classes share a name, CodeGraph 1.6.7 can link a call to an inherited method to a class in another package. Reproduce it with four files and Commons CLI, then check the graph against compiler output with a script.",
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
  "reviewScope": "I ran CodeGraph 1.6.7 on macOS 27.2.1 (Apple silicon) with Java 21.0.1, Node.js 22.17.0 and Maven 3.10.0. I also checked the script on JDK 17 and 19. I did not test builds of the fix PRs, Windows, Linux, Lombok, Kotlin or multi-module Gradle projects, and I did not run an AI agent.",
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

I asked CodeGraph 1.6.7 for the callers of a Java method and it answered "no callers". There was a caller. CodeGraph had attached that call to **a class with the same name in another package**. If you delete or rename the method based on that answer, you can miss code that needs to change.

It happened when two conditions were met:

- The variable's class doesn't declare the called method itself. It inherits it from a parent.
- Another class with the same simple name does declare a method of that name.

[Apache Commons CLI](https://github.com/apache/commons-cli/tree/ef1162e8ff788607cb23cb907824f9ec6f45c98c) is a real example, because the new `help.HelpFormatter` and the old `HelpFormatter` live side by side. There, 28 calls were linked to the old class. This post reproduces the problem with four files, then checks the graph against compiler output with a script.

I ran everything on December 24, 2026, with macOS 27.2.1 (Apple silicon), Java 21.0.1 and Node.js 22.17.0.

## Where the link goes wrong

[CodeGraph](https://github.com/colbymchenry/codegraph) indexes your code, stores who calls what as a graph, and lets AI coding tools query it. You can also use it from the command line. `callers` shows the code that calls a method, and `impact` shows the code affected if you change it.

![How CodeGraph 1.6.7 links the call f.printHelp. The type of f is a.help.HelpFormatter. CodeGraph first checks whether that class declares printHelp itself. If yes, it correctly links a.help.HelpFormatter. If no, it looks for methods whose name ends in HelpFormatter.printHelp. If there are none, it climbs to the parent class and correctly links a.help.AbstractHelpFormatter. If it finds one, it wrongly links a.HelpFormatter in another package.](/assets/img/architecture/2026-12-24-codegraph-java-same-name-callers-en.svg)

The path on the right is the problem. Before looking at the parent class, CodeGraph searches for the method by simple name and links whatever it finds, even in another package. The author of [issue #3730](https://github.com/colbymchenry/codegraph/issues/3730) inferred this cause for the case with a single candidate, and `name-matcher.js` in the installed 1.6.7 package has the same structure. When I added another same-name class to get two candidates, the link was still wrong. The diagram shows only the branches that matter here.

## Set up the lab

You need Node.js, JDK 17 or later, Git and Maven. Maven is only for the real project at the end. The installed package takes about 300 MB.

```sh
mkdir codegraph-lab && cd codegraph-lab
npm init -y >/dev/null
npm install --save-exact @colbymchenry/codegraph@1.6.7
mkdir -p demo/src/a/help
```

`env.sh` points `HOME` at the lab folder and turns off usage telemetry.

```sh
# Load this in a terminal you use only for this lab: . ./env.sh
export HOME="$PWD/home" CODEGRAPH_TELEMETRY=0 PATH="$PWD/node_modules/.bin:$PATH"
mkdir -p "$HOME"
```

```sh
. ./env.sh
codegraph --version # 1.6.7
```

Don't run `codegraph install`. It changes the settings of tools such as Claude Code and Cursor, and this lab doesn't need it.

The example is the four files from issue #3730.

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

`Use` is in package `a.help` and doesn't import `a.HelpFormatter`. So line 4 calls the `printHelp` inherited from `AbstractHelpFormatter`.

## Ask for the callers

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

`Use.java:4` is listed as a caller of `a.HelpFormatter`, while `AbstractHelpFormatter.printHelp`, the method it really calls, has none. Asking for the impact of a change returns only the method itself.

```sh
codegraph impact a.help.AbstractHelpFormatter.printHelp --path demo
```

```text
Impact of changing "a.help.AbstractHelpFormatter.printHelp" — 1 affected symbols:

method a.help::AbstractHelpFormatter::printHelp (java) — src/a/help/AbstractHelpFormatter.java:4
src/a/help/AbstractHelpFormatter.java
  method      printHelp:4
```

`codegraph explore` also said of this method: `nothing in the index refers to it`. According to its help text, that command prints the same output as `codegraph_explore`, the MCP tool that AI tools call. I didn't run an agent, but this is the kind of wrong input one could receive.

Changing the conditions changed the link:

| Condition | Linked method | Result |
| --- | --- | --- |
| The original four files | `a.HelpFormatter.printHelp` | Wrong |
| `a.HelpFormatter` removed | `AbstractHelpFormatter.printHelp` | Correct |
| `a.help.HelpFormatter` declares `printHelp` itself | `a.help.HelpFormatter.printHelp` | Correct |
| Call to `render`, which the class declares itself | `a.help.HelpFormatter.render` | Correct |

## Let the compiler decide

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

The bytecode says `a/help/HelpFormatter.printHelp`. That is the type of the variable, which isn't necessarily the class that declares the method. That class has no `printHelp`, but its parent `AbstractHelpFormatter` does, so the parent is the real declaration. `a.HelpFormatter` appears nowhere in the hierarchy.

## Compare before you change anything

Start with a text search for classes and methods that share the name.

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

If two classes come up, check the `callers` result before you trust it. Try passing only the method name, such as `printHelp`. CodeGraph then lists every method with that name, so calls attached to the wrong one show up too.

With many calls, comparing by eye gets hard. `check-callers.mjs` repeats the manual check above for every class file, then compares the result with CodeGraph's answer by `file:line`.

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

Run it on `demo`, which has the problem, and on `control`, without the same-name class. The last run simulates a source file that changed after compilation.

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

- **0:** Both sides have exactly the same call sites.
- **1:** They differ. `graph missed` lists sites CodeGraph missed, and `graph only` lists sites that only CodeGraph has.
- **2:** The script can't tell. I triggered this with a missing index, a stale index, class files older than the source, uncompiled source, and a `codegraph` command that failed to run. It also returns 2 when neither side has any calls.

`codegraph callers` exited with 0 both when a method had no callers and when it couldn't find the method name at all. Don't rely on its exit code alone.

## Check a real project

I ran the script on Commons CLI at commit `ef1162e`. Pass the test class folder too.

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

| Method | Compiler | CodeGraph | In both |
| --- | --- | --- | --- |
| `help.AbstractHelpFormatter.printHelp` | 26 | 2 | 2 |
| `help.AbstractHelpFormatter.printOptions` | 5 | 2 | 2 |
| `help.AbstractHelpFormatter.getSyntaxPrefix` | 2 | 0 | 0 |
| `help.AbstractHelpFormatter.setSyntaxPrefix` | 1 | 0 | 0 |
| `CommandLine.hasOption` | 244 | 244 | 244 |

CodeGraph missed 30 calls to the first four methods. Of those, 28 were linked to the old `HelpFormatter`: 22 for `printHelp`, 3 for `printOptions`, 2 for `getSyntaxPrefix` and 1 for `setSyntaxPrefix`. The other 2 are long chains like `builder().get().printHelp(...)`, which weren't linked to anything. All 244 `hasOption` calls were correct, though. This one defect doesn't tell you how accurate CodeGraph is overall.

The compiler counts matched a separate count I made with javac's syntax tree API.

### A similar problem with nested classes

I also reproduced [issue #3729](https://github.com/colbymchenry/codegraph/issues/3729). `Option.builder("a").get()` is linked to `CommandLine.Builder.get` instead of `Option.Builder.get`. Both nested classes are named `Builder`. In Commons CLI, 58 calls were linked to `CommandLine.Builder.get`, and 56 of them actually call a method on a different `Builder`.

## What the script misses

- **Reflection:** Neither CodeGraph nor the script found a call like `getMethod("printHelp", ...)`. The same goes for names in strings, config files and templates, so run a text search as well.
- **Overrides:** A call through a variable of the parent type counts as a call to the parent's method. If you change an override, check the parent method too.
- **Overloads and calls on one line:** Overloads with the same name are merged, and several calls on one line count as one site. The script can print `SAME` even if one of the calls on that line is linked wrongly.
- **Calls that span lines:** The two tools record different line numbers, so a correct link can still come out as `DIFFERENT`.
- **Callers outside the project:** The script can't see code in other repositories that uses your library.

`SAME` only means the two results agree. It doesn't guarantee that the change is safe. After the change, recompile everything including the tests, and run them. I didn't try the script on projects that use Lombok, Kotlin or multiple Gradle modules.

## What to do now

As of December 24, the latest stable release is 1.6.7. Both issues are open, and so are the pull requests that fix them ([#3763](https://github.com/colbymchenry/codegraph/pull/3763) and [#3746](https://github.com/colbymchenry/codegraph/pull/3746)). When a fixed version ships, rebuild the index with `codegraph index` and run the same script again.

Until then, look for same-name classes before you delete or rename a method, and compare with the compiler output if you find any. For another example of checking what an AI tool left out, see [Find the Files Your AI Code Review Skipped](/en/posts/2026-12-23-ocr-skipped-files/).

When you're done, close the terminal and delete the `codegraph-lab` folder.
