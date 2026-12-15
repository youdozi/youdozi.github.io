#!/usr/bin/env node
import {normalizeCalendarDates} from './translation-dates.mjs';
/** Validate private technical translation manuscripts; never publish or create routes. */
import {readFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parse} from 'yaml';
import sax from 'sax';
import policy from '../src/lib/locales.json' with {type:'json'};

const root=resolve(import.meta.dirname,'..');
const defaultManifest='.pipeline/technical-translations/batch-050/manifest.json';
const sha=value=>createHash('sha256').update(value).digest('hex');
const fail=message=>{throw new Error(message);};
const same=(a,b,message)=>{if(JSON.stringify(a)!==JSON.stringify(b))fail(message);};
function article(raw){
  const match=/^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
  if(!match)fail('Missing Markdown frontmatter');
  return {meta:parse(match[1]),body:match[2]};
}
function code(body){return [...body.matchAll(/^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm)].map(m=>[m[1],m[2]]);}
function prose(body){return body.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm,'');}
function inline(body){return [...prose(body).matchAll(/`([^`\n]+)`/g)].map(m=>m[1]).sort();}
function links(body){return [...prose(body).matchAll(/(?<!!)\[[^\]\n]*\]\(([^)]+)\)/g)].map(m=>m[1]);}
function numbers(body){
  // Ignore link paths, image alt (a duplicate caption), code and localized digit grouping.
  const unformatted=prose(body).replace(/!\[[^\]\n]*\]\([^)]+\)/g,'').replace(/\]\([^)]+\)/g,']')
    .replace(/`[^`\n]+`/g,'');
  const visible=normalizeCalendarDates(unformatted).replace(/(\d)[,.\u00a0\u202f](?=\d{3}(?:\D|$))/g,'$1');
  return visible.match(/\d+/g)??[];
}
function shape(body){return prose(body).trim().split(/\n\n+/).map(block=>block.startsWith('## ')?'heading':block.startsWith('![')?'image':block.startsWith('| ')?'table':'paragraph');}
const escape=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function compareManuscript(sourceRaw,draftRaw,diagram,key,language,options={}){
  const source=article(sourceRaw),draft=article(draftRaw),m=draft.meta;
  if(m.state!=='draft'||m.language!==language||m.translationKey!==key||!m.title?.trim()||!m.description?.trim())fail('Invalid draft identity or localized metadata');
  if(['publishedAt','updatedAt','approval','reviewedAt','reviewStatus'].some(k=>k in m))fail('Private draft must not claim publication or inherited review');
  if(source.meta.translationKey!==key||source.meta.language!=='en'||source.meta.kind!=='post'||source.meta.reviewStatus==='example')fail('Expected eligible English technical source');
  // The rollback kit offer is scoped to the original English and Korean editions.
  if(key==='2026-11-29-spring-postgres-rollback'){
    source.body=source.body.replace(/\n\nI sell the rollback kit for US\$15\.[^\n]*\]\(https:\/\/dozi3\.gumroad\.com\/l\/cldhfl\?[^\n)]*utm_content=spring-postgres-rollback-en\)\n$/,'\n');
  }
  const sourceCode=code(source.body),draftCode=code(draft.body);
  const promptFences=options.formatVersion>=2 ? ({
    '2026-10-31-ai-agent-refactoring':[0,4,5],
    '2026-10-31-ai-agent-operations':[2],
    '2026-11-02-ai-assisted-tdd':[0,7,11,12],
    ...(options.formatVersion===3?{
      '2026-11-12-orca-worktree-guide':[8],
      '2026-11-12-t3-code-workflow':[5],
      '2026-11-15-pickle-ai-guide':[0,1,2],
      '2026-11-16-aside-browser-introduction':[0],
      '2026-11-17-aside-browser-guide':[0,4,5],
      '2026-11-23-claude-mythos-defensive-review':[0],
      '2026-11-26-ai-powerpoint-guide':[1,2,3],
    }:{}),
  }[key]??[]) : [];
  same(sourceCode.length,draftCode.length,'Executable code changed during translation');
  sourceCode.forEach((block,index)=>{
    if(!promptFences.includes(index)){same(block,draftCode[index],'Executable code changed during translation');return;}
    const translated=draftCode[index];
    if(block[0]!=='text'||translated[0]!=='text'||!translated[1].trim())fail('Localized prompt missing');
    same(numbers(block[1]),numbers(translated[1]),'Prompt numeric values changed');
    const tokens=key==='2026-11-26-ai-powerpoint-guide'
      ? ['PowerPoint','deployment-check-pilot.pptx','PPTX']
      : key==='2026-11-23-claude-mythos-defensive-review'
      ? []
      : key==='2026-11-15-pickle-ai-guide'
      ? ['Pickle']
      : key==='2026-11-16-aside-browser-introduction'
      ? []
      : key==='2026-11-17-aside-browser-guide'
      ? ['report.csv','UTF-8','topic','summary','source_url','tasks','automation','devices']
      : key==='2026-11-12-orca-worktree-guide'
      ? ['shipping.mjs','shipping.test.mjs','package.json','index.html','RangeError','npm test']
      : key==='2026-11-12-t3-code-workflow'
      ? ['retry-after.mjs','retry-after.test.mjs','retryAfterMs(header)','Number.isSafeInteger','null','HTTP-date','package.json','npm test']
      : key==='2026-11-02-ai-assisted-tdd'
      ? ['StockPolicy.remaining(int stock, int requested)','StockPolicy.java','reservesPartOfStock','expected=7','actual=10']
      : ['ShippingRefactorDemo.java','before()','after()','main()','FREE_THRESHOLD',
      'javac --release 21 ShippingRefactorDemo.java','java ShippingRefactorDemo','git diff --check'];
    for(const token of tokens)same(block[1].split(token).length,translated[1].split(token).length,'Prompt identifier or command changed');
  });
  same(inline(source.body),inline(draft.body),'Inline code changed or omitted');
  const sourceLinks=links(source.body),draftLinks=links(draft.body);
  same(sourceLinks.length,draftLinks.length,'Source links changed, reordered or omitted');
  sourceLinks.forEach((link,index)=>{
    if (['2026-12-15-llmfit-local-model-selection', '2026-12-15-magnitude-moe-inference'].includes(key)
      && ['/en/posts/2026-11-05-local-llm-at-home/', '/en/posts/2026-12-15-llmfit-local-model-selection/', '/en/posts/2026-12-15-magnitude-moe-inference/'].includes(link)
      && draftLinks[index] === link.replace('/en/posts/', `/${language}/posts/`)) return;
    const localized=key==='2026-11-23-mac-for-ai-agents' && link==='https://youdozi.github.io/en/posts/2026-11-23-macbook-personal-server/'
      ? `https://youdozi.github.io/${language}/posts/2026-11-23-macbook-personal-server/` : link;
    if(language==='hi' && [
      '/en/posts/2026-04-07-jekyll-github-actions-content-pipeline/',
      '/en/posts/2026-04-07-jekyll-quality-gates-proof-html-bundler-audit/',
      '/ko/posts/2026-04-07-ruby-rbenv-jekyll-build-troubleshooting/',
      '/en/posts/2023-09-07-springboot-initializer/',
      '/en/posts/2023-09-08-springboot3-migration/',
      '/en/posts/2023-09-09-springboot3-querydsl/',
      '/en/posts/2023-09-19-springboot-test-webclient/',
      '/en/posts/2026-10-30-webclient-timeout-retry/',
      '/en/posts/2023-09-10-springboot-intellij-import/',
      '/en/posts/2023-09-15-springboot-intellij-lombok/',
      '/en/posts/2023-09-20-jdk-21-release/',
      '/en/posts/2023-09-23-jdk-21-string-templates/',
      '/en/posts/2023-10-10-temurin-jdk21-delay/',
      '/en/posts/2023-09-20-linux-shellscript-function-error/',
      '/en/posts/2023-10-27-springbatch5-migration/',
      '/en/posts/2023-11-17-linux-shellscript-version-compare/',
      '/en/posts/2026-04-07-ruby-rbenv-jekyll-build-troubleshooting/',
      '/en/posts/2026-10-27-jenkins-home-backup-restore/',
      '/en/posts/2021-08-06-search-github/',
      '/en/posts/2021-07-19-new-id/',
      '/en/posts/2021-07-22-dot-product/',
      '/en/posts/2021-07-23-number-word/',
      '/en/posts/2021-08-17-cache/',
      '/en/categories/coding-test/',
      '/en/categories/springboot/',
      '/en/posts/2021-07-22-plus-minus/',
      '/en/posts/2021-07-23-unsuccessful-runner/',
      '/en/posts/2021-07-29-ponkemon/',
      '/en/posts/2021-07-27-parse-yaml/',
      '/en/posts/2023-09-23-linux-shellscript-github-latest/',
      '/en/posts/2026-10-30-verify-sha256-download/',
      '/ko/posts/2026-11-17-aside-browser-guide/',
      '/en/posts/2026-10-30-node2shell-brotli-runtime-patching/',
      '/en/posts/2026-10-31-ai-agent-operations/',
      '/ko/posts/2026-10-31-ai-agent-refactoring/',
      '/ko/posts/2026-10-31-failure-fallback/',
      '/ko/posts/2026-11-13-pickle-ai-security/',
      'https://youdozi.github.io/en/posts/2026-11-22-spring-boot-4-2-restclient-traceparent/',
      '/ko/posts/2026-11-12-t3-code-workflow/',
      '/ko/posts/2026-11-12-orca-worktree-guide/',
      '/ko/posts/2026-11-15-orca-herdr-comparison/',
      '/ko/posts/2026-11-19-website-building-agent-skills/',
      '/en/posts/2026-11-22-commerce-system-design-last-unit-of-stock/',
      'https://youdozi.github.io/ko/posts/2026-11-26-astro-clean-checkout/',
    ].includes(link) && draftLinks[index]===link.replace(/\/(en|ko)\/(posts|categories)\//,'/hi/$2/'))return;
    const englishTarget=link.startsWith('../')?new URL(link,`https://youdozi.github.io/en/posts/${source.meta.routeSlug}/`).pathname:link;
    if(draftLinks[index]!==link&&draftLinks[index]!==localized&&draftLinks[index]!==englishTarget)fail('Source links changed, reordered or omitted');
  });
  same(numbers(source.body),numbers(draft.body),'Numeric values changed or omitted');
  same(shape(source.body),shape(draft.body),'Source paragraph, heading or table structure changed');
  const rows=body=>body.split('\n').filter(line=>line.startsWith('|')).map(line=>line.replace(/`[^`]+`/g,m=>m.replaceAll('|','\u0000')).split('|').slice(1,-1).map(cell=>cell.trim().replaceAll('\u0000','|')));
  const sourceRows=rows(source.body),draftRows=rows(draft.body);
  same(sourceRows.map(row=>row.length),draftRows.map(row=>row.length),'Table structure changed or omitted');
  sourceRows.forEach((row,i)=>row.forEach((cell,j)=>{
    const translated=draftRows[i][j];
    same(inline(cell),inline(translated),'Table code changed or omitted');
    same(numbers(cell),numbers(translated),'Table numbers changed or omitted');
    if(/^(?:true|false|[-+]?\d[\d, .]*|`[^`]+`)$/.test(cell)&&cell!==translated)fail('Table values changed or omitted');
  }));
  const images=[...draft.body.matchAll(/!\[([^\]\n]+)\]\(([^)]+)\)/g)];
  if(options.formatVersion>=2){
    const sourceImages=[...source.body.matchAll(/!\[([^\]\n]+)\]\(([^)]+)\)/g)];
    const extras=options.additionalVisuals??[];
    const expected=sourceImages.map(image=>{
      if(image[2]===(options.mainVisual ? "/"+options.mainVisual.path : `/assets/diagrams/${key}-en.svg`))return `${key}.svg`;
      const visual=extras.find(v=>'/'+v.source.path===image[2]);
      if(!visual)fail('Unmapped source image');
      return `${key}-architecture.svg`;
    });
    same(images.map(image=>image[2]),expected,'Localized image order or coverage changed');
    if(images.filter(image=>image[2]===`${key}.svg`).length!==1||images.some(image=>!image[1].trim()))fail('Localized flow or alt missing');
  }else if(images.length!==1||images[0][1]!==diagram.description||images[0][2]!==`${key}.svg`||!draft.body.includes(`\n\n${diagram.description}\n\n`))fail('Localized diagram, alt or adjacent caption missing');
  return {source,draft};
}

export function compareSupplementarySVG(originalSVG,translatedSVG,language){
  const textTags=svg=>[...svg.matchAll(/<text\b([^>]*)>/g)].map(m=>m[1]);
  const sourceTags=textTags(originalSVG),translatedTags=textTags(translatedSVG);
  same(sourceTags.length,translatedTags.length,'Supplementary SVG text count changed');
  translatedTags.forEach((tag,i)=>{
    const size=Number(/font-size="([0-9.]+)"/.exec(tag)?.[1]);
    const original=Number(/font-size="([0-9.]+)"/.exec(sourceTags[i])?.[1]);
    if(!Number.isFinite(size)||size<Math.min(18,original)||size>original)fail('Unreadable supplementary SVG font size');
  });
  // Only localized strings, language and reduced text font sizes may differ.
  const geometry=s=>s.trim().replace(/xml:lang="[^"]+"/,'xml:lang="LANG"')
    .replace(/(<text\b[^>]*?)font-size="[0-9.]+"/g,'$1font-size="SIZE"')
    .replace(/(<(?:text|title|desc)\b[^>]*>)[\s\S]*?(<\/(?:text|title|desc)>)/g,'$1$2');
  same(geometry(originalSVG),geometry(translatedSVG),'Supplementary SVG geometry changed');
  if(!translatedSVG.includes(`xml:lang="${language}"`)||/<(?:script|image|foreignObject)\b|\b(?:href|onload)=/i.test(translatedSVG))fail('Invalid supplementary SVG');
  if([...translatedSVG.matchAll(/<(?:text|title|desc)\b[^>]*>(.*?)<\//g)].some(m=>!m[1].trim()))fail('Empty supplementary SVG text');
}

/** Keep an existing hand-drawn diagram's paths and boxes while localizing its text. */
export function compareLocalizedSVG(originalSVG,translatedSVG,language){
  function validXML(svg){
    if(/<!DOCTYPE|<!ENTITY/i.test(svg))fail('SVG declarations are not permitted');
    const forbidden=/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u;
    const characters=value=>{if(forbidden.test(value))fail('Invalid SVG XML');};
    characters(svg);
    const parser=sax.parser(true,{xmlns:true,strictEntities:true});
    let root;
    parser.onopentag=node=>{if(!root)root=node;};
    parser.ontext=characters;
    parser.onattribute=attribute=>characters(attribute.value);
    try{parser.write(svg).close();}catch{fail('Invalid SVG XML');}
    if(root?.local!=='svg'||root.uri!=='http://www.w3.org/2000/svg')fail('Invalid SVG root');
  }
  validXML(originalSVG);validXML(translatedSVG);
  const labels=/<(?:text|tspan|title|desc)\b[^>]*>([^<]*)(?=<)/g;
  const strings=svg=>[...svg.matchAll(labels)].map(m=>Boolean(m[1].trim()));
  const originalText=strings(originalSVG),localizedText=strings(translatedSVG);
  const sourceLanguage=/<svg\b[^>]*\bxml:lang="([^"]+)"/.exec(originalSVG)?.[1];
  const localizedLanguage=/<svg\b[^>]*\bxml:lang="([^"]+)"/.exec(translatedSVG)?.[1];
  if((sourceLanguage&&sourceLanguage!=='en')||localizedLanguage!==language)fail('Invalid SVG language');
  if(!originalText.some(Boolean))fail('Missing source SVG text');
  same(originalText,localizedText,'Localized SVG text count changed');
  if(/<(?:script|image|foreignObject)\b|\b(?:href|onload)=/i.test(translatedSVG))fail('Invalid or externally dependent SVG');
  const textTags=svg=>[...svg.matchAll(/<(?:text|tspan)\b[^>]*>/g)].map(m=>m[0]);
  const sourceTags=textTags(originalSVG),localizedTags=textTags(translatedSVG);
  const textValues=[...translatedSVG.matchAll(/<(?:text|tspan)\b[^>]*>([^<]*)(?=<)/g)].map(m=>m[1]);
  const viewport=Number(/\bviewBox="[\d.\-]+[ ,]+[\d.\-]+[ ,]+([\d.]+)[ ,]+[\d.]+"/.exec(translatedSVG)?.[1]);
  if(sourceTags.length!==localizedTags.length)fail('Localized SVG text count changed');
  localizedTags.forEach((tag,i)=>{
    const font=/\bfont-size="([^"]+)"/.exec(tag),original=/\bfont-size="([^"]+)"/.exec(sourceTags[i]);
    if(font&&(!Number.isFinite(Number(font[1]))||Number(font[1])<11||Number(font[1])>Number(original?.[1]??24)))fail('Unreadable localized SVG font size');
    const length=/\btextLength="([^"]+)"/.exec(tag),adjust=/\blengthAdjust="([^"]+)"/.exec(tag);
    const characters=Array.from((textValues[i]??'').replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi,'X')).filter(c=>!(/\s/u).test(c)).length;
    if(length&&(!Number.isFinite(Number(length[1]))||Number(length[1])<Math.max(12,3*characters)||(Number.isFinite(viewport)&&Number(length[1])>viewport))||adjust&&!['spacing','spacingAndGlyphs'].includes(adjust[1]))fail('Invalid localized SVG text fitting');
  });
  const geometry=svg=>svg.trim().replace(/(<svg\b[^>]*?)\s+xml:lang="[^"]+"/,'$1')
    .replace(/<(?:text|tspan)\b[^>]*>/g,tag=>tag.replace(/\s+(?:font-size|textLength|lengthAdjust)="[^"]*"/g,''))
    .replace(/\s+\/>/g,'/>')
    .replace(/(<(?:text|tspan|title|desc)\b[^>]*>)[^<]*(?=<)/g,'$1');
  same(geometry(originalSVG),geometry(translatedSVG),'Localized SVG geometry changed');
}

// Only the approved defensive Hindi batches compare excerpts of the pinned source.
function defensiveSource(sourceRaw, row, manifestPath) {
  if (!row.defensiveBodyLines) return sourceRaw;
  if (row.language !== 'hi' || !/^\.pipeline\/technical-translations\/batch-15[12][12]\/manifest\.json$/.test(manifestPath)) {
    fail('Unexpected defensive excerpt');
  }
  const {body} = article(sourceRaw);
  const lines = body.split('\n');
  let previousEnd = 0;
  if (!Array.isArray(row.defensiveBodyLines) || !row.defensiveBodyLines.length) fail('Missing defensive excerpt');
  const unlinkedAdvisories = new Set([
    'https://ubuntu.com/security/CVE-2026-46300',
    'https://docs.gitlab.com/releases/patches/patch-release-gitlab-19-5-1-released/',
    'https://nodejs.org/en/blog/vulnerability/october-2026-security-releases',
    'https://www.php.net/archive/2026.php',
    'https://my.f5.com/s/article/K000164058',
    'https://cert.europa.eu/publications/security-advisories/2026-022',
    'https://access.redhat.com/security/vulnerabilities/RHSB-2026-019',
  ]);
  const excerpts = row.defensiveBodyLines.map(([start, end]) => {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start <= previousEnd || end < start || end > lines.length) {
      fail('Invalid defensive excerpt range');
    }
    previousEnd = end;
    const excerpt = lines.slice(start - 1, end).join('\n');
    if (!excerpt.trim() || excerpt.includes('```') || lines.slice(0, start - 1).filter(line => line.startsWith('```')).length % 2) {
      fail('Expected prose in defensive excerpt');
    }
    return excerpt.replace(/(?<!!)\[([^\]\n]+)\]\(([^)]+)\)/g, (link, label, url) =>
      unlinkedAdvisories.has(url) ? label : link);
  });
  return sourceRaw.slice(0, sourceRaw.length - body.length) + excerpts.join('\n\n');
}

async function readDeclaredFile(base,path){
  const file=await realpath(resolve(base,path));
  if(relative(base,file)!==path)fail('Pinned file escapes its declared path');
  return readFile(file,'utf8');
}

export async function readPinnedEnglishSource(base,record){
  if(!/^src\/content\/posts\/en\/\d{4}-\d{2}-\d{2}-[a-z0-9.-]+\.md$/.test(record?.path)
      ||!/^[a-f0-9]{64}$/.test(record.sha256))fail('Invalid pinned English source');
  base=await realpath(base);
  const current=await readDeclaredFile(base,record.path);
  if(sha(current)===record.sha256)return current;
  // Existing translations retain the English revision named by their approval.
  const snapshotPath=`.pipeline/technical-translations/source-revisions/${record.sha256}.md`;
  try{
    const snapshot=await readDeclaredFile(base,snapshotPath);
    if(sha(snapshot)===record.sha256)return snapshot;
  }catch(error){if(error.code!=='ENOENT')throw error;}
  fail(`Pinned file changed: ${record.path}`);
}

export async function inspectTechnicalTranslations(base=root,manifestPath=defaultManifest){
  const canonicalBase=await realpath(base);
  async function pinned(record,prefix){
    if(!record||!record.path?.startsWith(prefix)||!(/^[a-f0-9]{64}$/).test(record.sha256))fail('Invalid pinned file');
    const raw=await readDeclaredFile(canonicalBase,record.path);
    if(sha(raw)!==record.sha256)fail(`Pinned file changed: ${record.path}`);
    return raw;
  }
  if(!manifestPath.startsWith('.pipeline/technical-translations/'))fail('Expected private technical manifest');
  const manifestFile=await realpath(resolve(canonicalBase,manifestPath));
  if(relative(canonicalBase,manifestFile)!==manifestPath)fail('Manifest escapes private path');
  const manifest=JSON.parse(await readFile(manifestFile,'utf8'));
  if(manifest.formatVersion!==undefined&&![2,3].includes(manifest.formatVersion))fail('Unknown technical manuscript format');
  if(manifest.schemaVersion!==1||manifest.state!=='awaiting-publication-approval'||manifest.approval!==null||!manifest.editions?.length)fail('Expected unapproved translation manifest');
  if(!Array.isArray(manifest.languages)||!manifest.languages.length||new Set(manifest.languages).size!==manifest.languages.length||manifest.languages.some(language=>!policy.translationLanguages.includes(language)))fail('Invalid target languages');
  const seen=new Set(),byTopic=new Map();
  const prefix=relative(canonicalBase,dirname(manifestFile))+'/';
  for(const row of manifest.editions){
    const {language,translationKey:key}=row;
    if(!manifest.languages.includes(language)||!/^\d{4}-\d{2}-\d{2}-[a-z0-9.-]+$/.test(key)||row.key!==`${language}-${key}`||seen.has(row.key))fail('Duplicate or invalid translation key');
    seen.add(row.key);byTopic.set(key,[...(byTopic.get(key)??[]),language]);
    if(row.source?.path!==`src/content/posts/en/${key}.md`)fail('Wrong English source');
    const sourceRaw=defensiveSource(await readPinnedEnglishSource(canonicalBase,row.source),row,manifestPath);
    const draftRaw=await pinned(row.draft,prefix),svg=await pinned(row.diagram,prefix);
    if(manifest.formatVersion===3){
      if(row.draft.path!==`${prefix}${language}/${key}.md`||row.diagram.path!==`${prefix}${language}/${key}.svg`)fail('Noncanonical draft asset path');
      if(!/^assets\/img\/architecture\/[a-z0-9-]+-en\.svg$/.test(row.mainVisual?.path??''))fail('Invalid primary visual identity');
      const mainSVG=await pinned(row.mainVisual,'assets/img/architecture/');
      compareLocalizedSVG(mainSVG,svg,language);
      const extras=row.additionalVisuals??[];
      if(!Array.isArray(extras)||extras.length>1)fail('Invalid additional visual plan');
      for(const visual of extras){
        if(!/^assets\/img\/architecture\/[a-z0-9-]+-en\.svg$/.test(visual.source.path)||visual.source.path===row.mainVisual.path||visual.draft.path!==`${prefix}${language}/${key}-architecture.svg`)fail('Invalid additional visual identity');
        compareLocalizedSVG(await pinned(visual.source,'assets/img/architecture/'),await pinned(visual.draft,prefix),language);
      }
      const {draft}=compareManuscript(sourceRaw,draftRaw,null,key,language,{formatVersion:3,mainVisual:row.mainVisual,additionalVisuals:extras});
      if(draft.meta.sourcePath!==row.source.path||draft.meta.sourceSha256!==row.source.sha256)fail('Draft source pin mismatch');
      continue;
    }
    const diagram=JSON.parse(await pinned(row.diagramSource,prefix));
    for(const [record,ext] of [[row.draft,'md'],[row.diagram,'svg'],[row.diagramSource,'diagram.json']]){
      if(record.path!==`${prefix}${language}/${key}.${ext}`)fail('Noncanonical draft asset path');
    }
    const original=JSON.parse(await pinned(row.sourceDiagram,'content/diagrams/')).diagrams.find(d=>d.key===key);
    if(!original||diagram.key!==key||diagram.language!==language||!diagram.title?.trim()||!diagram.description?.trim())fail('Invalid localized flow source');
    same(diagram.steps.map(s=>s.kind),original.steps.map(s=>s.kind),'Flow structure changed');
    original.steps.forEach((step,i)=>{
      const localized=diagram.steps[i];
      if(Boolean(step.branch)!==Boolean(localized.branch))fail('Flow branch was added or omitted');
      if(step.branch){
        if((step.branch.outcome??'error')!==localized.branch.outcome)fail('Flow exit outcome changed');
        for(const label of ['exit','continue'])if(typeof localized.branch[label]!=='string'||!localized.branch[label].trim()||localized.branch[label].length>12)fail('Missing or oversized branch label');
      }
    });
    if(Boolean(original.loop)!==Boolean(diagram.loop))fail('Flow loop was added or omitted');
    if(original.loop&&(original.loop.from!==diagram.loop.from||original.loop.to!==diagram.loop.to||typeof diagram.loop.label!=='string'||!diagram.loop.label.trim()))fail('Flow loop endpoints or label changed');
    if(diagram.steps.some(s=>!Array.isArray(s.lines)||s.lines.length<1||s.lines.length>3||s.lines.some(line=>typeof line!=='string'||!line.trim())))fail('Empty or invalid translated flow step');
    if(row.mainVisual){
      if(manifest.formatVersion!==2||!/^assets\/img\/architecture\/[a-z0-9-]+-en\.svg$/.test(row.mainVisual.path))fail('Invalid primary visual identity');
      const mainSVG=await pinned(row.mainVisual,'assets/img/architecture/');
      if(!mainSVG.includes('xml:lang="en"'))fail('Expected English primary visual');
    }
    const extras=row.additionalVisuals??[];
    if(!Array.isArray(extras)||extras.length>1||(extras.length&&manifest.formatVersion!==2))fail('Invalid additional visual plan');
    for(const visual of extras){
      if(!/^assets\/img\/architecture\/[a-z0-9-]+-en\.svg$/.test(visual.source.path)||visual.source.path===row.mainVisual?.path||visual.draft.path!==`${prefix}${language}/${key}-architecture.svg`)fail('Invalid additional visual identity');
      const originalSVG=await pinned(visual.source,'assets/img/architecture/');
      const translatedSVG=await pinned(visual.draft,prefix);
      compareSupplementarySVG(originalSVG,translatedSVG,language);
    }
    const {draft}=compareManuscript(sourceRaw,draftRaw,diagram,key,language,{formatVersion:manifest.formatVersion,mainVisual:row.mainVisual,additionalVisuals:extras});
    if(draft.meta.sourcePath!==row.source.path||draft.meta.sourceSha256!==row.source.sha256)fail('Draft source pin mismatch');
    const labels=[diagram.title];
    diagram.steps.forEach((step,i)=>{
      labels.push(...step.lines);
      if(step.branch){labels.push(step.branch.outcome==='complete'?'✓':'×',step.branch.exit);if(i<diagram.steps.length-1)labels.push(step.branch.continue);}
    });
    if(diagram.loop)labels.push(diagram.loop.label);
    const texts=labels.map(escape);
    const svgTexts=[...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map(m=>m[1]);
    same(svgTexts,texts,'SVG labels do not match localized diagram source');
    if(!svg.includes(`xml:lang="${language}"`)||!svg.includes(`<desc id="description">${escape(diagram.description)}</desc>`)||!svg.includes(`<title id="title">${escape(diagram.title)}</title>`)||/<(?:script|image|foreignObject)\b|\b(?:href|onload)=/i.test(svg))fail('Invalid or externally dependent diagram SVG');
    if((svg.match(/marker-end="url\(#arrow\)"/g)??[]).length!==diagram.steps.length-1+diagram.steps.filter(s=>s.branch).length+(diagram.loop?1:0))fail('SVG arrows do not match reviewed flow');
  }
  for(const languages of byTopic.values())same([...languages].sort(),[...manifest.languages].sort(),'Incomplete language group');
  return {batchId:manifest.batchId,topics:byTopic.size,preparedEditions:seen.size,byLanguage:Object.fromEntries(manifest.languages.map(l=>[l,manifest.editions.filter(r=>r.language===l).length])),manifestApprovalRecorded:false,publicFilesWritten:0};
}
export async function registeredManifests(base=root){
  const canonical=await realpath(base),path=resolve(canonical,'.pipeline/technical-translations/batches.json');
  if(await realpath(path)!==path)fail('Technical registry must not be a symlink');
  const registry=JSON.parse(await readFile(path,'utf8'));
  if(registry.schemaVersion!==1||!Array.isArray(registry.manifests)||!registry.manifests.length||new Set(registry.manifests).size!==registry.manifests.length||registry.manifests.some(p=>typeof p!=='string'||!/^\.pipeline\/technical-translations\/batch-[0-9]+\/manifest\.json$/.test(p)))fail('Invalid technical batch registry');
  return registry.manifests;
}
export async function inspectAllTechnicalTranslations(base=root,onBatch){
  const manifests=await registeredManifests(base),batches=[],seen=new Set(),topics=new Set(),ids=new Set();
  for(const path of manifests){
    const summary=await inspectTechnicalTranslations(base,path);
    const bytes=await readFile(resolve(base,path),'utf8'),manifest=JSON.parse(bytes);
    if(ids.has(manifest.batchId))fail('Duplicate technical batch ID');ids.add(manifest.batchId);
    for(const row of manifest.editions){if(seen.has(row.key))fail('Duplicate edition across technical batches');seen.add(row.key);topics.add(row.translationKey);}
    batches.push({...summary,manifest:path});
    if(onBatch)await onBatch(path,manifest,bytes);
  }
  return {batches,topics:topics.size,preparedEditions:seen.size,manifestApprovalRecorded:false,publicFilesWritten:0};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  inspectAllTechnicalTranslations().then(r=>console.log(JSON.stringify(r,null,2))).catch(error=>{console.error(error.message);process.exitCode=1;});
}
