import {readFileSync, appendFileSync, statSync} from 'node:fs';
import {execFileSync, spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import sax from 'sax';
import {markdownToMdast} from 'satteri';
import YAML from 'yaml';
import {readerMarkdown} from '../src/lib/reader-markdown.ts';

const workflow = YAML.parse(readFileSync('.github/workflows/site-checks.yml', 'utf8'));
const steps = workflow.jobs.build.steps;
const packageScripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
const {baseLanguages, translationLanguages} = JSON.parse(readFileSync('src/lib/locales.json', 'utf8'));
const languages = [...baseLanguages, ...translationLanguages];
const keys = text => [...text.matchAll(/\d{4}-\d{2}-\d{2}-[a-z0-9-]+/g)].map(match => match[0]);
const articlePath = /^src\/content\/posts\/([^/]+)\/([^/]+)\.md$/;
const diagramPath = new RegExp(`^assets/img/architecture/[a-z0-9-]+-(${languages.join('|')})\\.svg$`);
const diagramImage = /^ {0,3}!\[(.+)\]\(\/(assets\/img\/architecture\/[a-zA-Z0-9-]+\.svg)\)[ \t]*$/;
const screenshotPath = /^assets\/img\/architecture\/[a-z0-9]+(?:-[a-z0-9]+)*\.png$/;
const screenshotImage = /^ {0,3}!\[(.+)\]\(\/(assets\/img\/architecture\/[a-z0-9-]+\.png)\)[ \t]*$/;
const fences = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)\r?\n([\s\S]*?)^ {0,3}\1[ \t]*$/gm;

const plainAlt = new Set(['root', 'paragraph', 'text', 'inlineCode', 'emphasis', 'strong', 'delete']);

// The patterns above fix the path. The Markdown parser then decides whether the
// line is exactly one image, so balanced or escaped brackets work in alt text.
function imageLine(line, pattern) {
  const match = line.match(pattern);
  if (!match) return;
  const [, alt, path] = match;
  const [block, ...blocks] = markdownToMdast(line).children;
  const [image, ...siblings] = block?.children ?? [];
  if (blocks.length || block?.type !== 'paragraph' || siblings.length || image?.type !== 'image' ||
      image.url !== `/${path}` || !image.alt?.trim()) return;
  // Alt text flattens nested links, images and HTML, so look at its source.
  const plain = node => plainAlt.has(node.type) && (node.children ?? []).every(plain);
  if (/[[\]]/.test(alt) && !plain(markdownToMdast(`Alt ${alt}`))) return;
  return {path};
}

export function inventory() {
  let java, gradle, ruby, yaml, jdk21, preserved21;
  const checks = [];
  for (const step of steps) {
    if (step.uses?.startsWith('actions/setup-java')) {
      java = step.id;
      if (String(step.with['java-version']).startsWith('21')) jdk21 = java;
    }
    if (step.uses === './.github/actions/setup-gradle') gradle = step.id || steps.find(candidate => candidate.id && candidate.with?.['gradle-version'] === step.with['gradle-version'])?.id;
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

// Prose inside md/markdown blocks may be translated. Commands, identifiers and
// raw HTML in it must still match, so only the wording can differ by edition.
// Front matter is configuration, and every other tag stays an exact comparison.
function comparableSnippet(tag, code) {
  const text = code.replaceAll('\r\n', '\n');
  if (!['md', 'markdown'].includes(tag) || /^\s*(?:---|\+\+\+)/.test(text)) return [tag, text];
  const literals = [];
  const visit = node => {
    if (['inlineCode', 'code', 'html'].includes(node.type)) literals.push(node.value);
    node.children?.forEach(visit);
  };
  visit(markdownToMdast(text));
  // Translation may change word order, but not the set of literals.
  return [tag, literals.sort()];
}

// Registered examples are selected before this path. Markdown snippets have
// no runner of their own and must never be treated as CI shell commands.
function reviewedSnippets(body, language, addedDiagrams, examples, layout, localized) {
  if (/<(?:pre|code)\b/im.test(body)) return false;
  for (const [, , info, code] of body.matchAll(fences)) {
    const tag = info.trim();
    if (!code.trim() || /^\s*(?:```|~~~)/m.test(code)) return false;
    layout.push(tag);
    // Display text is not compared by content, only by its place in the layout.
    if (tag === 'text') continue;
    if (/^[a-z][a-z0-9_+.-]*$/i.test(tag) && !/^(powershell|pwsh)$/i.test(tag)) {
      examples.push(comparableSnippet(tag, code));
      continue;
    }
    // A display-only Windows socket lookup has no repository example to execute.
    if (info.trim() !== 'powershell') return false;
    const [query, pipeline, lookup, end, ...rest] = code.trim().split(/\r?\n/);
    const variable = query.match(/^\$([a-z]\w*) = Get-NetTCPConnection -LocalPort \d{1,5} -State Listen -ErrorAction SilentlyContinue$/)?.[1];
    if (!variable || pipeline !== `$${variable} | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {` ||
        lookup?.trim() !== 'Get-Process -Id $_' || end !== '}' || rest.length) return false;
    if (localized) examples.push([tag, code.replaceAll('\r\n', '\n')]);
  }
  const prose = body.replace(fences, '');
  if (/^\s*(?:```|~~~)/m.test(prose)) return false;
  if (examples.some(([tag]) => tag !== 'powershell')) return prose.trim() ? prose : false;
  if (prose.split(/\r?\n/).some(line => {
    const image = imageLine(line, diagramImage);
    return image && image.path.endsWith(`-${language}.svg`) && addedDiagrams.has(image.path);
  })) return prose;
}

function auditedProse(file, key, language, addedDiagrams, examples, layout, localized) {
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(key)) return false;
  try {
    const source = readFileSync(file, 'utf8');
    const parts = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!parts) return false;
    const meta = YAML.parse(parts[1]);
    if (meta.kind !== 'post' || meta.language !== language ||
        meta.translationKey !== key || meta.reviewStatus !== 'source-audited') return false;
    const body = parts[2].replace(/<!--[\s\S]*?(?:-->|$)/g, '');
    if (localized && /^(?: {0,3}(?:> *|[-+*] +|\d+[.)] +)+[`~]{3}|(?: {4}|\t)\S)/m.test(body.replace(fences, ''))) return false;
    const hasCode = /^\s*(?:```|~~~)|<pre\b|<code\b/im.test(body);
    if (!localized && !hasCode) return body;
    if (addedDiagrams && (!localized || meta.routeSlug === key) &&
        /^\d{4}-\d{2}-\d{2}$/.test(meta.reviewedAt) && meta.reviewScope?.trim() &&
        Array.isArray(meta.reviewSources) && meta.reviewSources.length &&
        meta.reviewSources.every(url => typeof url === 'string' && /^https?:\/\/\S+$/.test(url))) {
      if (!hasCode) return body;
      const prose = reviewedSnippets(body, language, addedDiagrams, examples, layout, localized);
      if (examples.some(([tag]) => tag !== 'powershell') && meta.routeSlug !== key) return false;
      return prose;
    }
  } catch {
    return false;
  }
}

// Fields a wording edit may touch. Every other field must keep its base value.
const wordingFields = new Set(['title', 'description', 'updatedAt', 'reviewedAt', 'reviewScope', 'reviewSources']);
const proseNodes = new Set(('root paragraph text heading emphasis strong delete link image list listItem ' +
  'table tableRow tableCell blockquote thematicBreak break inlineCode').split(' '));
const codeElement = /<\/?(?:pre|code|samp|kbd|tt|script|style|textarea|xmp|listing|plaintext|template)\b/i;

// Everything in an article that is not prose, in order: each code block with its
// complete source lines (fence, tag, options and nesting) and all raw HTML.
// Markup that cannot be told apart from code reliably throws.
function codeInputs(bytes) {
  const source = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
  const parts = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!parts || source.includes('\r')) throw new Error('unsupported article format');
  const meta = Object.entries(YAML.parse(parts[1])).filter(([field]) => !wordingFields.has(field));
  const lines = parts[2].split('\n');
  const code = [];
  const visit = node => {
    if (node.type === 'code') {
      const {start, end} = node.position;
      code.push([node.lang, node.meta, node.value, ...lines.slice(start.line - 1, end.line)]);
      lines.fill('', start.line - 1, end.line);
    } else if (node.type === 'html') {
      if (codeElement.test(node.value)) throw new Error('code inside raw HTML');
      code.push(['html', node.value]);
    } else if (!proseNodes.has(node.type) || (node.type === 'inlineCode' && node.position.start.line !== node.position.end.line)) {
      throw new Error(`unsupported Markdown: ${node.type}`);
    }
    node.children?.forEach(visit);
  };
  visit(markdownToMdast(parts[2]));
  if (lines.some(line => /^(?: {4}| {0,3}\t)|`{3}|~{3}|\{%/.test(line))) throw new Error('possible code outside a code block');
  // The site drops some sections by their heading, so rewording one can hide or reveal code.
  const published = node => ['code', 'html'].includes(node.type)
    ? [[node.type, node.lang, node.meta, node.value]] : (node.children ?? []).flatMap(published);
  code.push(['published', ...published(markdownToMdast(readerMarkdown(parts[2])))]);
  return {meta: JSON.stringify(meta), code: JSON.stringify(code)};
}

// Returns why an edited article needs the complete suite, or nothing when it
// differs from the base only in wording and no example runner reads it.
function beyondWording(file, key, base, anyMeta) {
  if (!base) return 'no base revision to compare';
  try {
    const before = codeInputs(execFileSync('git', ['show', `${base}:${file}`], {stdio: ['ignore', 'pipe', 'ignore']}));
    const after = codeInputs(readFileSync(file));
    if (before.code !== after.code) return 'code blocks or raw HTML changed';
    if (!anyMeta && before.meta !== after.meta) return 'front matter other than wording changed';
    // inventory() reads only the runner named in the workflow. Also find articles
    // read through an imported module or whose name its key pattern cannot match.
    const {status} = spawnSync('git', ['grep', '-q', '-F', '-e', key, 'HEAD', '--',
      'scripts/*.py', '.pipeline/drafts/*.py', ':!scripts/test_*'], {stdio: 'ignore'});
    if (status !== 1) return 'an example runner may read this article';
  } catch (error) {
    return `comparison failed: ${error.message.split('\n')[0]}`;
  }
}

const svgNamespace = 'http://www.w3.org/2000/svg';
const staticElements = new Set('svg title desc defs marker g path rect circle ellipse line polyline polygon text tspan'.split(' '));
const staticAttributes = new Set(('id role aria-labelledby aria-describedby viewBox width height x y x1 y1 x2 y2 ' +
  'rx ry cx cy r d points fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray ' +
  'stroke-linecap stroke-linejoin opacity text-anchor dominant-baseline font-family font-size font-weight ' +
  'refX refY markerWidth markerHeight markerUnits orient dx dy').split(' '));
const markers = new Set(['marker-start', 'marker-mid', 'marker-end']);

// A complete rule must use one selector and literal presentation values.
// No escapes, comments, functions, at-rules or unparsed suffixes.
const paint = /^(?:none|#[a-fA-F0-9]{3}(?:[a-fA-F0-9]{3})?)$/;
const styleValues = new Map([
  ['fill', paint], ['stroke', paint], ['stroke-width', /^\d+(?:\.\d+)?$/],
  ['font-weight', /^\d{1,3}$/],
  ['font', /^\d+px\s+system-ui,\s*sans-serif$/],
  ['font-family', /^ui-monospace,\s*monospace$/],
]);

class DiagramError extends Error {}

function checkDiagramStyle(css) {
  const rules = css.trim().split('}');
  if (rules.pop() !== '' || !rules.length) throw new DiagramError('Incomplete SVG style');
  for (const rule of rules) {
    const match = rule.trim().match(/^(?:text|\.[a-zA-Z][\w-]*)\s*\{([^{}]+)$/);
    if (!match) throw new DiagramError('Unsupported SVG style rule');
    const declarations = match[1].trim().split(';');
    if (declarations.pop() !== '' || !declarations.length) throw new DiagramError('Incomplete SVG style declaration');
    for (const declaration of declarations) {
      const [name, value, ...extra] = declaration.split(':').map(part => part.trim());
      if (extra.length || !value || !styleValues.get(name)?.test(value)) {
        throw new DiagramError('Unsupported SVG style property or value');
      }
    }
  }
}

function staticDiagram(file, language, allowImplicitLanguage) {
  const xml = new TextDecoder('utf-8', {fatal: true}).decode(readFileSync(file));
  if (/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(xml)) return false;
  const parser = sax.parser(true, {xmlns: true, strictEntities: true});
  const reject = () => { throw new DiagramError('Invalid or unsupported SVG markup'); };
  parser.onerror = parser.onprocessinginstruction = parser.ondoctype = parser.onsgmldeclaration = reject;
  let depth = 0;
  let rootSeen = false;
  let style;
  parser.ontext = text => { if (style !== undefined) style += text; };
  parser.oncomment = parser.onopencdata = () => {
    if (style !== undefined) throw new DiagramError('Unsupported markup in SVG style');
  };
  parser.onopentag = node => {
    if (style !== undefined) throw new DiagramError('Nested element in SVG style');
    if (node.uri !== svgNamespace || node.prefix) reject();
    if (node.local === 'style') {
      if (depth !== 1 || Object.keys(node.attributes).length) throw new DiagramError('Unsupported SVG style element');
      style = '';
    } else if (!staticElements.has(node.local)) throw new DiagramError(`Unsupported SVG element: ${node.local}`);
    if (depth === 0) {
      const box = node.attributes.viewBox?.value.trim().split(/[\s,]+/).map(Number);
      if (rootSeen || node.local !== 'svg' || (!allowImplicitLanguage && !node.attributes['xml:lang'] && !node.attributes.lang) ||
          box?.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) reject();
      rootSeen = true;
    }
    depth++;
    for (const {name, value, uri} of Object.values(node.attributes)) {
      if (name === 'xmlns' && value === svgNamespace) continue;
      if ((name === 'xml:lang' || name === 'lang') && value === language) continue;
      if (!uri && markers.has(name) && /^url\(#[\w-]+\)$/.test(value)) continue;
      if (!uri && name === 'class' && /^[a-zA-Z][\w-]*$/.test(value)) continue;
      if (!uri && node.local === 'g' && name === 'transform' && /^translate\(-?\d+ +-?\d+\)$/.test(value)) continue;
      if (uri || !staticAttributes.has(name) || /[()\\]/.test(value)) {
        throw new DiagramError(`Unsupported SVG attribute or value: ${name}`);
      }
    }
  };
  parser.onclosetag = name => {
    if (name === 'style') {
      checkDiagramStyle(style);
      style = undefined;
    }
    depth--;
  };
  parser.write(xml).close();
  return rootSeen;
}

function newArticleDiagramOwner(file, articles, snippets) {
  const language = file.match(diagramPath)?.[1];
  if (!language) return {problem: 'Unknown diagram language'};
  const owners = [...articles].filter(([path, body]) => path.startsWith(`src/content/posts/${language}/`) &&
    body.split(/\r?\n/).some(line => imageLine(line, diagramImage)?.path === file));
  if (owners.length !== 1) return {problem: 'Expected one matching article image in this language'};
  try {
    // With a reviewed example, the unique owner and locale suffix identify
    // the language. Explicit lang and xml:lang values are still checked on every node.
    const key = owners[0][0].split('/').at(-1).slice(0, -3);
    // Count references in the checked tree, including sources outside the changed post.
    const refs = execFileSync('git', ['grep', '-l', '-z', '-F', '-e', file.split('/').at(-1), 'HEAD'],
      {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
    if (refs !== `HEAD:${owners[0][0]}\0`) return {problem: 'Diagram referenced outside its article'};
    if (!staticDiagram(file, language, Boolean(snippets.get(key)))) return {problem: 'Invalid SVG document'};
    return {owner: owners[0][0]};
  } catch (error) {
    return {problem: error instanceof DiagramError ? error.message : 'Could not verify diagram or references'};
  }
}

function newArticleScreenshots(files, articles) {
  try {
    const source = new Map([...articles.keys()].map(path => [path, readFileSync(path, 'utf8')]));
    const tracked = execFileSync('git', ['ls-tree', '-r', '--name-only', '-z', 'HEAD'], {encoding: 'utf8'}).split('\0');
    for (const file of files) {
      const name = file.split('/').at(-1);
      const paths = tracked.filter(path => path.split('/').at(-1).toLowerCase() === name);
      if (paths.length !== 1 || paths[0] !== file || statSync(file).size > 8 * 1024 * 1024) return false;
      // Look for URL encoding and numeric HTML entities as well as literal
      // filenames, including in front matter and outside the changed posts.
      const pattern = [...name].map(char => {
        const code = char.charCodeAt(0);
        const hex = code.toString(16);
        const literal = char === '.' ? '[.]|&period;|\\\\[.]' : char === '-' ? '-|\\\\-' : char;
        return `(${literal}|%${hex}|&#0*${code};?|&#x0*${hex};?)`;
      }).join('');
      const refs = execFileSync('git', ['grep', '-l', '-z', '-i', '-E', '-e', pattern, 'HEAD'],
        {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).split('\0').filter(Boolean);
      const mention = new RegExp(pattern, 'gi');
      for (const ref of refs) {
        const raw = source.get(ref.slice('HEAD:'.length));
        if (!raw || [...raw.matchAll(mention)].length !== 1 ||
            !raw.split(/\r?\n/).some(line => imageLine(line, screenshotImage)?.path === file)) return false;
        const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
        const direct = markdownToMdast(body).children.some(block => {
          if (block.type !== 'paragraph' || block.children.length !== 1) return false;
          const [image] = block.children;
          return image.type === 'image' && image.url === `/${file}` && image.alt?.trim();
        });
        if (!direct) return false;
      }
    }
    // Use Astro's lockfile-pinned image decoder. Reading only IHDR would admit
    // a truncated or mislabeled screenshot. An unavailable decoder fails closed.
    execFileSync(process.execPath, ['--input-type=module', '-e', `
      import sharp from 'sharp';
      for (const file of process.argv.slice(1)) {
        const image = sharp(file, {failOn: 'warning', limitInputPixels: 16_000_000});
        const metadata = await image.metadata();
        if (metadata.format !== 'png' || metadata.pages > 1) process.exit(1);
        await image.raw().toBuffer();
      }
    `, ...files.map(file => resolve(file))], {cwd: fileURLToPath(new URL('..', import.meta.url)),
      stdio: 'ignore', timeout: 10_000});
    return true;
  } catch {
    return false;
  }
}

export function plan(changes, checks = inventory(), base) {
  const siteOnly = new Set(JSON.parse(readFileSync('content/ci/site-only-files.json', 'utf8')));
  const all = steps.map(step => step.id).filter(id => id?.startsWith('runtime_') || id?.startsWith('example_') || id === 'boot_gradle');
  const full = reason => ({steps: all, previews: true, newsPreview: true, full: true, reason});
  if (!changes?.length) return full('No reliable content diff; run the complete suite');
  const addedDiagrams = new Set(changes.filter(({file, status, mode}) =>
    status === 'A' && mode === '100644' && diagramPath.test(file) && !siteOnly.has(file)).map(({file}) => file));
  const newArticles = new Map();
  const newDiagrams = [];
  const newScreenshots = [];
  const reviewFiles = [];
  const snippets = new Map();
  const layouts = new Map();
  const localizedAdditions = new Set();
  for (const {file, status} of changes) {
    const article = file.match(articlePath);
    if (status === 'A' && article && translationLanguages.includes(article[1])) localizedAdditions.add(article[2]);
  }
  const localizedTopics = new Set();
  const wordingEdits = [];
  const registryChanged = changes.some(({file}) => file === 'content/ci/site-only-files.json');
  const selected = new Set();
  let previews = false;
  let newsPreview = false;
  for (const {file, status, mode} of changes) {
    if (!['A', 'M'].includes(status) || mode !== '100644') return full(`Removal, move or non-regular change: ${file}`);
    if (file === 'content/ci/site-only-files.json') continue;
    if (/^(?:\.github\/|scripts\/|package(?:-lock)?\.json$|\.nvmrc$|astro\.config|tsconfig|src\/content\.config)/.test(file)) return full(`Shared validation or schema changed: ${file}`);
    const article = file.match(articlePath);
    const draft = file.match(/^\.pipeline\/drafts\/([^/]+)\//);
    if (file.startsWith('src/content/posts/') && (!article || !languages.includes(article[1]))) {
      return full(`Unrecognized post path: ${file}`);
    }
    const review = file.match(/^\.pipeline\/content-reviews\/(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\.json$/);
    if (review && status === 'A') {
      reviewFiles.push([file, review[1]]);
      continue;
    }
    if (article || draft) {
      const key = article ? article[2] : draft[1];
      const matches = checks.filter(check => check.keys.has(key));
      const dailyDigest = /^src\/content\/posts\/(?:ko|en)\/digest-\d{4}-\d{2}-\d{2}\.md$/.test(file);
      const localizedEdition = article && translationLanguages.includes(article[1]);
      const examples = [];
      const layout = [];
      const prose = article && !matches.length && auditedProse(file, key, article[1],
        status === 'A' ? addedDiagrams : undefined, examples, layout, localizedAdditions.has(key));
      // Site-only articles and daily digests have their own rule below.
      if (status === 'M' && article && !matches.length && !dailyDigest && !siteOnly.has(file)) {
        // Source editions without any code could already change their other front matter.
        const anyMeta = Boolean(prose) && !localizedEdition;
        const problem = registryChanged ? 'the site-only registry changed too' : beyondWording(file, key, base, anyMeta);
        if (problem) return full(`${localizedEdition ? `Unverified localized edition: ${file}` : `No registered runtime for ${key}`} (${problem})`);
        wordingEdits.push(file);
        continue;
      }
      if (localizedEdition && !matches.length && !prose) {
        return full(`Unverified localized edition: ${file}`);
      }
      if (!matches.length && !dailyDigest && !siteOnly.has(file) && !prose) {
        return full(`No registered runtime for ${key}`);
      }
      if (status === 'A' && prose) {
        newArticles.set(file, prose);
        if (localizedEdition) localizedTopics.add(key);
        // A bilingual post with only display blocks has no example to align.
        if (localizedAdditions.has(key) || examples.length) {
          const order = layout.join('\n');
          if (layouts.has(key) && layouts.get(key) !== order) return full(`Different code block layout across editions: ${key}`);
          layouts.set(key, order);
        }
        const signature = examples.length ? JSON.stringify(examples) : null;
        if (snippets.has(key) && snippets.get(key) !== signature) return full(`Different examples across editions: ${key}`);
        snippets.set(key, signature);
      }
      if (localizedEdition && matches.length) previews = newsPreview = true;
      for (const check of matches) for (const id of [check.id, ...check.dependencies]) selected.add(id);
      continue;
    }
    if (file.startsWith('.pipeline/technical-translations/')) { previews = true; continue; }
    if (/^(?:\.pipeline\/translations\/|src\/(?:content|layouts|components|lib|pages)\/)/.test(file)) {
      previews = newsPreview = true;
      continue;
    }
    if (/^assets\//.test(file)) {
      const matches = checks.filter(check => check.source.includes(file.split('/').at(-1)));
      if (!matches.length && !siteOnly.has(file)) {
        if (status === 'A' && diagramPath.test(file)) newDiagrams.push(file);
        else if (status === 'A' && screenshotPath.test(file)) newScreenshots.push(file);
        else return full(`Shared or unregistered asset changed: ${file}`);
      }
      for (const check of matches) for (const id of [check.id, ...check.dependencies]) selected.add(id);
      continue;
    }
    return full(`Unclassified change: ${file}`);
  }
  const illustrated = new Set();
  for (const file of newDiagrams) {
    const {owner, problem} = newArticleDiagramOwner(file, newArticles, snippets);
    if (!owner) return full(`Shared or unregistered asset changed: ${file} (${problem})`);
    illustrated.add(owner);
  }
  for (const key of localizedTopics) {
    const editions = languages.map(lang => `src/content/posts/${lang}/${key}.md`);
    if (!editions.slice(0, baseLanguages.length).every(file => newArticles.has(file)) ||
        editions.some(file => newArticles.has(file) && !illustrated.has(file))) {
      return full(`Missing source edition or localized diagram: ${key}`);
    }
  }
  // An added edition must match the published ones, which only new articles are compared for.
  const added = [...newArticles.keys()].map(file => file.match(articlePath)[2]);
  const extended = wordingEdits.find(file => added.includes(file.match(articlePath)[2]));
  if (extended) return full(`Edition added next to a wording edit: ${extended}`);
  for (const [file, key] of reviewFiles) {
    try {
      if (localizedTopics.has(key) && JSON.parse(readFileSync(file, 'utf8')).article === key) continue;
    } catch { /* An unreadable record cannot be associated with this topic. */ }
    return full(`Unassociated article review record: ${file}`);
  }
  if (newScreenshots.length) {
    const topics = new Set([...newArticles.keys()].map(file => file.match(articlePath)[2]));
    const scoped = new Set([...newArticles.keys(), ...newDiagrams, ...newScreenshots, ...reviewFiles.map(([file]) => file)]);
    const [topic] = topics;
    if (topics.size !== 1 || changes.some(({file}) => !scoped.has(file)) ||
        newScreenshots.some(file => !file.startsWith(`assets/img/architecture/${topic}-`)) ||
        !newArticleScreenshots(newScreenshots, newArticles)) {
      return full('PNG additions could not be confined to a single new article and its editions');
    }
  }
  const staticExamples = [...snippets].filter(([, code]) => code !== null).map(([key]) => key);
  return {steps: [...selected], previews, newsPreview, full: false, staticExamples, wordingEdits,
    reason: 'Only affected example runtimes; all site checks remain enabled'};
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

export function planSince(base, checks = inventory()) {
  let changes;
  if (/^[a-f0-9]{40}$/.test(base || '') && !/^0+$/.test(base)) {
    try {
      try { execFileSync('git', ['cat-file', '-e', `${base}^{commit}`], {stdio: 'ignore'}); }
      catch { execFileSync('git', ['fetch', '--no-tags', '--depth=1', 'origin', base], {stdio: 'ignore'}); }
      changes = changesSince(base);
    } catch { /* An incomplete diff must select the complete suite. */ }
  }
  return plan(changes, checks, base);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = process.env.CI_BASE;
  const checks = inventory();
  const result = planSince(base, checks);
  console.log(JSON.stringify(result, null, 2));
  const selected = checks.filter(({id}) => result.steps.includes(id)).length;
  console.log(`Example checks: ${selected} selected, ${checks.length - selected} skipped of ${checks.length}. ${result.reason}`);
  if (result.wordingEdits?.length) console.log(`Code blocks, raw HTML and other example inputs match ${base}:\n  ${result.wordingEdits.join('\n  ')}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,
    `steps=${JSON.stringify(result.steps)}\npreviews=${result.previews}\nnews_preview=${result.newsPreview}\n`);
}
