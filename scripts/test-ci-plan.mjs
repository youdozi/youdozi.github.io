import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {changesSince, inventory, plan as planChanges} from './ci-plan.mjs';

const checks = inventory();
const plan = files => planChanges(files?.map(file => ({file, status: 'M', mode: '100644'})), checks);
const mvc = checks.find(check => check.keys.has('2026-11-09-spring-mvc-webclient-execution'));
test('MVC publication selects its actual 16-case runner, JDK 21 and Gradle only', () => {
  const result = plan(['src/content/posts/ko/2026-11-09-spring-mvc-webclient-execution.md',
    'assets/img/architecture/mvc-webclient-flow-ko.svg']);
  assert.equal(result.full, false);
  assert.equal(result.previews, false);
  assert.deepEqual(result.steps.filter(id => id.startsWith('example_')), [mvc.id]);
  assert.equal(mvc.dependencies.length, 3);
  assert.ok(mvc.dependencies.every(id => result.steps.includes(id)));
});
test('shared harness, workflow, unknown article or missing diff runs every example', () => {
  for (const files of [undefined, [], ['scripts/check_cache_example.py'], ['.github/workflows/site-checks.yml'],
    ['src/content.config.ts'], ['src/content/posts/ko/2026-11-09-unregistered.md'], ['unknown.file']]) {
    const result = plan(files);
    assert.equal(result.full, true, JSON.stringify(files));
    assert.equal(result.previews, true);
    assert.equal(result.steps.filter(id => id.startsWith('example_')).length, checks.length);
  }
});
test('preview selection follows staging and rendering inputs', () => {
  const technical = '.pipeline/technical-translations/batch/manifest.json';
  const technicalOnly = plan([technical]);
  assert.deepEqual(technicalOnly.steps, []);
  assert.equal(technicalOnly.previews, true);
  assert.equal(technicalOnly.newsPreview, false);
  for (const path of ['.pipeline/translations/releases/manifest.json', 'src/content/technical-translations/ja/a.md',
    'src/content/translations/ja-a.json', 'src/content/renewals/a.json', 'src/layouts/Base.astro']) {
    const result = plan([path]);
    assert.deepEqual(result.steps, []);
    assert.equal(result.previews, true);
    assert.equal(result.newsPreview, true);
    assert.equal(plan([technical, path]).newsPreview, true);
  }
  const registered = plan(['src/content/posts/ja/2026-11-09-spring-mvc-webclient-execution.md']);
  assert.deepEqual(registered.steps, [mvc.id, ...mvc.dependencies]);
  assert.equal(registered.previews, true);
  assert.equal(registered.newsPreview, true);
});
test('virtual thread article executes both JDK 21 and 25 probes', () => {
  const matches = checks.filter(check => check.keys.has('2026-10-31-virtual-threads-jdk21-jdk25'));
  const result = plan(['src/content/posts/en/2026-10-31-virtual-threads-jdk21-jdk25.md']);
  assert.equal(matches.length, 2);
  for (const check of matches) for (const id of [check.id, ...check.dependencies]) assert.ok(result.steps.includes(id));
});

test('Redis publication uses its runner and saved JDK 21 without JDK 27', () => {
  const redis = checks.find(check => check.keys.has('2026-11-10-redis-lua-rate-limit'));
  const result = plan(['src/content/posts/ko/2026-11-10-redis-lua-rate-limit.md',
    'assets/img/architecture/redis-rate-limit-ko.svg']);
  assert.equal(result.full, false);
  assert.deepEqual(result.steps.filter(id => id.startsWith('example_')), [redis.id]);
  assert.deepEqual(redis.dependencies, mvc.dependencies);
  assert.ok(!result.steps.includes('runtime_9'));
});

test('Bucket4j publication selects only its example and JDK 21 toolchain', () => {
  const bucket4j = checks.find(check => check.keys.has('2026-11-11-bucket4j-token-bucket'));
  const result = plan(['src/content/posts/ko/2026-11-11-bucket4j-token-bucket.md',
    'assets/img/architecture/bucket4j-flow-ko.svg']);
  assert.equal(result.full, false);
  assert.deepEqual(result.steps.filter(id => id.startsWith('example_')), [bucket4j.id]);
  assert.deepEqual(bucket4j.dependencies, mvc.dependencies);
});

test('T3 Code guide selects only its dependency-free Node exercise', () => {
  const exercise = checks.find(check => check.keys.has('2026-11-12-t3-code-workflow'));
  const result = plan(['src/content/posts/ko/2026-11-12-t3-code-workflow.md',
    'assets/img/architecture/t3-code-flow-ko.svg']);
  assert.equal(result.full, false);
  assert.deepEqual(result.steps, [exercise.id]);
  assert.deepEqual(exercise.dependencies, []);
});

test('Orca guide selects its Node exercise without launching the app or an agent', () => {
  const exercise = checks.find(check => check.keys.has('2026-11-12-orca-worktree-guide'));
  const result = plan(['src/content/posts/ko/2026-11-12-orca-worktree-guide.md',
    'assets/img/architecture/orca-flow-ko.svg']);
  assert.equal(result.full, false);
  assert.deepEqual(result.steps, [exercise.id]);
  assert.deepEqual(exercise.dependencies, []);
});

test('Rust guide selects its pinned compiler exercise without unrelated runtimes', () => {
  const exercise = checks.find(check => check.keys.has('2026-11-13-rust-ownership-guide'));
  const result = plan(['src/content/posts/ko/2026-11-13-rust-ownership-guide.md',
    'assets/img/architecture/rust-flow-ko.svg']);
  assert.equal(result.full, false);
  assert.deepEqual(result.steps, [exercise.id]);
  assert.deepEqual(exercise.dependencies, []);
});

test('Rust log CLI selects its stream and failure contracts without unrelated runtimes', () => {
  const exercise = checks.find(check => check.keys.has('2026-11-13-rust-log-cli'));
  const result = plan(['src/content/posts/ko/2026-11-13-rust-log-cli.md',
    'assets/img/architecture/log-cli-flow-ko.svg']);
  assert.equal(result.full, false);
  assert.deepEqual(result.steps, [exercise.id]);
  assert.deepEqual(exercise.dependencies, []);
});

test('Pickle article selects only its public artifact verification', () => {
  const exercise = checks.find(check => check.keys.has('2026-11-13-pickle-ai-security'));
  const result = plan(['src/content/posts/ko/2026-11-13-pickle-ai-security.md',
    'assets/img/architecture/pickle-credentials-ko.svg',
    'assets/img/architecture/pickle-verification-ko.svg']);
  assert.equal(result.full, false);
  assert.deepEqual(result.steps, [exercise.id]);
  assert.deepEqual(exercise.dependencies, []);
});

test('registered introductions and their diagrams keep site gates without unrelated runtimes', () => {
  const pairs = [
    ['2026-11-15-pickle-ai-guide', 'pickle-ai-guide-ko.svg'],
    ['2026-11-15-orca-herdr-comparison', 'orca-herdr-workflow-ko.svg'],
    ['2026-11-16-t3code-orca-herdr', 't3code-orca-herdr-ko.svg'],
    ['2026-11-17-aside-browser-guide', 'aside-browser-guide-ko.svg'],
    ['2026-11-16-aside-browser-introduction', 'aside-browser-introduction-ko.svg'],
  ];
  for (const [key, asset] of pairs) {
    const result = plan([`src/content/posts/ko/${key}.md`, `assets/img/architecture/${asset}`]);
    assert.equal(result.full, false);
    assert.equal(result.previews, false);
    assert.deepEqual(result.steps, []);
    assert.deepEqual(plan([`src/content/posts/ko/${key}.md`, `assets/img/architecture/${asset}`,
      'content/ci/site-only-files.json']).steps, []);
  }
});

test('a bilingual Spring Boot post stays on the site path unless validation also changes', () => {
  const key = '2026-12-14-spring-boot-graceful-shutdown';
  const files = ['content/ci/site-only-files.json', ...['ko', 'en'].flatMap(lang => [
    `src/content/posts/${lang}/${key}.md`, `assets/img/architecture/${key}-${lang}.svg`,
  ])];
  const result = plan(files);
  assert.equal(result.full, false);
  assert.equal(result.previews, false);
  assert.deepEqual(result.steps, []);
  assert.equal(plan([...files, 'scripts/test-site.mjs']).full, true);
});

test('site-only content cannot suppress unknown assets, validation changes or affected examples', () => {
  const guide = 'src/content/posts/ko/2026-11-16-aside-browser-introduction.md';
  for (const path of ['assets/img/architecture/unknown.svg', 'scripts/ci-plan.mjs',
    'src/content/posts/ko/2026-11-17-new-guide.md']) {
    assert.equal(plan([guide, path]).full, true, path);
  }
  const result = plan([guide, 'src/content/posts/ko/2026-11-10-redis-lua-rate-limit.md']);
  assert.equal(result.full, false);
  assert.ok(result.steps.includes('example_redis_lua_rate_limit'));
  assert.equal(plan([guide, 'src/layouts/Base.astro']).previews, true);
});

test('site-only registry contains existing articles and their referenced local diagrams', () => {
  const files = JSON.parse(readFileSync('content/ci/site-only-files.json', 'utf8'));
  assert.equal(files.length, new Set(files).size);
  const articles = files.filter(path => /^src\/content\/posts\/(?:en|ko)\/\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/.test(path));
  const assets = files.filter(path => /^assets\/img\/architecture\/[a-z0-9-]+\.svg$/.test(path));
  assert.equal(files.length, articles.length + assets.length);
  const bodies = articles.map(path => readFileSync(path, 'utf8'));
  for (const path of assets) {
    assert.ok(readFileSync(path).length > 0);
    assert.ok(bodies.some(body => body.includes(`](/${path})`)), path);
  }
});

test('daily editions skip unrelated runtimes without hiding mixed changes', () => {
  const dates = ['05-27','05-28','05-30','06-01','06-14','06-15','06-17']
    .map(date => `src/content/posts/ko/digest-2026-${date}.md`);
  const result = plan(dates);
  assert.equal(result.full, false);
  assert.equal(result.previews, false);
  assert.deepEqual(result.steps, []);
  assert.equal(plan([...dates, 'scripts/check_site.py']).full, true);
  assert.equal(plan([...dates, 'src/layouts/Base.astro']).previews, true);
  assert.equal(plan(['src/content/posts/ko/digest-2026-05-27-unknown.md']).full, true);
  assert.ok(plan([...dates, 'src/content/posts/ko/2026-11-09-spring-mvc-webclient-execution.md']).steps.includes(mvc.id));
});

test('existing unregistered code edits stay on the full path', () => {
  const prose = 'src/content/posts/ko/2026-12-12-meta-muse-korea-launch.md';
  const example = 'src/content/posts/ko/2026-12-12-atlas-code-visualization.md';
  assert.equal(plan([prose]).full, false);
  assert.deepEqual(plan([prose]).steps, []);
  assert.equal(plan([prose, example]).full, true);
  assert.equal(plan([prose, 'src/content/posts/ko/2026-12-12-deleted.md']).full, true);
});

test('new ordinary posts and static diagrams use Git additions and preserve other checks', () => {
  const original = process.cwd();
  const fixture = mkdtempSync(join(tmpdir(), 'ci-post-diagrams-'));
  const git = (...args) => execFileSync('git', args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  const write = (path, content) => {
    mkdirSync(dirname(path), {recursive: true});
    writeFileSync(path, content);
  };
  const commit = () => {
    git('add', '-A');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false',
      '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'Test fixture');
    return git('rev-parse', 'HEAD');
  };
  const key = '2026-12-15-ordinary-guide';
  const post = lang => `src/content/posts/${lang}/${key}.md`;
  const diagram = lang => `assets/img/architecture/ordinary-flow-${lang}.svg`;
  const svg = lang => `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="${lang}" viewBox="0 0 32 24"><title>Flow</title><rect width="12" height="8"/></svg>`;
  const prose = (lang, image = diagram(lang)) => `---\nkind: post\nlanguage: ${lang}\ntranslationKey: ${key}\nreviewStatus: source-audited\n---\n\n![Local flow](/${image})\n`;
  try {
    process.chdir(fixture);
    git('init', '-q');
    write('content/ci/site-only-files.json', '[]');
    write('src/layouts/Base.astro', '<main/>');
    write('assets/img/shared.svg', svg('ko'));
    const base = commit();
    for (const lang of ['en', 'ko']) {
      write(post(lang), prose(lang));
      write(diagram(lang), svg(lang));
    }
    const ordinary = commit();
    const changes = changesSince(base);
    assert.equal(changes.length, 4);
    assert.ok(changes.every(change => change.status === 'A' && change.mode === '100644'));
    const result = planChanges(changes, checks);
    assert.equal(result.full, false);
    assert.equal(result.previews, false);
    assert.deepEqual(result.steps, []);

    const mixed = (file, contents, baseline = base) => {
      write(file, contents);
      commit();
      const plan = planChanges(changesSince(baseline), checks);
      git('reset', '--hard', ordinary);
      return plan;
    };
    assert.ok(mixed('src/layouts/Base.astro', '<main>changed</main>').previews);
    assert.ok(mixed('scripts/check_example.py', 'pass').full);
    assert.ok(mixed('assets/img/shared.svg', svg('en')).full);
    assert.ok(mixed('assets/img/architecture/orphan-ko.svg', svg('ko')).full);
    assert.ok(mixed('public/img/outside-ko.svg', svg('ko')).full);
    assert.ok(mixed('src/content/posts/ko/2026-12-15-unknown.md', '# Unknown').full);
    assert.ok(mixed('src/content/posts/ko/2026-11-09-spring-mvc-webclient-execution.md', '# Registered').steps.includes(mvc.id));
    assert.ok(mixed(post('ko'), prose('ko').replace('reviewStatus: source-audited\n', '')).full);
    const audited = prose('ko').replace('reviewStatus: source-audited\n',
      'reviewStatus: source-audited\nreviewedAt: "2026-12-15"\nreviewScope: Local references\nreviewSources: [https://example.invalid]\n');
    const sample = lang => audited.replace('language: ko', `language: ${lang}\nrouteSlug: ${key}`)
      .replace(diagram('ko'), diagram(lang)) + '\n```xml\n<project/>\n```\n```java\nint qty = 100;\n```\n';
    for (const lang of ['ko', 'en']) {
      write(post(lang), sample(lang));
      write(diagram(lang), svg(lang).replace(` xml:lang="${lang}"`, ''));
    }
    const examples = commit();
    const additions = changesSince(base);
    const selected = planChanges(additions, checks);
    assert.deepEqual(selected.staticExamples, [key]);
    assert.deepEqual(selected.steps, []);
    assert.equal(selected.previews, false);
    assert.equal(selected.newsPreview, false);
    const withFile = file => planChanges([...additions, {file, status:'M', mode:'100644'}], checks);
    assert.ok(withFile('scripts/ci-plan.mjs').full);
    assert.ok(withFile('src/layouts/Base.astro').previews);
    assert.ok(withFile('.pipeline/technical-translations/batch-1/manifest.json').previews);
    const registered = withFile('src/content/posts/ko/2026-11-09-spring-mvc-webclient-execution.md');
    assert.deepEqual(new Set(registered.steps), new Set([mvc.id, ...mvc.dependencies]));
    const localized = JSON.parse(readFileSync(join(original, 'src/lib/locales.json'), 'utf8')).translationLanguages;
    for (const lang of localized) {
      write(post(lang), sample(lang));
      write(diagram(lang), svg(lang).replace(` xml:lang="${lang}"`, ''));
    }
    const multilingual = commit();
    const multilingualChanges = changesSince(base);
    assert.equal(multilingualChanges.length, (localized.length + 2) * 2);
    assert.deepEqual(planChanges(multilingualChanges, checks), selected);
    assert.ok(planChanges(changesSince(examples), checks).full, 'localized editions added without both source additions');
    const mixedWith = (file, status = 'M') =>
      planChanges([...multilingualChanges, {file, status, mode: '100644'}], checks);
    assert.ok(mixedWith('.github/workflows/site-checks.yml').full);
    assert.deepEqual(mixedWith('src/content/posts/ja/2026-11-09-spring-mvc-webclient-execution.md').steps,
      [mvc.id, ...mvc.dependencies]);
    assert.equal(mixedWith('.pipeline/technical-translations/batch/manifest.json').newsPreview, false);
    assert.equal(mixedWith('src/content/translations/ja-a.json').newsPreview, true);
    assert.equal(mixedWith('src/layouts/Base.astro').newsPreview, true);
    assert.ok(mixedWith('src/content/posts/unknown/2026-12-15-ordinary-guide.md', 'A').full);
    const review = `.pipeline/content-reviews/${key}.json`;
    write(review, JSON.stringify({article: key}));
    commit();
    assert.deepEqual(planChanges(changesSince(base), checks), selected);
    assert.ok(planChanges(changesSince(multilingual), checks).full);
    write(review, JSON.stringify({article: 'another-topic'}));
    commit();
    assert.ok(planChanges(changesSince(base), checks).full);
    git('reset', '--hard', multilingual);
    for (const [file, contents] of [
      [post('ja'), sample('ja').replace('100;', '101;')],
      [post('ja'), sample('ja') + '\n> ```sh\n> unexpected\n> ```\n'],
      [post('ja'), sample('ja').replace('language: ja', 'language: ko')],
      [post('ja'), sample('ja').replace('source-audited', 'example')],
      [post('fr'), sample('fr').replace('reviewScope:', 'missing:')],
      [post('zh-CN'), sample('zh-CN').replace('routeSlug:', 'other:')],
      [post('es'), sample('es').replace('Local flow', ' ')],
      [post('de'), sample('de').replace(diagram('de'), diagram('en'))],
      [post('hi'), sample('hi').replace(/^!.*$/m, 'No diagram')],
      [diagram('ru'), svg('ko')],
      [diagram('zh-CN'), svg('zh-CN').replace('<rect', '<rect onload="active"')],
    ]) {
      write(file, contents);
      commit();
      const result = planChanges(changesSince(base), checks);
      assert.ok(result.full && result.previews && result.newsPreview, file);
      git('reset', '--hard', multilingual);
    }
    rmSync(diagram('ja'));
    commit();
    assert.ok(planChanges(changesSince(base), checks).full, 'referenced diagram is missing');
    git('reset', '--hard', examples);
    for (const invalid of [
      sample('ko').replace('100;', '101;'),
      sample('ko').replace('reviewScope:', 'missing:'),
      sample('ko').replace('https://example.invalid', ''),
      sample('ko').replace('routeSlug:', 'other:'),
      sample('ko').replace('```java', '```'),
      sample('ko') + '\n~~~js\nunclosed',
    ]) {
      write(post('ko'), invalid);
      commit();
      assert.ok(planChanges(changesSince(base), checks).full);
      git('reset', '--hard', examples);
    }
    write(diagram('ko'), svg('en'));
    commit();
    assert.ok(planChanges(changesSince(base), checks).full);
    git('reset', '--hard', ordinary);
    const plain = sample('ko').replace(/^!.*$/m, 'Order quantity');
    write(post('ko'), plain);
    commit();
    assert.deepEqual(planChanges([{file:post('ko'), status:'A', mode:'100644'}], checks).staticExamples, [key]);
    git('reset', '--hard', ordinary);
    const lookup = '\n```powershell\n$listeners = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue\n$listeners | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {\n    Get-Process -Id $_\n}\n```\n';
    const pseudocode = '\n```text\nstore_sample()\n```\n';
    assert.equal(mixed(post('ko'), audited + lookup + pseudocode).full, false);
    assert.ok(mixed(post('ko'), prose('ko') + lookup).full);
    assert.ok(mixed(post('ko'), audited + lookup.replace('Get-Process', 'Stop-Process')).full);
    assert.ok(mixed(post('ko'), audited + '\n```sh\ntrue\n```\n').full);
    assert.ok(mixed(post('ko'), audited + pseudocode + '\n~~~text\nunclosed\n').full);
    assert.ok(mixed(post('ko'), audited.replace(/(!\[.*\))/,'```text\n$1\n```')).full);
    assert.ok(mixed(post('ko'), prose('ko').replace('Local flow', ' ')).full);
    assert.ok(mixed(post('ko'), prose('ko', diagram('en'))).full);
    assert.ok(mixed('src/layouts/Base.astro', `<img src="/${diagram('ko')}"/>`).full);
    assert.ok(mixed(diagram('ko'), svg('ko').replace('Flow', 'Updated'), ordinary).full);
    for (const invalid of [
      svg('en'), '<svg>', svg('ko').replace('0 0 32 24', '0 0 0 24'), svg('ko').replace('</svg>', ''),
      '<?xml-stylesheet href="remote.css"?>' + svg('ko'), '<!DOCTYPE svg>' + svg('ko'),
      svg('ko').replace('<rect', '<rect onload="active"'),
      svg('ko').replace('<rect', '<rect style="fill: red"'),
      svg('ko').replace('<rect', '<rect fill="url(https://example.invalid/paint)"'),
      svg('ko').replace('<rect', '<rect fill="&#117;rl(https://example.invalid/paint)"'),
      svg('ko').replace('<rect', '<rect marker-end="url(https://example.invalid/marker)"'),
      svg('ko').replace('<rect', '<rect href="/shared.svg"'),
      svg('ko').replace('<rect', '<image href="/shared.svg"'),
      svg('ko').replace('<rect', '<script'),
      svg('ko').replace('<rect', '<foreignObject'),
    ]) assert.ok(mixed(diagram('ko'), invalid).full, invalid);

    rmSync(diagram('ko'));
    symlinkSync('ordinary-flow-en.svg', diagram('ko'));
    commit();
    assert.ok(planChanges(changesSince(base), checks).full);
    assert.ok(planChanges(changesSince(ordinary), checks).full);
    git('reset', '--hard', ordinary);
    rmSync(diagram('ko'));
    commit();
    assert.ok(planChanges(changesSince(ordinary), checks).full);
    git('reset', '--hard', ordinary);
    renameSync(diagram('ko'), 'assets/img/architecture/renamed-flow-ko.svg');
    commit();
    assert.deepEqual(changesSince(ordinary).map(change => change.status), ['D', 'A']);
    assert.ok(planChanges(changesSince(ordinary), checks).full);
  } finally {
    process.chdir(original);
    rmSync(fixture, {recursive: true, force: true});
  }
});
