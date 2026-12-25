#!/usr/bin/env node
/** Prepare approved technical editions. All commands default to read-only checks. */
import {readFile,readdir,realpath,mkdir,writeFile,unlink,rm,lstat} from 'node:fs/promises';
import {resolve,relative,dirname,basename,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {parse} from 'yaml';
import {inspectTechnicalTranslations,inspectAllTechnicalTranslations,registeredManifests,readPinnedEnglishSource} from './check-technical-translations.mjs';
import {translationLanguages} from '../src/lib/locales.ts';
import {dayReached} from '../src/lib/technical-correction-schema.ts';
import {readCorrections,applyCorrection,readContent} from './technical-corrections.mjs';
import {technicalPublicationSchema} from '../src/lib/technical-publication-schema.ts';
// Astro bundles this server-only module into dist; the build working directory remains the project root.
export const root=resolve(process.cwd());
export const manifestPath='.pipeline/technical-translations/batch-050/manifest.json';
export const sha=raw=>createHash('sha256').update(raw).digest('hex');
export function readArticle(raw){
  const match=/^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
  if(!match)throw new Error('Missing technical frontmatter');
  return {data:parse(match[1]),body:match[2]};
}
export const serializeArticle=(data,body)=>`---\n${JSON.stringify(data,null,2)}\n---\n${body}`;
export const assetURL=(language,key)=>`/assets/diagrams/technical/${language}-${key}.svg`;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

async function inBatches(items,action){
  const results=[];
  for(let offset=0;offset<items.length;offset+=16){
    const batch=await Promise.allSettled(items.slice(offset,offset+16).map(action));
    for(const result of batch){
      if(result.status==='rejected')throw result.reason;
      results.push(result.value);
    }
  }
  return results;
}

export async function inspectTechnicalBatch(base=root,selectedManifest=manifestPath){
  if(!(await registeredManifests(base)).includes(selectedManifest))throw new Error('Unregistered technical manifest');
  const summary=await inspectTechnicalTranslations(base,selectedManifest);
  const bytes=await readFile(resolve(base,selectedManifest),'utf8'),manifest=JSON.parse(bytes);
  return {summary,manifestSha256:sha(bytes),editions:await reviewedEditions(base,selectedManifest,manifest,bytes,await readCorrections(base))};
}
async function reviewedEditions(base,selectedManifest,manifest,bytes,corrections){
  const manifestSha256=sha(bytes);
  return inBatches(manifest.editions,async row=>{
    const raw=await readFile(resolve(base,row.draft.path),'utf8');
    if(sha(raw)!==row.draft.sha256)throw new Error('Reviewed draft changed during inspection');
    const {language,translationKey:key}=row;
    const correction=corrections.get(row.key);
    if(correction&&correction.record.sourceSha256!==row.source.sha256)throw new Error(`Correction names a different English source: ${row.key}`);
    const draft=readArticle(correction?applyCorrection(raw,correction.record):raw);
    const source=readArticle(await readPinnedEnglishSource(base,row.source));
    const additionalDiagrams=(row.additionalVisuals??[]).map(visual=>({path:visual.draft.path,sha256:visual.draft.sha256,url:assetURL(language,key+'-architecture')}));
    const place=text=>additionalDiagrams.reduce((body,visual)=>body.replace(`](${key}-architecture.svg)`,`](${visual.url})`),text.replace(`](${key}.svg)`,`](${assetURL(language,key)})`));
    const body=place(draft.body);
    // Corrected text that looks like the diagram path must not take the place of the real image.
    if(correction&&!same(readContent(body).fixed,readContent(place(readArticle(raw).body)).fixed))throw new Error(`Correction breaks a diagram path: ${row.key}`);
    return {key:row.key,path:`src/content/technical-translations/${language}/${key}.md`,body,
      diagramPath:row.diagram.path,diagramSha256:row.diagram.sha256,
      ...(additionalDiagrams.length?{additionalDiagrams}:{}),
      data:{schemaVersion:1,state:'approved',language,translationKey:key,routeSlug:source.data.routeSlug,kind:'post',
        title:draft.data.title,description:draft.data.description,categories:source.data.categories??[],tags:source.data.tags??[],
        sourcePath:row.source.path,sourceSha256:row.source.sha256,draftSha256:row.draft.sha256,
        manifestPath:selectedManifest,manifestSha256,
        ...(correction?{correction:{path:correction.path,sha256:correction.sha256}}:{})},
      ...(correction?{correctedAt:correction.record.correctedAt,checkedAt:correction.record.changes.map(change=>change.checkedAt)}:{})};
  });
}
export async function inspectTechnicalBatches(base=root){
  const editions=[],corrections=await readCorrections(base);
  const summary=await inspectAllTechnicalTranslations(base,async (path,manifest,bytes)=>{
    editions.push(...await reviewedEditions(base,path,manifest,bytes,corrections));
  });
  const known=new Set(editions.map(edition=>edition.key));
  for(const key of corrections.keys())if(!known.has(key))throw new Error(`Correction record matches no registered edition: ${key}`);
  return {summary,editions};
}
export function publicationPlan(batch,approval,at=new Date().toISOString()){
  if(approval?.kind!=='human'||!approval.reviewedBy?.trim()||!approval.basis?.trim()||!Number.isSafeInteger(approval.pullRequest)||approval.pullRequest<=0||approval.pullRequest===Number.MAX_SAFE_INTEGER)throw new Error('Explicit human approval details required');
  return batch.editions.map(edition=>({...edition,data:technicalPublicationSchema.parse({...edition.data,publishedAt:at,updatedAt:at,approval:{...approval,approvedAt:at}})}));
}
export function technicalFixturePlan(batch,at=new Date().toISOString()){
  return batch.editions.map(edition=>({...edition,data:technicalPublicationSchema.parse({...edition.data,publishedAt:at,updatedAt:at,
    approval:{kind:'render-fixture',reviewedBy:'AUTOMATED_RENDER_FIXTURE_NOT_HUMAN_APPROVAL',pullRequest:Number.MAX_SAFE_INTEGER,approvedAt:at,basis:'Disposable isolated rendering fixture only; NOT a user publication approval.'}})}));
}
export async function validatePublishedEdition(data,body,batch,base=root){
  const record=technicalPublicationSchema.parse(data);
  const edition=batch.editions.find(e=>e.key===`${record.language}-${record.translationKey}`);
  if(!edition)throw new Error('Publication not present in pinned technical batch');
  for(const [field,value] of Object.entries(edition.data))if(!same(record[field],value))throw new Error(`Technical publication differs from reviewed ${field}`);
  if(record.correction&&!edition.data.correction)throw new Error('Publication names a correction that is not recorded');
  if(edition.correctedAt){
    const corrected=new Date(edition.correctedAt);
    if(corrected<new Date(record.publishedAt)||corrected>new Date(record.updatedAt))throw new Error('Correction must follow publication and be reflected in updatedAt');
    if(edition.checkedAt.some(day=>!dayReached(day,corrected)))throw new Error('Correction precedes the check of its sources');
  }
  if(body!==edition.body)throw new Error('Published technical body differs from reviewed draft');
  const source=readArticle(await readPinnedEnglishSource(base,{path:record.sourcePath,sha256:record.sourceSha256})).data;
  if(new Date(record.approval.approvedAt)<new Date(source.updatedAt??source.publishedAt))throw new Error('Approval precedes source revision');
  if(record.approval.kind==='render-fixture'){
    const actual=await realpath(base);
    const marker=JSON.parse(await readFile(resolve(actual,'.translation-preview-fixture.json'),'utf8'));
    const original=await realpath(marker.actualRoot);
    if(basename(actual)!=='site'||!/^youdozi-translation-preview-[A-Za-z0-9_-]+$/.test(basename(dirname(actual))))throw new Error('Synthetic approval requires a disposable preview directory');
    try{await lstat(resolve(actual,'.git'));throw new Error('Synthetic approval is forbidden in a Git checkout');}catch(error){if(error.code!=='ENOENT')throw error;}
    if(marker.fixtureOnly!==true||original===actual||actual.startsWith(original+sep)||original.startsWith(actual+sep)||!marker.technicalFixtureKeys?.includes(edition.key))throw new Error('Synthetic approval requires an isolated technical preview marker');
  }
  return record;
}
export async function publishedTechnicalFiles(base=root){
  base=await realpath(base);
  const directory=resolve(base,'src/content/technical-translations'),files=[];
  if(await realpath(directory)!==directory)throw new Error('Technical publications directory must not be a symlink');
  for(const item of await readdir(directory,{withFileTypes:true})){
    if(item.name==='.gitkeep'&&item.isFile())continue;
    if(!item.isDirectory()||!translationLanguages.includes(item.name))throw new Error('Unknown technical publication directory or file');
    files.push(...await inBatches(await readdir(resolve(directory,item.name)),async file=>{
      const path=`src/content/technical-translations/${item.name}/${file}`;
      if(!/^\d{4}-\d{2}-\d{2}-[a-z0-9.-]+\.md$/.test(file)||await realpath(resolve(base,path))!==resolve(base,path))throw new Error('Invalid technical publication filename or symlink');
      return path;
    }));
  }
  return files;
}
export async function checkTechnicalPublications(base=root){
  base=await realpath(base);
  return checkPublishedRecords(base,await inspectTechnicalBatches(base));
}
async function checkPublishedRecords(base,batch){
  const paths=await publishedTechnicalFiles(base);
  const records=await inBatches(paths,async path=>{
    const {data,body}=readArticle(await readFile(resolve(base,path),'utf8'));
    const record=await validatePublishedEdition(data,body,batch,base);
    if(path!==`src/content/technical-translations/${record.language}/${record.translationKey}.md`)throw new Error('Publication path and identity differ');
    return {path,data:record,body};
  });
  const published=new Set(records.map(({data})=>`${data.language}-${data.translationKey}`));
  for(const edition of batch.editions.filter(edition=>edition.correctedAt)){
    if(!published.has(edition.key))throw new Error(`Correction record for an unpublished edition: ${edition.key}`);
    // The page shows the supplement's date when there is one.
    let supplement;
    try{supplement=await readFile(resolve(base,`src/content/article-supplements/${edition.data.routeSlug}-${edition.data.language}.md`),'utf8');}
    catch(error){if(error.code!=='ENOENT')throw error;}
    if(supplement&&new Date(readArticle(supplement).data.updatedAt)<new Date(edition.correctedAt))throw new Error(`Article supplement still shows a date before the correction: ${edition.key}`);
  }
  return {approvedEditions:records.length,records,pendingEditions:batch.editions.length-records.length};
}
async function writeRecords(base,records){
  base=await realpath(base);
  const directory=resolve(base,'src/content/technical-translations');
  if(await realpath(directory)!==directory)throw new Error('Technical output directory must not be a symlink');
  const created=[];
  try{
    for(const record of records){
      const target=resolve(base,record.path);
      if(record.path!==`src/content/technical-translations/${record.data.language}/${record.data.translationKey}.md`)throw new Error('Invalid publication destination');
      await mkdir(dirname(target),{recursive:true});
      if(await realpath(dirname(target))!==dirname(target))throw new Error('Technical output language must not be a symlink');
      await writeFile(target,serializeArticle(record.data,record.body),{flag:'wx'});created.push(target);
    }
  }catch(error){await Promise.all(created.map(path=>unlink(path)));throw error;}
  return created.length;
}
export async function prepareApprovedTechnicalBatch(base,approval,expectedManifestSha256,selectedManifest=manifestPath){
  await inspectAllTechnicalTranslations(base);
  const batch=await inspectTechnicalBatch(base,selectedManifest);
  if(expectedManifestSha256!==batch.manifestSha256)throw new Error('Approval must name the exact reviewed manifest hash');
  if(batch.editions.some(edition=>edition.correctedAt))throw new Error('A new publication must not start with correction records');
  const records=publicationPlan(batch,approval);
  // Validate the entire fixed set before the first write; wx prevents overwriting existing editions.
  for(const record of records){
    const {sourcePath,sourceSha256}=record.data;
    if(sha(await readFile(resolve(base,sourcePath),'utf8'))!==sourceSha256)throw new Error(`Approval must use the current English source: ${sourcePath}`);
    await validatePublishedEdition(record.data,record.body,batch,base);
  }
  return writeRecords(base,records);
}
/** Rewrite one published edition from its approved draft and correction record. Approval and publication time stay. */
export async function applyRecordedCorrection(base,key){
  base=await realpath(base);
  const batch=await inspectTechnicalBatches(base),edition=batch.editions.find(e=>e.key===key);
  if(!edition?.correctedAt)throw new Error(`No correction record for ${key}`);
  const target=resolve(base,edition.path);
  if(await realpath(target)!==target)throw new Error('Publication must not be a symlink');
  const {data}=readArticle(await readFile(target,'utf8'));
  if(data.correction&&data.correction.sha256!==edition.data.correction.sha256&&new Date(edition.correctedAt)<=new Date(data.updatedAt))throw new Error('A changed correction record needs a later correctedAt');
  const updatedAt=new Date(data.updatedAt)>new Date(edition.correctedAt)?data.updatedAt:edition.correctedAt;
  const record={...data,...edition.data,updatedAt};
  await validatePublishedEdition(record,edition.body,batch,base);
  await writeFile(target,serializeArticle(record,edition.body));
  return edition.path;
}
export async function stageTechnicalFixtures(sandbox,actualRoot,records){
  const actual=await realpath(actualRoot),base=await realpath(sandbox);
  if(actual===base||base.startsWith(actual+sep)||actual.startsWith(base+sep))throw new Error('Technical fixtures require an isolated snapshot');
  const marker=JSON.parse(await readFile(resolve(base,'.translation-preview-fixture.json'),'utf8'));
  if(marker.actualRoot!==actual||marker.fixtureOnly!==true)throw new Error('Missing technical isolation marker');
  const batch=await inspectTechnicalBatches(base);
  for(const record of records){
    if(record.data.approval.kind!=='render-fixture')throw new Error('Expected synthetic technical record');
    await validatePublishedEdition(record.data,record.body,batch,base);
  }
  return writeRecords(base,records);
}
export async function prepareTechnicalAssets(base=root){
  base=await realpath(base);
  const batch=await inspectTechnicalBatches(base);
  const result=await checkPublishedRecords(base,batch);
  const destination=resolve(base,'public/assets/diagrams/technical');
  await mkdir(dirname(destination),{recursive:true});
  if(await realpath(dirname(destination))!==dirname(destination))throw new Error('Technical asset parent must not be a symlink');
  // This generated namespace is owned solely by this preparer; remove withdrawn editions too.
  await rm(destination,{recursive:true,force:true});
  if(!result.records.length)return 0;
  await mkdir(destination);
  // Reject collisions before publishing assets concurrently with exclusive creation.
  const assets=result.records.flatMap(({data})=>{
    const edition=batch.editions.find(e=>e.key===`${data.language}-${data.translationKey}`);
    return [{path:edition.diagramPath,sha256:edition.diagramSha256,url:assetURL(data.language,data.translationKey)},
      ...(edition.additionalDiagrams??[])];
  });
  if(new Set(assets.map(asset=>asset.url)).size!==assets.length)throw new Error('Duplicate published technical asset destination');
  await inBatches(assets,async asset=>{
    const bytes=await readFile(resolve(base,asset.path));
    if(sha(bytes)!==asset.sha256)throw new Error('Reviewed technical SVG changed');
    await writeFile(resolve(base,'public'+asset.url),bytes,{flag:'wx'});
  });
  return result.records.length;
}
async function main(){
  const {positionals,values}=parseArgs({allowPositionals:true,options:{manifest:{type:'string'},'reviewed-by':{type:'string'},'approval-pr':{type:'string'},'approval-basis':{type:'string'},'manifest-sha256':{type:'string'}}});
  const command=positionals[0]??'check';
  if(command==='check'){
    const {records,...summary}=await checkTechnicalPublications();console.log(JSON.stringify(summary,null,2));
  }else if(command==='publish'){
    if(!/^[1-9]\d*$/.test(values['approval-pr']??'')||!values['manifest-sha256'])throw new Error('publish requires exact manifest hash, reviewer, approval PR and explicit approval basis');
    const count=await prepareApprovedTechnicalBatch(root,{kind:'human',reviewedBy:values['reviewed-by'],pullRequest:Number(values['approval-pr']),basis:values['approval-basis']},values['manifest-sha256'],values.manifest??manifestPath);
    console.log(JSON.stringify({preparedEditions:count,deployed:false}));
  }else if(command==='correct'&&positionals[1]){
    console.log(JSON.stringify({corrected:await applyRecordedCorrection(root,positionals[1]),deployed:false}));
  }else throw new Error('Usage: technical-publication.mjs check|publish [explicit approval details]|correct <language>-<translationKey>');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(error=>{console.error(error.message);process.exitCode=1;});
