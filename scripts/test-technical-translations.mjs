import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,copyFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname,join} from 'node:path';
import {inspectTechnicalTranslations,compareManuscript,readPinnedEnglishSource} from './check-technical-translations.mjs';
const root=resolve(import.meta.dirname,'..');
const manifestPath='.pipeline/technical-translations/batch-050/manifest.json';
const manifest=JSON.parse(await readFile(join(root,manifestPath),'utf8'));
test('rollback translations preserve technical references and leave the kit offer in the source editions',async()=>{
  const key='2026-11-29-spring-postgres-rollback';
  const batch=JSON.parse(await readFile(join(root,'.pipeline/technical-translations/batch-171/manifest.json'),'utf8'));
  const row=batch.editions.find(row=>row.language==='es'&&row.translationKey===key);
  assert.ok(row);
  const source=await readPinnedEnglishSource(root,row.source);
  const draft=await readFile(join(root,row.draft.path),'utf8');
  const options={formatVersion:3,mainVisual:{path:'assets/img/architecture/spring-postgres-rollback-en.svg'}};
  const offer=source.trimEnd().split('\n\n').at(-1);
  assert.match(offer,/dozi3\.gumroad\.com/);
  for(const lang of ['en','ko']){
    const current=await readFile(join(root,`src/content/posts/${lang}/${key}.md`),'utf8');
    assert.match(current.trimEnd().split('\n\n').at(-1),/dozi3\.gumroad\.com/);
  }
  assert.doesNotThrow(()=>compareManuscript(source,draft,null,key,'es',options));
  assert.throws(()=>compareManuscript(source,draft.replace('SELECT id, name, display_name','SELECT id, name'),null,key,'es',options),/Executable code changed/);
  assert.throws(()=>compareManuscript(source,draft+'\n'+offer+'\n',null,key,'es',options),/Source links/);
  assert.throws(()=>compareManuscript(source,draft.replace(/ \[PostgreSQL 17 COMMIT\]\([^)]+\)/,''),null,key,'es',options),/Source links/);
});
test('Mythos guide localizes its prompt while preserving executable policy code',async()=>{
  const key='2026-11-23-claude-mythos-defensive-review';
  const source=await readFile(join(root,`src/content/posts/en/${key}.md`),'utf8');
  const draft=await readFile(join(root,`.pipeline/technical-translations/batch-187/es/${key}.md`),'utf8');
  const options={formatVersion:3,mainVisual:{path:'assets/img/architecture/claude-mythos-defensive-review-en.svg'}};
  assert.doesNotThrow(()=>compareManuscript(source,draft,null,key,'es',options));
  assert.throws(()=>compareManuscript(source,draft.replace('actor.role === "REFUND_MANAGER"','actor.role !== "REFUND_MANAGER"'),null,key,'es',options),/Executable code changed/);
});
async function fixture(key='2021-07-22-dot-product'){
  const row=manifest.editions.find(r=>r.language==='es'&&r.translationKey===key);
  return {row,source:await readFile(join(root,row.source.path),'utf8'),draft:await readFile(join(root,row.draft.path),'utf8'),diagram:JSON.parse(await readFile(join(root,row.diagramSource.path),'utf8'))};
}
function check(f,draft){return compareManuscript(f.source,draft,f.diagram,f.row.translationKey,f.row.language);}
test('all twelve complete private editions retain source code, structure and links',async()=>{
  const result=await inspectTechnicalTranslations();
  assert.equal(result.topics,2);assert.equal(result.preparedEditions,12);assert.equal(result.manifestApprovalRecorded,false);
});
test('overflow-changing cast in executable code is rejected',async()=>{
  const f=await fixture();assert.throws(()=>check(f,f.draft.replace('.map(i -> a[i] * b[i])','.map(i -> (long) (a[i] * b[i]))')),/Executable code/);
});
test('dropping the int overflow warning paragraph is rejected',async()=>{
  const f=await fixture();assert.throws(()=>check(f,f.draft.replace(/Para entradas mayores,[\s\S]*?\n\n/,'')),/Inline code/);
});
test('changing an example result is rejected',async()=>{
  const f=await fixture();assert.throws(()=>check(f,f.draft.replace('el resultado es 3','el resultado es 4')),/Numeric values/);
});
test('false sign mapped to a positive table value is rejected',async()=>{
  const f=await fixture('2021-07-22-plus-minus');assert.throws(()=>check(f,f.draft.replace('| 7 | false | -7 |','| 7 | false | 7 |')),/Table values/);
});
test('nonexistent localized link replacing a real English destination is rejected',async()=>{
  const f=await fixture();assert.throws(()=>check(f,f.draft.replace('/en/posts/','/es/posts/')),/Source links/);
});
test('Mac comparison links to the matching language of the existing server guide',async()=>{
  const key='2026-11-23-mac-for-ai-agents';
  const source=await readFile(join(root,`src/content/posts/en/${key}.md`),'utf8');
  const draft=await readFile(join(root,`.pipeline/technical-translations/batch-189/es/${key}.md`),'utf8');
  const options={formatVersion:3,mainVisual:{path:'assets/img/architecture/mac-for-ai-agents-en.svg'}};
  assert.doesNotThrow(()=>compareManuscript(source,draft,null,key,'es',options));
  assert.throws(()=>compareManuscript(source,draft.replace('/es/posts/','/ja/posts/'),null,key,'es',options),/Source links/);
});
test('inheriting an English publication date in a private translation is rejected',async()=>{
  const f=await fixture();assert.throws(()=>check(f,f.draft.replace('state: "draft"','state: "draft"\npublishedAt: "2026-10-29"')),/must not claim publication/);
});
test('edits to a pinned source invalidate the entire batch',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'technical-translations-'));
  try{
    const paths=new Set([manifestPath,...manifest.editions.flatMap(r=>[r.source.path,r.draft.path,r.diagramSource.path,r.diagram.path,r.sourceDiagram.path])]);
    for(const path of paths){await mkdir(dirname(join(folder,path)),{recursive:true});await copyFile(join(root,path),join(folder,path));}
    await writeFile(join(folder,manifest.editions[0].source.path),'changed source');
    await assert.rejects(inspectTechnicalTranslations(folder),/Pinned file changed/);
  }finally{await rm(folder,{recursive:true,force:true});}
});


// Localized dates retain calendar identity without relaxing ordered numeric checks.
import {normalizeCalendarDates} from './translation-dates.mjs';
test('explicit localized calendar dates share identity, including yearless updates',()=>{
 const dates=['September 19, 2023','19. September 2023','19 septembre 2023','19 de septiembre de 2023','19 сентября 2023','2023年9月19日','19 सितंबर 2023'];
 for(const date of dates)assert.equal(normalizeCalendarDates(date),normalizeCalendarDates(dates[0]));
 for(const date of ['9. Oktober','9 octobre','9 de octubre','9 октября','10月9日','9 अक्टूबर'])assert.equal(normalizeCalendarDates(date),normalizeCalendarDates('October 9'));
 assert.notEqual(normalizeCalendarDates('October 9'),normalizeCalendarDates('October 10'));
 assert.notEqual(normalizeCalendarDates('September 19, 2023'),normalizeCalendarDates('September 19, 2024'));
});
test('calendar normalization leaves versions, ambiguous dates and invalid dates literal',()=>{
 for(const value of ['JDK 21.0.1 and 17.0.8.1','1..65535','10/11/2023','may 21 threads','31 février 2023','2023年2月29日'])assert.equal(normalizeCalendarDates(value),value);
});

test('full translated manuscripts accept localized dates and reject changed dates or versions',async()=>{
 const m=JSON.parse(await readFile(join(root,'.pipeline/technical-translations/batch-058/manifest.json'),'utf8'));
 for(const language of m.languages){
  const row=m.editions.find(r=>r.language===language&&r.translationKey==='2023-10-10-temurin-jdk21-delay');
  const f={row,source:await readFile(join(root,row.source.path),'utf8'),draft:await readFile(join(root,row.draft.path),'utf8'),diagram:JSON.parse(await readFile(join(root,row.diagramSource.path),'utf8'))};
  assert.doesNotThrow(()=>check(f,f.draft));
  const changed=f.draft.replace(language==='zh-CN'||language==='ja'?'10月9日':language==='de'?'9. Oktober':language==='fr'?'9 octobre':language==='ru'?'9 октября':'9 de octubre',language==='zh-CN'||language==='ja'?'10月8日':language==='de'?'8. Oktober':language==='fr'?'8 octobre':language==='ru'?'8 октября':'8 de octubre');
  assert.notEqual(changed,f.draft);assert.throws(()=>check(f,changed),/Numeric values/);
  assert.throws(()=>check(f,f.draft.replace('Java 21','Java 22')),/Numeric values/);
 }
});

test('version 2 preserves distinct image alt and adjacent prose without weakening legacy manuscripts',async()=>{
  const f=await fixture();
  const draft=f.draft.replace(`![${f.diagram.description}]`,`![Descripción visual accesible]`);
  assert.notEqual(draft,f.draft);
  assert.throws(()=>check(f,draft),/Localized diagram/);
  assert.doesNotThrow(()=>compareManuscript(f.source,draft,f.diagram,f.row.translationKey,f.row.language,{formatVersion:2}));
});
test('version 2 requires every supplementary image in the original order',async()=>{
  const f=await fixture(),key=f.row.translationKey;
  const source=f.source+'\n\n![Architecture](/assets/img/architecture/10k-rps-en.svg)\n\nArchitecture description.\n';
  const draft=f.draft+`\n\n![Arquitectura](${key}-architecture.svg)\n\nDescripción de arquitectura.\n`;
  const options={formatVersion:2,additionalVisuals:[{source:{path:'assets/img/architecture/10k-rps-en.svg'}}]};
  assert.doesNotThrow(()=>compareManuscript(source,draft,f.diagram,key,f.row.language,options));
  assert.throws(()=>compareManuscript(source,draft,f.diagram,key,f.row.language,{formatVersion:2}),/Unmapped source image/);
  assert.throws(()=>compareManuscript(source,draft.replace(`${key}-architecture.svg`,'wrong.svg'),f.diagram,key,f.row.language,options),/image order or coverage/);
});

import {compareSupplementarySVG,compareLocalizedSVG} from './check-technical-translations.mjs';
test('hand-drawn diagram translation keeps branches and layout while localizing text',()=>{
  const source='<svg xmlns="http://www.w3.org/2000/svg" xml:lang="en" viewBox="0 0 360 600"><title>Flow</title><desc>Explanation</desc><g font-size="15"><text x="20">Allow</text><text x="20">Deny</text></g><path d="M1 2V3"/></svg>';
  const draft=source.replace('xml:lang="en"','xml:lang="ja"').replace('Flow','流れ').replace('Explanation','説明').replace('Allow','許可').replace('Deny','拒否');
  assert.doesNotThrow(()=>compareLocalizedSVG(source,draft,'ja'));
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('M1 2V3','M1 2V4'),'ja'),/geometry changed/);
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('拒否',''),'ja'),/text count changed/);
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('xml:lang="ja"','xml:lang="en"'),'ja'),/language/);
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('許可','&bogus;'),'ja'),/Invalid SVG XML/);
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('許可','\u0001'),'ja'),/Invalid SVG XML/);
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('許可','&#1;'),'ja'),/Invalid SVG XML/);
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('<text x="20">','<text x="20" textLength="0.001">'),'ja'),/text fitting/);
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('<text x="20">','<text x="20" textLength="500">'),'ja'),/text fitting/);
});

test('hand-drawn diagrams with nested labels can be localized without changing the source SVG',()=>{
  const source='<svg xmlns="http://www.w3.org/2000/svg"><title>Flow</title><text x="20">Start<tspan x="20" dy="18">Server</tspan></text></svg>';
  const draft=source.replace('<svg ','<svg xml:lang="fr" ').replace('Flow','Flux').replace('Start','Démarrage').replace('Server','Serveur');
  assert.doesNotThrow(()=>compareLocalizedSVG(source,draft,'fr'));
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('Serveur',''),'fr'),/text count changed/);
  assert.throws(()=>compareLocalizedSVG(source,draft.replace('dy="18"','dy="19"'),'fr'),/geometry changed/);
});

test('new localized prompt exceptions do not relax version 2 code checks',()=>{
  const key='2026-11-12-orca-worktree-guide';
  const prompt='Read shipping.mjs, shipping.test.mjs, package.json and index.html; run npm test; preserve RangeError.\n';
  const blocks=Array.from({length:8},()=> '```js\nconst x = 1;\n```\n\n').join('');
  const body=blocks+'```text\n'+prompt+'```\n\n![Flow](/assets/diagrams/'+key+'-en.svg)\n';
  const source='---\nlanguage: en\nkind: post\ntranslationKey: '+key+'\n---\n'+body;
  const draft='---\nstate: draft\nlanguage: es\ntranslationKey: '+key+'\ntitle: Título\ndescription: Descripción\n---\n'+body.replace('Read shipping.mjs','Lea shipping.mjs').replace(`/assets/diagrams/${key}-en.svg`,`${key}.svg`);
  assert.throws(()=>compareManuscript(source,draft,{},key,'es',{formatVersion:2}),/Executable code changed/);
  assert.doesNotThrow(()=>compareManuscript(source,draft,{},key,'es',{formatVersion:3}));
});
test('supplementary localization permits readable font fitting while protecting connections and layout',()=>{
  const source='<svg xml:lang="en" viewBox="0 0 640 1070"><title>Layout</title><desc>Description</desc><text x="320" font-size="24">Budget</text><path d="M1 2V3"/></svg>';
  const draft=source.replace('xml:lang="en"','xml:lang="de"').replace('Budget','Gesamtbudget').replace('font-size="24"','font-size="20"');
  assert.doesNotThrow(()=>compareSupplementarySVG(source,draft,'de'));
  for(const changed of [draft.replace('M1 2V3','M1 2V4'),draft.replace('x="320"','x="321"')])assert.throws(()=>compareSupplementarySVG(source,changed,'de'),/geometry changed/);
  for(const size of ['17','25'])assert.throws(()=>compareSupplementarySVG(source,draft.replace('font-size="20"',`font-size="${size}"`),'de'),/font size/);
});

test('version 2 maps a pinned architecture flow as primary and rejects unplanned images',async()=>{
  const f=await fixture(),key=f.row.translationKey;
  const path='assets/img/architecture/fallback-en.svg';
  const source=f.source.replace(`/assets/diagrams/${key}-en.svg`,'/'+path);
  const options={formatVersion:2,mainVisual:{path}};
  assert.doesNotThrow(()=>compareManuscript(source,f.draft,f.diagram,key,f.row.language,options));
  assert.throws(()=>compareManuscript(source,f.draft,f.diagram,key,f.row.language,{formatVersion:2}),/Unmapped source image/);
  assert.throws(()=>compareManuscript(source,f.draft.replace(`${key}.svg`,'other.svg'),f.diagram,key,f.row.language,options),/image order or coverage/);
});
test('supplementary diagrams preserve existing small labels without permitting further shrinkage',()=>{
  const source='<svg xml:lang="en"><title>Flow</title><desc>Details</desc><text font-size="16">Step</text><text font-size="10">Stop</text></svg>';
  const draft=source.replace('xml:lang="en"','xml:lang="ja"').replace('Step','手順').replace('Stop','停止');
  assert.doesNotThrow(()=>compareSupplementarySVG(source,draft,'ja'));
  for(const size of ['font-size="15"','font-size="17"'])assert.throws(()=>compareSupplementarySVG(source,draft.replace('font-size="16"',size),'ja'),/font size/);
});

test('authored prompts may be localized while executable blocks, outputs and prompt commands remain protected',async()=>{
  const key='2026-10-31-ai-agent-refactoring';
  const source=await readFile(join(root,`src/content/posts/en/${key}.md`),'utf8');
  const body=source.split(/^---$/m).slice(2).join('---').replace('/assets/img/architecture/ai-agent-refactoring-en.svg',`${key}.svg`);
  const draft=`---\n${JSON.stringify({state:'draft',language:'es',translationKey:key,title:'Refactorización',description:'Cambios verificables'})}\n---\n${body.replace('Do not modify files yet.','No modifiques los archivos todavía.')}`;
  const options={formatVersion:2,mainVisual:{path:'assets/img/architecture/ai-agent-refactoring-en.svg'}};
  const check=value=>compareManuscript(source,value,{},key,'es',options);
  assert.doesNotThrow(()=>check(draft));
  assert.throws(()=>check(draft.replace('Run javac --release 21','Ejecuta javac --release 22')),/Prompt numeric|Prompt identifier/);
  assert.throws(()=>check(draft.replace('Refactor only after()','Refactor only changed()')),/Prompt identifier/);
  assert.throws(()=>check(draft.replace('examples=8','examples=9')),/Executable code/);
  assert.throws(()=>check(draft.replace('return base + surcharge;','return base - surcharge;')),/Executable code/);
});

async function tddPromptFixture(){
 const key='2026-11-02-ai-assisted-tdd';
 const source=await readFile(join(root,`src/content/posts/en/${key}.md`),'utf8');
 const body=source.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/)[1].replace(`](/assets/diagrams/${key}-en.svg)`,`](${key}.svg)`);
 const draft='---\n'+JSON.stringify({state:'draft',language:'es',translationKey:key,title:'TDD con IA',description:'Ejemplo de TDD'})+'\n---\n'+body;
 return {key,source,draft,check:raw=>compareManuscript(source,raw,{},key,'es',{formatVersion:2})};
}
test('TDD authored prompts may be localized while identifiers remain protected',async()=>{
 const f=await tddPromptFixture();
 assert.doesNotThrow(()=>f.check(f.draft.replace('Do not implement anything yet.','Todavía no implementes nada.')));
 assert.throws(()=>f.check(f.draft.replace('Change only StockPolicy.java to pass this test.','Change only OtherPolicy.java to pass this test.')),/Prompt identifier/);
});
test('TDD prompt localization does not permit changing Java or shell commands',async()=>{
 const f=await tddPromptFixture();
 assert.throws(()=>f.check(f.draft.replace('return stock - requested;','return stock + requested;')),/Executable code/);
 assert.throws(()=>f.check(f.draft.replace('gradle --no-daemon','gradle --continue')),/Executable code/);
});

test('browser guide prompt localization preserves CSV identifiers and executable validation',async()=>{
 const key='2026-11-17-aside-browser-guide';
 const source=await readFile(join(root,`src/content/posts/en/${key}.md`),'utf8');
 const path='assets/img/architecture/aside-browser-guide-en.svg';
 const body=source.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/)[1].replace('/'+path,`${key}.svg`);
 const draft='---\n'+JSON.stringify({state:'draft',language:'es',translationKey:key,title:'Guía',description:'Uso del navegador'})+'\n---\n'+body;
 const check=(raw,formatVersion=3)=>compareManuscript(source,raw,{},key,'es',{formatVersion,mainVisual:{path}});
 const localized=draft.replace('Read only these three official pages','Lee solo estas tres páginas oficiales');
 assert.notEqual(localized,draft);
 assert.doesNotThrow(()=>check(localized));
 assert.throws(()=>check(localized,2),/Executable code/);
 assert.throws(()=>check(localized.replace('UTF-8','UTF-16')),/Prompt numeric/);
 assert.throws(()=>check(localized.replace('report.csv','other.csv')),/Prompt identifier/);
 assert.throws(()=>check(localized.replace('import csv','import csv2')),/Executable code/);
});

test('Hindi defensive excerpts retain source checks and cannot select executable lines', async t => {
  const path = '.pipeline/technical-translations/batch-1512/manifest.json';
  const batch = JSON.parse(await readFile(join(root, path), 'utf8'));
  const row = batch.editions.find(edition => edition.translationKey.endsWith('mythos-availability'));
  const folder = await mkdtemp(join(tmpdir(), 'defensive-translations-'));
  t.after(() => rm(folder, {recursive: true, force: true}));
  for (const record of [row.source, row.draft, row.mainVisual, row.diagram]) {
    const file = join(folder, record.path);
    await mkdir(dirname(file), {recursive: true});
    await copyFile(join(root, record.path), file);
  }
  batch.editions = [row];
  const inspect = async () => {
    await writeFile(join(folder, path), JSON.stringify(batch));
    return inspectTechnicalTranslations(folder, path);
  };
  assert.equal((await inspect()).preparedEditions, 1);
  const originalLines = row.defensiveBodyLines;
  row.defensiveBodyLines = [[29, 29]];
  await assert.rejects(inspect, /Expected prose/);
  row.defensiveBodyLines = originalLines.slice(1);
  await assert.rejects(inspect, /changed|omitted/i);
});
