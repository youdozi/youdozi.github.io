import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import YAML from 'yaml';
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
test('only selected Gradle steps load the remote action after restoring the checkout', () => {
  const {steps} = YAML.parse(readFileSync('.github/workflows/site-checks.yml', 'utf8')).jobs.build;
  const local = './.github/actions/setup-gradle';
  const action = YAML.parse(readFileSync(`${local}/action.yml`, 'utf8'));
  assert.equal(action.runs.using, 'composite');
  assert.deepEqual(action.runs.steps, [{uses: 'gradle/actions/setup-gradle@v4',
    with: {'gradle-version': '${{ inputs.gradle-version }}'}}]);
  assert.ok(!steps.some(step => step.uses?.startsWith('gradle/actions')));
  const restore = steps.findIndex(step => step.run === 'git sparse-checkout disable');
  const setups = steps.filter(step => step.uses === local);
  assert.deepEqual(setups.map(step => [step.id, step.with['gradle-version']]),
    [['runtime_3', '8.4'], ['boot_gradle', '9.8.2'], [undefined, '8.4'], ['runtime_8', '8.14.3']]);
  for (const step of setups) {
    assert.ok(restore >= 0 && steps.indexOf(step) > restore);
    assert.equal(step.if, `steps.find.outputs.reuse != 'true' && (contains(fromJSON(steps.plan.outputs.steps), '${step.id ?? 'boot_gradle'}'))`);
  }
  for (const [id, runtime] of [['example_webclient_example', 'runtime_3'],
    ['example_boot_workflow_examples', 'boot_gradle'], [mvc.id, 'runtime_8']]) {
    assert.ok(checks.find(check => check.id === id).dependencies.includes(runtime), id);
  }
  assert.ok(plan([`${local.slice(2)}/action.yml`]).full);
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
  const unchanged = planChanges([{file: prose, status: 'M', mode: '100644'}], checks, 'HEAD');
  assert.equal(unchanged.full, false, unchanged.reason);
  assert.deepEqual(unchanged.steps, []);
  assert.equal(plan([prose]).full, true, 'an edit needs its base revision');
  assert.equal(plan([prose, example]).full, true);
  assert.equal(plan([prose, 'src/content/posts/ko/2026-12-12-deleted.md']).full, true);
});

const publications = [
  [392, 'f81c55ba7d2513fe6b2979016dba7084bc078c6d', 'b0ed14c507fe8b94889f573f6419e55b7caa723b', '2026-12-18-orca-herdr-parallel-development', 9],
  [393, '07efbd58257ec9a1aeaed27628224983821b29ba', '6dc349c8acabf9afb3e2dd6cbe092d337cd749b0', '2026-12-19-t3-code-codex-claude-code', 9],
  [394, '805670eff993c7355747fa2422bffeb113facab3', '9129a1487d9d78f50dd2fd9ea776355ac192aa2c', '2026-12-19-godot-love-2d-game', 11],
  [474, '6396667875f9d7fcd58ba9d7ff2ef955934ad176', '2a9dba2677e1b13ceafe98c80fe4a42238480e63', '2026-12-27-pydantic-strict-json', 8],
  [476, 'baf655a30be367b01e4f936bb882e68336029db3', '49aa4e8e033eb9bad2fa21c904f6a165761edab3', '2026-12-27-ortools-cpsat-assumptions', 8],
  [478, 'fda8241502af05b79a5b84dbb292460c933fc022', 'd71d903524494bef70e8cbc2b2351b6feac3a461', '2026-12-28-playwright-click-before-hydration', 8],
  [480, '5b3880e18824aa81b3fbafe7863e57b86e4d7b33', 'a650d7fd46045b44d212ceffcdc05d5581741b25', '2026-12-28-fzf-nul-filenames', 8],
];
test('publication PRs retain their scopes on their exact Git trees',
  {skip: process.env.CI_PLAN_REPLAY === '1' ? false : 'Fetch the historical PR heads and set CI_PLAN_REPLAY=1'}, () => {
    const root = process.cwd();
    const checkout = mkdtempSync(join(tmpdir(), 'ci-plan-publications-'));
    const git = (...args) => execFileSync('git', args, {stdio: ['ignore', 'pipe', 'pipe']});
    let registered = false;
    try {
      git('worktree', 'add', '--detach', '--no-checkout', checkout);
      registered = true;
      process.chdir(checkout);
      for (const [number, base, head, article, count] of publications) {
        git('checkout', '--detach', head);
        const changes = changesSince(base);
        const result = planChanges(changes, checks);
        assert.equal(result.full, false, `#${number}: ${result.reason}`);
        assert.equal(changes.length, count);
        assert.equal(changes.filter(({file}) => file.endsWith('.png')).length, number === 394 ? 2 : 0);
        assert.deepEqual(result.steps, []);
        assert.deepEqual(result.staticExamples, [article]);
        assert.equal(result.previews, false);
        assert.equal(result.newsPreview, false);
      }
    } finally {
      process.chdir(root);
      if (registered) git('worktree', 'remove', checkout);
      rmSync(checkout, {recursive: true, force: true});
    }
  });

test('new ordinary posts, static diagrams and screenshots use Git additions and preserve other checks', () => {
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
    const reviewed = commit();
    assert.deepEqual(planChanges(changesSince(base), checks), selected);
    assert.ok(planChanges(changesSince(multilingual), checks).full);
    const screenshot = slug => `assets/img/architecture/${key}-${slug}.png`;
    const images = [screenshot('godot'), screenshot('love')];
    const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4z8AAAAMBAQCc479ZAAAAAElFTkSuQmCC', 'base64');
    const withScreenshots = lang => sample(lang) + images.map(file => `\n![Capture](/${file})\n`).join('');
    for (const lang of ['en', 'ko', ...localized]) write(post(lang), withScreenshots(lang));
    for (const file of images) write(file, pixel);
    const illustrated = commit();
    assert.deepEqual(planChanges(changesSince(base), checks), selected);
    assert.ok(planChanges(changesSince(reviewed), checks).full, 'post edits cannot claim a screenshot');
    for (const [file, contents] of [
      [screenshot('orphan'), pixel],
      [images[0], pixel.subarray(0, 42)],
      [images[0], svg('ko')],
      ['assets/img/shared.png', pixel],
      ['src/layouts/Base.astro', '<main>changed</main>'],
      ['.pipeline/technical-translations/batch/manifest.json', '{}'],
      [post('ko'), withScreenshots('ko').replace(`![Capture](/${images[0]})`, `\`\`\`text\n![Capture](/${images[0]})\n\`\`\``)],
      [post('ja'), withScreenshots('ja').replace(`/${images[0]}`, `/wrong/${images[0]}`)],
      [post('fr'), withScreenshots('fr').replace(`![Capture](/${images[0]})`, `<img src="/${images[0]}">`)],
      [post('en'), withScreenshots('en') + `\n[File](/${images[0]})\n`],
      ['src/content/posts/en/2026-12-16-second-post.md',
        prose('en').replaceAll(key, '2026-12-16-second-post') + `\n![Shared](/${images[1]})\n`],
    ]) {
      write(file, contents);
      commit();
      assert.ok(planChanges(changesSince(base), checks).full, file);
      git('reset', '--hard', illustrated);
    }
    for (const update of [
      () => rmSync(images[0]),
      () => renameSync(images[0], screenshot('moved')),
      () => { rmSync(images[0]); symlinkSync(images[1].split('/').at(-1), images[0]); },
    ]) {
      update();
      commit();
      assert.ok(planChanges(changesSince(illustrated), checks).full);
      git('reset', '--hard', illustrated);
    }
    // A previously committed URL can begin working when the new file appears.
    git('reset', '--hard', base);
    write('src/layouts/Base.astro', `<img src="/${images[0].replace('/2026', '/%32026')}"/>`);
    const sharedBase = commit();
    git('checkout', illustrated, '--', 'src/content', 'assets/img/architecture', review);
    commit();
    assert.ok(planChanges(changesSince(sharedBase), checks).full);
    git('reset', '--hard', reviewed);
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

// Plans one new four-language article whose code blocks are given per language.
function planEditions(blocksFor, {svgBody = '<title>Flow</title>', svgLanguage = lang => `xml:lang="${lang}"`, flow = image => `![Flow](${image})`, screenshot} = {}) {
  const original = process.cwd();
  const fixture = mkdtempSync(join(tmpdir(), 'ci-edition-blocks-'));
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
  const key = '2026-12-23-translated-blocks';
  try {
    process.chdir(fixture);
    git('init', '-q');
    write('content/ci/site-only-files.json', '[]');
    const base = commit();
    const capture = `assets/img/architecture/${key}-terminal.png`;
    if (screenshot) write(capture, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4z8AAAAMBAQCc479ZAAAAAElFTkSuQmCC', 'base64'));
    for (const lang of ['ko', 'en', 'ja', 'zh-CN']) {
      const image = `assets/img/architecture/${key}-${lang}.svg`;
      write(image, `<svg xmlns="http://www.w3.org/2000/svg" ${svgLanguage(lang)} viewBox="0 0 32 24">${svgBody}</svg>`);
      write(`src/content/posts/${lang}/${key}.md`, `---
kind: post
language: ${lang}
translationKey: ${key}
routeSlug: ${key}
reviewStatus: source-audited
reviewedAt: "2026-12-23"
reviewScope: Local references
reviewSources: [https://example.invalid]
---

${flow(`/${image}`, lang)}

${screenshot?.(`/${capture}`, lang) ?? ''}

${blocksFor(lang).map(([tag, code]) => `\`\`\`${tag}\n${code}\n\`\`\``).join('\n\n')}
`);
    }
    commit();
    return planChanges(changesSince(base), checks);
  } finally {
    process.chdir(original);
    rmSync(fixture, {recursive: true, force: true});
  }
}
const command = ['sh', 'npm run dev'];
const guidance = {
  ko: '- `npm run dev`가 실패하면 `--force`를 붙이지 않는다.',
  en: '- Do not add `--force` when `npm run dev` fails.',
  ja: '- `npm run dev` が失敗しても `--force` を付けない。',
  'zh-CN': '- `npm run dev` 失败时不要加 `--force`。',
};
const only = (lang, changed, usual) => current => current === lang ? changed : usual(current);
const expectFull = (blocksFor, reason) => {
  const result = planEditions(blocksFor);
  assert.equal(result.full, true, JSON.stringify(result));
  assert.equal(result.steps.filter(id => id.startsWith('example_')).length, checks.length);
  assert.match(result.reason, reason);
};
const differentExamples = /^Different examples across editions/;
const differentLayout = /^Different code block layout across editions/;

test('four new editions with matching SVG lang and unregistered examples retain snippet checks (#474)', () => {
  const blocks = () => [['bash', 'python event.py'], ['python', 'print(2)'], ['text', '2']];
  const options = {svgLanguage: lang => `lang="${lang}"`};
  const result = planEditions(blocks, options);
  assert.equal(result.full, false, result.reason);
  assert.deepEqual(result.steps, []);
  assert.deepEqual(result.staticExamples, ['2026-12-23-translated-blocks']);
  assert.equal(result.previews, false);
  assert.equal(result.newsPreview, false);
  const changed = only('ja', [blocks()[0], ['python', 'print(3)'], blocks()[2]], blocks);
  assert.match(planEditions(changed, options).reason, differentExamples);
  for (const attributes of ['lang="ko"', 'lang="en" xml:lang="ko"', 'lang="ko" xml:lang="en"',
    'lang="en" onload="alert(1)"', 'lang="en" xmlns:x="urn:test" x:lang="en"']) {
    const rejected = planEditions(blocks, {svgLanguage: lang => lang === 'en' ? attributes : options.svgLanguage(lang)});
    assert.equal(rejected.full, true, attributes);
    assert.equal(rejected.steps.filter(id => id.startsWith('example_')).length, checks.length);
  }
});

test('localized SVGs accept simple paint, type and translation rules but reject active or ambiguous styles (#480)', () => {
  const svgLanguage = lang => `lang="${lang}" xml:lang="${lang}"`;
  const planSvg = svgBody => planEditions(usualBlocks, {svgLanguage, svgBody});
  const style = `<style>
    text { font: 15px system-ui, sans-serif; fill: #172b40; }
    .command { font-family: ui-monospace, monospace; font-weight: 650; }
    .arrow { fill: none; stroke: #496379; stroke-width: 1.6; }
    .step { fill: #fff; stroke: #9db0c1; }
  </style>`;
  const body = `${style}<g transform="translate(0 46)"><text class="command">LF</text></g>`;
  const result = planSvg(body);
  assert.equal(result.full, false, result.reason);
  assert.deepEqual(result.steps, []);
  assert.deepEqual(result.staticExamples, ['2026-12-23-translated-blocks']);
  for (const [svg, reason] of [
    ...['@import "bad.css";', 'text { fill: url(https://example.org); }', 'text { fill: &#117;rl(#x); }',
      'text { fill: u\\72l(#x); }', 'text { stroke: var(--x); }', 'text { animation: pulse 1s; }',
      'text { fill: #fff; } trailing', 'text:hover { fill: #fff; }', 'text { fill: #fff; } @font-face {}',
      '<![CDATA[text { fill: red; }]]>', '<script/>'].map(css => [`<style>${css}</style>`, /style/]),
    [body.replace('translate(0 46)', 'translate(0 46) rotate(20)'), /transform/],
    [body.replace('class="command"', 'class="command other"'), /class/],
    [body.replace('<text ', '<text onload="alert(1)" '), /onload/],
    [body.replace('<text ', '<text style="fill:red" '), /style/],
    [body + '<image href="other.svg"/>', /image/],
  ]) {
    const rejected = planSvg(svg);
    assert.ok(rejected.full && rejected.previews && rejected.newsPreview, svg);
    assert.equal(rejected.steps.filter(id => id.startsWith('example_')).length, checks.length);
    assert.match(rejected.reason, reason);
  }
});

test('translated md and markdown prose does not select the complete suite', () => {
  for (const tag of ['md', 'markdown']) {
    const result = planEditions(lang => [command, [tag, guidance[lang]], ['text', `output ${lang}`]]);
    assert.equal(result.full, false, result.reason);
    assert.deepEqual(result.steps, []);
    assert.deepEqual(result.staticExamples, ['2026-12-23-translated-blocks']);
  }
});

test('commands, front matter and HTML inside md blocks must match across editions', () => {
  const usual = lang => [command, ['md', guidance[lang]]];
  expectFull(only('ja', [command, ['md', guidance.ja.replace('--force', '--forced')]], usual), differentExamples);
  expectFull(lang => [command, ['md', `---\ndescription: ${lang}\n---\n`]], differentExamples);
  expectFull(lang => [command, ['md', `<p>${lang}</p>`]], differentExamples);
  expectFull(lang => [command, ['md', `Run:\n\n    npm run ${lang}`]], differentExamples);
});

test('different runnable, configuration or unknown blocks still select the complete suite', () => {
  for (const tag of ['sh', 'bash', 'java', 'python', 'json', 'yaml', 'toml', 'diff', 'mdx', 'MD', 'txt', 'unknown']) {
    expectFull(only('en', [[tag, 'value 2']], () => [[tag, 'value 1']]), differentExamples);
  }
});

test('blocks without a language tag still select the complete suite', () => {
  expectFull(lang => [command, ['', guidance[lang]]], /^(?:No registered runtime|Unverified localized edition)/);
});

test('missing, reordered or retagged display blocks still select the complete suite', () => {
  for (const tag of ['md', 'text']) {
    const usual = lang => [command, [tag, guidance[lang]]];
    expectFull(only('ja', [command], usual), differentLayout);
    expectFull(only('ja', [command, [tag, guidance.ja], [tag, guidance.ja]], usual), differentLayout);
    expectFull(only('ja', [[tag, guidance.ja], command], usual), differentLayout);
    expectFull(only('ja', [command, [tag === 'md' ? 'text' : 'md', guidance.ja]], usual), differentLayout);
  }
});

const usualBlocks = () => [command];
// Each entry turns an image path into one Markdown line of the article.
const imageKinds = [
  ['SVG', /^(?:Unverified localized edition|Shared or unregistered asset changed|Missing source edition)/,
    line => ({flow: line})],
  ['PNG', /^PNG additions could not be confined/, line => ({screenshot: line})],
];
for (const [kind, reason, options] of imageKinds) {
  test(`${kind} alt text may contain balanced or escaped brackets`, () => {
    for (const alt of ['domain is True for sb[0], all segments and commit', '[sb[0]]', 'nested a[b[0]]',
      'escaped \\[0\\]', 'escaped closing \\] only', 'escaped opening \\[ only', 'code `sb[0]` value']) {
      const result = planEditions(usualBlocks, options(path => `![${alt}](${path})`));
      assert.equal(result.full, false, `${alt}: ${result.reason}`);
      assert.deepEqual(result.steps, []);
    }
  });

  test(`${kind} lines that are not exactly one plain local image select the complete suite`, () => {
    for (const line of [
      path => `![open [ bracket](${path})`,
      path => `![close ] bracket](${path})`,
      path => `![crossed ][ brackets](${path})`,
      path => `![escaped end \\](${path})`,
      path => `![ ](${path})`,
      path => `![first](/assets/img/other.png) ![second [0]](${path})`,
      path => `![first [0]](${path}) ![second](/assets/img/other.png)`,
      path => `![first](https://example.invalid/a.png) ![second](${path})`,
      path => `[link](https://example.invalid) ![second [0]](${path})`,
      path => `![outer [link](https://example.invalid) text](${path})`,
      path => `![outer ![inner](/assets/img/other.png) text](${path})`,
      path => `![outer <img src="https://example.invalid/a.png"> [0]](${path})`,
      path => `![outer <https://example.invalid> [0]](${path})`,
      path => `![value [0]](https://example.invalid${path})`,
      path => `<img alt="value [0]" src="${path}">`,
      path => `<p>![value [0]](${path})</p>`,
      path => `[![value [0]](${path})](https://example.invalid)`,
      path => `![value [0]](${path} "title")`,
    ]) {
      const result = planEditions(usualBlocks, options((path, lang) => lang === 'ja' ? line(path) : `![Flow](${path})`));
      assert.equal(result.full, true, line('/PATH'));
      assert.match(result.reason, reason, line('/PATH'));
    }
    const foreign = planEditions(usualBlocks, options(path => `![value [0]](${path.replace('2026-12-23', '2026-12-22')})`));
    assert.equal(foreign.full, true, 'image of another article');
    assert.match(foreign.reason, reason);
  });
}

// Commits a published four-language article, applies one edit and plans it.
const editedKey = '2026-12-23-published-guide';
const editedPost = lang => `src/content/posts/${lang}/${editedKey}.md`;
const publishedPost = (lang, extra = '') => `---
${JSON.stringify({language: lang, translationKey: editedKey, routeSlug: editedKey, title: `Title ${lang}`, kind: 'post',
    description: 'Before', publishedAt: '2026-12-23T09:00:00+09:00', tags: ['kafka'], reviewStatus: 'source-audited',
    reviewSources: ['https://example.invalid/a']}, null, 2)}
---

Intro with \`LAG\` and a [link](https://example.invalid).

\`\`\`sh
./start.sh --port 1
\`\`\`

- Step

  \`\`\`java title="A.java"
  int qty = 100;
  \`\`\`

> ~~~~yaml
> nested: |
>   \`\`\`
> ~~~~

Paragraph.

    indented --flag

<div>note</div>
${extra}`;
const editLanguages = ['ko', 'en', 'ja', 'zh-CN'];
function withPublished(run, extra) {
  const original = process.cwd();
  const fixture = mkdtempSync(join(tmpdir(), 'ci-published-edit-'));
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
  try {
    process.chdir(fixture);
    git('init', '-q');
    write('content/ci/site-only-files.json', '[]');
    write('package-lock.json', '{}');
    for (const lang of editLanguages) write(editedPost(lang), publishedPost(lang, extra));
    const base = commit();
    // Plans the edit against `from`, then restores the published state.
    const planEdit = (edit, from = base) => {
      edit();
      commit();
      const result = planChanges(changesSince(base), checks, from);
      git('reset', '-q', '--hard', base);
      return result;
    };
    run({planEdit, write, git, commit, base});
  } finally {
    process.chdir(original);
    rmSync(fixture, {recursive: true, force: true});
  }
}
// The size and fields of the edit that ran every example in PR #439.
const reword = text => text.replace('"Before"', '"After"')
  .replace('"reviewSources": [', '"updatedAt": "2026-12-23T10:00:00+09:00",\n  "reviewSources": [\n    "https://example.invalid/b",')
  .replace('- Step', '**Use this only in a lab.** Replace `export OPTS=...` with `export OPTS=" "`.\n\n- Step reworded');
const expectSkipped = (result, label) => {
  assert.equal(result.full, false, `${label}: ${result.reason}`);
  assert.deepEqual(result.steps, [], label);
  assert.equal(result.previews, false, label);
};
const expectComplete = (result, label, reason) => {
  assert.equal(result.full, true, label);
  assert.equal(result.steps.filter(id => id.startsWith('example_')).length, checks.length, label);
  assert.equal(result.previews && result.newsPreview, true, label);
  if (reason) assert.match(result.reason, reason, label);
};

test('wording edits to published articles skip unrelated examples in every language', () => {
  withPublished(({planEdit, write}) => {
    const all = planEdit(() => editLanguages.forEach(lang => write(editedPost(lang), reword(publishedPost(lang)))));
    expectSkipped(all, 'four editions');
    assert.deepEqual(new Set(all.wordingEdits), new Set(editLanguages.map(editedPost)));
    for (const lang of editLanguages) {
      expectSkipped(planEdit(() => write(editedPost(lang), reword(publishedPost(lang)))), lang);
    }
  });
});

test('any code, layout or front matter change to a published article runs the complete suite', () => {
  const block = '```sh\n./start.sh --port 1\n```\n';
  const edits = {
    'one character': text => text.replace('--port 1', '--port 2'),
    'code and wording': text => reword(text).replace('--port 1', '--port 2'),
    'trailing space in code': text => text.replace('--port 1', '--port 1 '),
    'added block': text => `${text}\n${block}`,
    'removed block': text => text.replace(block, ''),
    'removed all code': text => text.slice(0, text.indexOf('```sh')),
    'reordered blocks': text => `${text.replace(`${block}\n`, '')}\n${block}`,
    'language tag': text => text.replace('```sh', '```bash'),
    'fence marker': text => text.replace(block, block.replaceAll('```', '~~~')),
    'removed language tag': text => text.replace('```sh', '```'),
    'block options': text => text.replace('title="A.java"', 'title="B.java"'),
    'code in a list': text => text.replace('qty = 100', 'qty = 101'),
    'indentation in a list': text => text.replace('  int qty', '    int qty'),
    'nested fence': text => text.replace('>   ```', '>   ~~~'),
    'code in a quote': text => text.replace('nested: |', 'nested: >'),
    'indented code': text => text.replace('--flag', '--flags'),
    'indented code turned into prose': text => text.replace('    indented', 'indented'),
    'unclosed fence': text => `${text}\n\`\`\`sh\nrm x\n`,
    'fence marker in prose': text => text.replace('Paragraph.', 'Paragraph ```rm x``` end.'),
    'raw HTML': text => text.replace('<div>note', '<div class="x">note'),
    'inline HTML code': text => text.replace('Paragraph.', 'Paragraph <code>rm x</code>.'),
    'Liquid block': text => text.replace('Paragraph.', '{% highlight sh %}'),
    'indented line in a paragraph': text => text.replace('Paragraph.', 'Paragraph\n    rm x'),
    'line endings': text => text.replaceAll('\n', '\r\n'),
    'footnote': text => `${text}\nNote[^1].\n\n[^1]: Detail\n`,
    'tab-indented line': text => text.replace('Paragraph.', 'Paragraph\n\trm x'),
    'tilde fence marker in prose': text => text.replace('Paragraph.', 'Paragraph ~~~ end.'),
    'inline code over two lines': text => text.replace('Paragraph.', 'Paragraph `rm\nx`.'),
    'heading that hides its section': text => text.replace('Intro with', '## 활용 가이드\n\nIntro with'),
    'heading that hides raw HTML': text => text.replace('<div>', '## 활용 가이드\n\n<div>'),
    'tags': text => text.replace('"kafka"', '"spring"'),
    'review status': text => text.replace('source-audited', 'revised'),
    'publication date': text => text.replace('T09:00', 'T10:00'),
    'route': text => text.replace(`"routeSlug": "${editedKey}`, '"routeSlug": "other'),
    'translation key': text => text.replace(`"translationKey": "${editedKey}`, '"translationKey": "other'),
    'language': text => text.replace(/"language": "[^"]+"/, '"language": "fr"'),
    'kind': text => text.replace('"kind": "post"', '"kind": "digest"'),
    'broken front matter': text => text.replace('---\n{', '---\n{{'),
    'missing front matter': text => text.replace('---\n', ''),
  };
  withPublished(({write, base}) => {
    // Comparing needs only the base commit and the edited file.
    const planFile = (lang, changed, from = base) => {
      write(editedPost(lang), changed);
      const result = planChanges([{file: editedPost(lang), status: 'M', mode: '100644'}], checks, from);
      write(editedPost(lang), publishedPost(lang));
      return result;
    };
    for (const [name, edit] of Object.entries(edits)) {
      for (const lang of ['ko', 'ja']) {
        const changed = edit(publishedPost(lang));
        assert.notEqual(changed, publishedPost(lang), name);
        expectComplete(planFile(lang, changed), `${name} (${lang})`, /^(?:No registered runtime|Unverified localized edition)/);
      }
    }
    // Code that was already ambiguous cannot be declared unchanged.
    expectComplete(planFile('ko', Buffer.concat([Buffer.from(publishedPost('ko')), Buffer.from([0xff])])),
      'invalid UTF-8', /comparison failed/);
  });
  withPublished(({planEdit, write}) => {
    expectComplete(planEdit(() => write(editedPost('ko'), publishedPost('ko', '\nRun <code>rm a</code>.\n').replace('rm a', 'rm b'))),
      'code in existing inline HTML', /code inside raw HTML/);
  }, '\nRun <code>rm a</code>.\n');
  // Two blocks with the same text: the headings decide which language is shown.
  const swapped = (first, second) => `\n## ${first}\n\n\`\`\`sh\nrun x\n\`\`\`\n\n## ${second}\n\n\`\`\`bat\nrun x\n\`\`\`\n`;
  withPublished(({planEdit, write}) => {
    expectComplete(planEdit(() => write(editedPost('ko'), publishedPost('ko', swapped('활용 가이드', 'Run')))),
      'heading swaps the shown block', /code blocks or raw HTML changed/);
  }, swapped('Run', '활용 가이드'));
  // A post without code keeps its wider front matter rule in the source languages only.
  const plain = (lang, tag) => publishedPost(lang).split('```sh')[0].replace('"kafka"', `"${tag}"`);
  withPublished(({write, git, commit}) => {
    for (const lang of ['ko', 'ja']) write(editedPost(lang), plain(lang, 'kafka'));
    const base = commit();
    for (const lang of ['ko', 'ja']) write(editedPost(lang), plain(lang, 'spring'));
    const planned = lang => planChanges([{file: editedPost(lang), status: 'M', mode: '100644'}], checks, base);
    expectSkipped(planned('ko'), 'tag of a source edition without code');
    expectComplete(planned('ja'), 'tag of a localized edition without code', /front matter other than wording/);
    git('checkout', '-q', '--', '.');
  });
});

test('wording edits run the complete suite when other example inputs or the base are uncertain', () => {
  withPublished(({planEdit, write, base}) => {
    const wording = () => write(editedPost('ko'), reword(publishedPost('ko')));
    expectComplete(planEdit(wording, null), 'no base', /no base revision/);
    expectComplete(planEdit(wording, '1'.repeat(40)), 'unknown base', /comparison failed/);
    assert.equal(planChanges(undefined, checks, base).full, true);
    for (const file of ['content/ci/site-only-files.json', 'scripts/check_cache_example.py', 'scripts/ci-plan.mjs',
      'package.json', 'package-lock.json', '.nvmrc', '.github/workflows/site-checks.yml',
      'content/examples/downloads.json', '.pipeline/drafts/2026-12-23-new/check.py']) {
      expectComplete(planEdit(() => { wording(); write(file, '["changed"]'); }), file);
    }
    expectComplete(planEdit(() => renameSync(editedPost('ko'), editedPost('ko').replace('guide', 'manual'))), 'rename');
    expectComplete(planEdit(() => rmSync(editedPost('ko'))), 'deletion');
    expectComplete(planEdit(() => { rmSync(editedPost('ko')); symlinkSync(`../en/${editedKey}.md`, editedPost('ko')); }), 'symlink');
    expectComplete(planEdit(() => {
      wording();
      write(editedPost('en'), publishedPost('en').replace('--port 1', '--port 2'));
    }), 'wording in one edition, code in another');
    const added = publishedPost('de').replace('--port 1', '--port 2');
    expectComplete(planEdit(() => { wording(); write(editedPost('de'), added); }), 'edition added with a wording edit');
    const registered = planEdit(() => {
      wording();
      write('src/content/posts/ko/2026-11-09-spring-mvc-webclient-execution.md', '# Registered');
    });
    assert.deepEqual(registered.steps, [mvc.id, ...mvc.dependencies]);
    assert.deepEqual(registered.wordingEdits, [editedPost('ko')]);
  });
});

test('wording edits keep registered runners and find articles read through an imported module', () => {
  const edit = key => planChanges([{file: `src/content/posts/ko/${key}.md`, status: 'M', mode: '100644'}], checks, 'HEAD');
  // Runners compare whole articles with their drafts, so wording is their input too.
  assert.deepEqual(edit('2026-11-09-spring-mvc-webclient-execution').steps, [mvc.id, ...mvc.dependencies]);
  for (const key of ['2023-09-09-springboot3-querydsl', '2021-07-23-app-diagrams.net']) {
    expectComplete(edit(key), key, /an example runner may read this article/);
  }
});

test('the command passes the base revision and writes the selection for the workflow', () => {
  const script = join(process.cwd(), 'scripts/ci-plan.mjs');
  const sources = ['.github/workflows/site-checks.yml', 'package.json', 'src/lib/locales.json'];
  const runners = execFileSync('git', ['ls-files', '-z', '--', 'scripts/*.py', '.pipeline/drafts/*.py'], {encoding: 'utf8'}).split('\0').filter(Boolean);
  const files = [...sources, ...runners].map(path => [path, readFileSync(path)]);
  withPublished(({write, commit}) => {
    for (const [path, contents] of files) write(path, contents);
    const base = commit();
    const run = CI_BASE => {
      rmSync('.git/plan-output', {force: true});
      const log = execFileSync(process.execPath, [script], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
        env: {...process.env, CI_BASE, GITHUB_OUTPUT: '.git/plan-output'}});
      return {log, output: readFileSync('.git/plan-output', 'utf8')};
    };
    write(editedPost('ko'), reword(publishedPost('ko')));
    commit();
    const skipped = run(base);
    assert.equal(skipped.output, 'steps=[]\npreviews=false\nnews_preview=false\n');
    assert.match(skipped.log, new RegExp(`Example checks: 0 selected, ${checks.length} skipped of ${checks.length}\\.`));
    assert.ok(skipped.log.includes(`match ${base}:\n  ${editedPost('ko')}`));
    for (const missing of ['', '0'.repeat(40), '1'.repeat(40)]) {
      const complete = run(missing);
      assert.match(complete.output, /previews=true\nnews_preview=true\n$/, missing);
      assert.match(complete.log, new RegExp(`Example checks: ${checks.length} selected, 0 skipped`), missing);
    }
  });
});
