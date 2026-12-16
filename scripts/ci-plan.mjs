import {readFileSync, appendFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import sax from 'sax';
import YAML from 'yaml';

const workflow = YAML.parse(readFileSync('.github/workflows/site-checks.yml', 'utf8'));
const steps = workflow.jobs.build.steps;
const packageScripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
const keys = text => [...text.matchAll(/\d{4}-\d{2}-\d{2}-[a-z0-9-]+/g)].map(match => match[0]);
const diagramPath = /^assets\/img\/architecture\/[a-z0-9-]+-(en|ko)\.svg$/;
const diagramImage = /^ {0,3}!\[([^\]\r\n]+)\]\(\/(assets\/img\/architecture\/[a-z0-9-]+\.svg)\)[ \t]*$/;

export function inventory() {
  let java, gradle, ruby, yaml, jdk21, preserved21;
  const checks = [];
  for (const step of steps) {
    if (step.uses?.startsWith('actions/setup-java')) {
      java = step.id;
      if (String(step.with['java-version']).startsWith('21')) jdk21 = java;
    }
    if (step.uses?.startsWith('gradle/actions/setup-gradle')) gradle = step.id || steps.find(candidate => candidate.id && candidate.with?.['gradle-version'] === step.with['gradle-version'])?.id;
    if (step.uses?.startsWith('ruby/setup-ruby')) ruby = step.id;
    if (step.name?.startsWith('Install the YAML')) yaml = step.id;
    if (step.name?.startsWith('Preserve JDK')) preserved21 = step.id;
    if (!step.id?.startsWith('example_')) continue;
    const command = step.run.replace('npm run test:articles', packageScripts['test:articles']);
    const paths = [...command.matchAll(/(?:scripts|\.pipeline\/drafts)\/[\w./-]+\.py/g)]
      .map(match => match[0]).filter(path => !path.endsWith('build_algorithm_diagrams.py'));
    const source = paths.map(path => readFileSync(path, 'utf8')).join('\n');
    const dependencies = [];
    if (/java|javac|JAVA_HOME|jdk/i.test(source)) dependencies.push(java);
    if (/gradle/i.test(source)) dependencies.push(gradle);
    if (command.includes('check_ruby_environment')) dependencies.push(ruby);
    if (command.includes('check_config_input')) dependencies.push(yaml);
    if (command.includes('DB_SEMAPHORE_JDK21')) dependencies.push(jdk21, preserved21);
    // An explicit saved JDK 21 argument takes precedence over the current toolchain.
    if (command.includes('--jdk "$DB_SEMAPHORE_JDK21"') && !command.includes('--jdk "$JAVA_HOME"')) {
      dependencies.splice(0, dependencies.length, jdk21, preserved21, gradle);
    }
    checks.push({id: step.id, name: step.name, source, keys: new Set(keys(command + '\n' + source)), dependencies: dependencies.filter(Boolean)});
  }
  return checks;
}

// Registered examples are selected before this path. Markdown snippets have
// no runner of their own and must never be treated as CI shell commands.
function reviewedSnippets(body, language, addedDiagrams, examples) {
  if (/<(?:pre|code)\b/im.test(body)) return false;
  const fences = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)\r?\n([\s\S]*?)^ {0,3}\1[ \t]*$/gm;
  for (const [, , info, code] of body.matchAll(fences)) {
    const tag = info.trim();
    if (!code.trim() || /^\s*(?:```|~~~)/m.test(code)) return false;
    if (tag === 'text') continue;
    if (/^[a-z][a-z0-9_+.-]*$/i.test(tag) && !/^(powershell|pwsh)$/i.test(tag)) {
      examples.push([tag, code.replaceAll('\r\n', '\n')]);
      continue;
    }
    // A display-only Windows socket lookup has no repository example to execute.
    if (info.trim() !== 'powershell') return false;
    const [query, pipeline, lookup, end, ...rest] = code.trim().split(/\r?\n/);
    const variable = query.match(/^\$([a-z]\w*) = Get-NetTCPConnection -LocalPort \d{1,5} -State Listen -ErrorAction SilentlyContinue$/)?.[1];
    if (!variable || pipeline !== `$${variable} | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {` ||
        lookup?.trim() !== 'Get-Process -Id $_' || end !== '}' || rest.length) return false;
  }
  const prose = body.replace(fences, '');
  if (/^\s*(?:```|~~~)/m.test(prose)) return false;
  if (examples.length) return prose.trim() ? prose : false;
  if (prose.split(/\r?\n/).some(line => {
    const image = line.match(diagramImage);
    return image && image[2].endsWith(`-${language}.svg`) && addedDiagrams.has(image[2]);
  })) return prose;
}

function auditedProse(file, key, language, addedDiagrams, examples) {
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(key)) return false;
  try {
    const source = readFileSync(file, 'utf8');
    const parts = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!parts) return false;
    const meta = YAML.parse(parts[1]);
    if (meta.kind !== 'post' || meta.language !== language ||
        meta.translationKey !== key || meta.reviewStatus !== 'source-audited') return false;
    const body = parts[2].replace(/<!--[\s\S]*?(?:-->|$)/g, '');
    if (!/^\s*(?:```|~~~)|<pre\b|<code\b/im.test(body)) return body;
    if (addedDiagrams && /^\d{4}-\d{2}-\d{2}$/.test(meta.reviewedAt) && meta.reviewScope?.trim() &&
        Array.isArray(meta.reviewSources) && meta.reviewSources.length &&
        meta.reviewSources.every(url => typeof url === 'string' && /^https?:\/\/\S+$/.test(url))) {
      const prose = reviewedSnippets(body, language, addedDiagrams, examples);
      if (examples.length && meta.routeSlug !== key) return false;
      return prose;
    }
  } catch {
    return false;
  }
}

const svgNamespace = 'http://www.w3.org/2000/svg';
const staticElements = new Set('svg title desc defs marker g path rect circle ellipse line polyline polygon text tspan'.split(' '));
const staticAttributes = new Set(('id role aria-labelledby aria-describedby viewBox width height x y x1 y1 x2 y2 ' +
  'rx ry cx cy r d points fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray ' +
  'stroke-linecap stroke-linejoin opacity text-anchor dominant-baseline font-family font-size font-weight ' +
  'refX refY markerWidth markerHeight markerUnits orient dx dy').split(' '));
const markers = new Set(['marker-start', 'marker-mid', 'marker-end']);

function staticDiagram(file, language, allowImplicitLanguage) {
  const xml = new TextDecoder('utf-8', {fatal: true}).decode(readFileSync(file));
  if (/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(xml)) return false;
  const parser = sax.parser(true, {xmlns: true, strictEntities: true});
  const reject = () => { throw new Error('Outside the static diagram subset'); };
  parser.onerror = parser.onprocessinginstruction = parser.ondoctype = parser.onsgmldeclaration = reject;
  let depth = 0;
  let rootSeen = false;
  parser.onopentag = node => {
    if (node.uri !== svgNamespace || node.prefix || !staticElements.has(node.local)) reject();
    if (depth === 0) {
      const box = node.attributes.viewBox?.value.trim().split(/[\s,]+/).map(Number);
      if (rootSeen || node.local !== 'svg' || (!allowImplicitLanguage && !node.attributes['xml:lang']) ||
          box?.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) reject();
      rootSeen = true;
    }
    depth++;
    for (const {name, value, uri} of Object.values(node.attributes)) {
      if (name === 'xmlns' && value === svgNamespace) continue;
      if (name === 'xml:lang' && value === language) continue;
      if (!uri && markers.has(name) && /^url\(#[\w-]+\)$/.test(value)) continue;
      if (uri || !staticAttributes.has(name) || /[()\\]/.test(value)) reject();
    }
  };
  parser.onclosetag = () => { depth--; };
  parser.write(xml).close();
  return rootSeen;
}

function isNewArticleDiagram(file, articles, snippets) {
  const language = file.match(diagramPath)?.[1];
  if (!language) return false;
  const owners = [...articles].filter(([path, body]) => path.startsWith(`src/content/posts/${language}/`) &&
    body.split(/\r?\n/).some(line => {
      const image = line.match(diagramImage);
      return image?.[2] === file && image[1].trim();
    }));
  if (owners.length !== 1) return false;
  try {
    // With a reviewed example, the unique owner and locale suffix identify
    // the language. Explicit xml:lang values are still checked on every node.
    const key = owners[0][0].split('/').at(-1).slice(0, -3);
    // Count references in the checked tree, including sources outside the changed post.
    const refs = execFileSync('git', ['grep', '-l', '-z', '-F', '-e', file.split('/').at(-1), 'HEAD'],
      {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
    return refs === `HEAD:${owners[0][0]}\0` && staticDiagram(file, language, Boolean(snippets.get(key)));
  } catch {
    return false;
  }
}

export function plan(changes, checks = inventory()) {
  const siteOnly = new Set(JSON.parse(readFileSync('content/ci/site-only-files.json', 'utf8')));
  const all = steps.map(step => step.id).filter(id => id?.startsWith('runtime_') || id?.startsWith('example_') || id === 'boot_gradle');
  const full = reason => ({steps: all, previews: true, full: true, reason});
  if (!changes?.length) return full('No reliable content diff; run the complete suite');
  const addedDiagrams = new Set(changes.filter(({file, status, mode}) =>
    status === 'A' && mode === '100644' && diagramPath.test(file) && !siteOnly.has(file)).map(({file}) => file));
  const newArticles = new Map();
  const newDiagrams = [];
  const snippets = new Map();
  const selected = new Set();
  let previews = false;
  for (const {file, status, mode} of changes) {
    if (!['A', 'M'].includes(status) || mode !== '100644') return full(`Removal, move or non-regular change: ${file}`);
    if (file === 'content/ci/site-only-files.json') continue;
    if (/^(?:\.github\/|scripts\/|package(?:-lock)?\.json$|\.nvmrc$|astro\.config|tsconfig|src\/content\.config)/.test(file)) return full(`Shared validation or schema changed: ${file}`);
    const article = file.match(/^src\/content\/posts\/(en|ko)\/(.+)\.md$/);
    const draft = file.match(/^\.pipeline\/drafts\/([^/]+)\//);
    if (article || draft) {
      const key = article ? article[2] : draft[1];
      const matches = checks.filter(check => check.keys.has(key));
      const dailyDigest = /^src\/content\/posts\/(?:ko|en)\/digest-\d{4}-\d{2}-\d{2}\.md$/.test(file);
      const examples = [];
      const prose = article && !matches.length && auditedProse(file, key, article[1], status === 'A' ? addedDiagrams : undefined, examples);
      if (!matches.length && !dailyDigest && !siteOnly.has(file) && !prose) {
        return full(`No registered runtime for ${key}`);
      }
      if (status === 'A' && prose) {
        newArticles.set(file, prose);
        const signature = examples.length ? JSON.stringify(examples) : null;
        if (snippets.has(key) && snippets.get(key) !== signature) return full(`Different examples across editions: ${key}`);
        snippets.set(key, signature);
      }
      for (const check of matches) for (const id of [check.id, ...check.dependencies]) selected.add(id);
      continue;
    }
    if (/^(?:\.pipeline\/(?:technical-translations|translations)|src\/content\/(?:technicalTranslations|translations|renewals))/.test(file)) { previews = true; continue; }
    if (/^src\/(?:layouts|components|lib|pages)\//.test(file)) { previews = true; continue; }
    if (/^src\/content\//.test(file)) { previews = true; continue; }
    if (/^assets\//.test(file)) {
      const matches = checks.filter(check => check.source.includes(file.split('/').at(-1)));
      if (!matches.length && !siteOnly.has(file)) {
        if (status !== 'A' || !diagramPath.test(file)) return full(`Shared or unregistered asset changed: ${file}`);
        newDiagrams.push(file);
      }
      for (const check of matches) for (const id of [check.id, ...check.dependencies]) selected.add(id);
      continue;
    }
    return full(`Unclassified change: ${file}`);
  }
  for (const file of newDiagrams) {
    if (!isNewArticleDiagram(file, newArticles, snippets)) return full(`Shared or unregistered asset changed: ${file}`);
  }
  const staticExamples = [...snippets].filter(([, code]) => code !== null).map(([key]) => key);
  return {steps: [...selected], previews, full: false, staticExamples, reason: 'Only affected example runtimes; all site checks remain enabled'};
}

export function changesSince(base) {
  const raw = execFileSync('git', ['diff', '--no-renames', '--raw', '-z', base, 'HEAD'], {encoding: 'utf8'});
  if (!raw) return [];
  const entries = raw.slice(0, -1).split('\0');
  if (!raw.endsWith('\0') || entries.length % 2) throw new Error('Incomplete git diff');
  const changes = [];
  for (let i = 0; i < entries.length; i += 2) {
    const metadata = entries[i].match(/^:\d{6} (\d{6}) [a-f0-9]+ [a-f0-9]+ ([A-Z])$/);
    if (!metadata || !entries[i + 1]) throw new Error('Unexpected git diff entry');
    changes.push({file: entries[i + 1], mode: metadata[1], status: metadata[2]});
  }
  return changes;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let changes;
  const base = process.env.CI_BASE;
  if (/^[a-f0-9]{40}$/.test(base || '') && !/^0+$/.test(base)) {
    try {
      try { execFileSync('git', ['cat-file', '-e', `${base}^{commit}`], {stdio: 'ignore'}); }
      catch { execFileSync('git', ['fetch', '--no-tags', '--depth=1', 'origin', base], {stdio: 'ignore'}); }
      changes = changesSince(base);
    } catch { /* An incomplete diff must select the complete suite. */ }
  }
  const result = plan(changes);
  console.log(JSON.stringify(result, null, 2));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,
    `steps=${JSON.stringify(result.steps)}\npreviews=${result.previews}\n`);
}
