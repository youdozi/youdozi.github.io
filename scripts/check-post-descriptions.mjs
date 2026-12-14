import {execFileSync} from 'node:child_process';
import {globSync, readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parse} from 'yaml';

const posts = 'src/content/posts';
const technicalTranslations = 'src/content/technical-translations';
const normalize = value => typeof value === 'string'
  ? value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.join(' ') ?? ''
  : '';

function frontmatter(file) {
  const source = readFileSync(file, 'utf8');
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) throw new Error(`${file}: missing Markdown frontmatter`);
  return parse(match[1]);
}

export function checkDescriptions(articles, added, overrides = {}) {
  const descriptions = new Map();
  for (const [file, data] of articles) {
    if (data.kind !== 'post' || data.reviewStatus === 'example') continue;
    const path = `/${data.language}/posts/${data.routeSlug}/`;
    const description = normalize(overrides[path] ?? data.description);
    if (!description) continue;
    const key = `${data.language}:${description}`;
    if (!descriptions.has(key)) descriptions.set(key, []);
    descriptions.get(key).push(file);
  }

  const errors = [], warnings = [];
  let checked = 0;
  for (const [file, data] of articles) {
    if (!added.has(file) || data.kind !== 'post' || data.reviewStatus === 'example') continue;
    checked++;
    const path = `/${data.language}/posts/${data.routeSlug}/`;
    const description = overrides[path] ?? data.description;
    const normalized = normalize(description);
    if (!normalize(data.description) || !normalized) {
      errors.push(`${file}: add a description that summarizes this post`);
      continue;
    }
    const title = normalize(data.title);
    if (normalized === title) errors.push(`${file}: description repeats the title`);
    const duplicates = descriptions.get(`${data.language}:${normalized}`).filter(other => other !== file);
    if (duplicates.length) errors.push(`${file}: description duplicates ${duplicates.join(', ')}`);

    const segmenter = new Intl.Segmenter(data.language, {granularity: 'word'});
    const terms = value => [...segmenter.segment(value)].filter(term => term.isWordLike)
      .map(term => normalize(term.segment)).filter(term => term.length > 1);
    const topic = terms([data.title, ...(data.tags ?? [])].join(' '));
    const words = new Set(terms(description));
    if (topic.length && !topic.some(term => words.has(term))) {
      warnings.push(`${file}: review whether the description identifies the post's specific topic`);
    }
  }
  return {checked, errors, warnings};
}

function main(base) {
  if (!base) throw new Error('Usage: node scripts/check-post-descriptions.mjs <git-base>');
  const commit = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`], {encoding: 'utf8'}).trim();
  const added = new Set(execFileSync('git', ['diff', '--name-only', '--diff-filter=A', '--find-renames', '-z',
    commit, '--', posts], {encoding: 'utf8'}).split('\0').filter(file => file.endsWith('.md')));
  if (!added.size) {
    console.log('[ok] No added post sources to check.');
    return;
  }
  const articles = globSync([`${posts}/**/*.md`, `${technicalTranslations}/**/*.md`]).sort()
    .map(file => [file, frontmatter(file)]);
  const overrides = JSON.parse(readFileSync('src/lib/page-descriptions.json', 'utf8'));
  const {checked, errors, warnings} = checkDescriptions(articles, added, overrides);
  for (const warning of warnings) console.warn('[warning]', warning);
  for (const error of errors) console.error('[error]', error);
  console.log(`Checked ${checked} new ordinary post descriptions (${errors.length} errors, ${warnings.length} review warnings).`);
  if (errors.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv[2]);
