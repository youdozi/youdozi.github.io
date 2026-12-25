/** Recorded fact corrections for published technical translations.
 *
 * The approved draft keeps passing the strict comparison with its pinned English source.
 * A record lists the exact text replaced on top of that draft, so an edition can differ
 * from the source only where the record says so.
 */
import {readFile,readdir,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {parse} from 'yaml';
import {code,prose} from './check-technical-translations.mjs';
import {technicalCorrectionSchema} from '../src/lib/technical-correction-schema.ts';

export const correctionsDirectory='.pipeline/technical-translations/corrections';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const occurrences=(text,part)=>text.split(part).length-1;

function parts(raw){
  const match=/^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
  if(!match)throw new Error('Missing Markdown frontmatter');
  return {meta:parse(match[1]),body:match[2]};
}
const images=body=>[...body.matchAll(/!\[[^\]\n]*\]\([^)\n]*\)/g)].map(match=>match[0]);
const rowWidth=line=>line.replace(/`[^`]*`/g,'').replace(/\\\|/g,'').split('|').length;

/** Everything the strict comparison counts: links, inline code, versions and numbers, blocks and table rows. */
export function facts(text){
  const found=[];
  const rest=text.replace(/\]\(([^)\s]+)\)/g,(_,url)=>{found.push(url);return ']';})
    .replace(/https?:\/\/[^\s)<>"'`]+/g,url=>{found.push(url);return '';})
    .replace(/`[^`\n]+`/g,value=>{found.push(value);return '';});
  found.push(...rest.match(/\d+(?:[.,:\-/]\d+)*/g)??[]);
  for(const block of text.trim().split(/\n\n+/))found.push(/^#{1,6} /.test(block)?'[heading]':block.startsWith('| ')?'[table]':'[paragraph]');
  for(const line of text.split('\n'))if(line.startsWith('|'))found.push('[table row]');
  return found;
}
/** Multiset difference between two passages. */
export function factChanges(before,after){
  const removed=facts(before),added=[];
  for(const value of facts(after)){
    const index=removed.indexOf(value);
    if(index<0)added.push(value);else removed.splice(index,1);
  }
  return {removed:removed.sort(),added:added.sort()};
}

export function applyCorrection(draftRaw,record){
  const label=`${record.language}-${record.translationKey}`;
  const fail=message=>{throw new Error(`${message}: ${label}`);};
  if(sha(draftRaw)!==record.draftSha256)fail('Correction names a different approved draft');
  const spans=record.changes.map(change=>{
    if(change.before===change.after)fail('Correction changes nothing');
    if(occurrences(draftRaw,change.before)!==1)fail('Corrected text must occur exactly once in the approved draft');
    const actual=factChanges(change.before,change.after);
    for(const side of ['removed','added'])if(!same([...change[side]].sort(),actual[side]))fail(`Correction must list what it has ${side} as ${JSON.stringify(actual[side])}`);
    const start=draftRaw.indexOf(change.before);
    return {start,end:start+change.before.length,after:change.after};
  }).sort((a,b)=>a.start-b.start);
  let corrected='',position=0;
  for(const {start,end,after} of spans){
    if(start<position)fail('Corrections overlap');
    corrected+=draftRaw.slice(position,start)+after;position=end;
  }
  corrected+=draftRaw.slice(position);
  const before=parts(draftRaw),after=parts(corrected);
  const fixed=({title,description,...meta})=>meta;
  if(!same(fixed(before.meta),fixed(after.meta))||!after.meta.title?.trim()||!after.meta.description?.trim())fail('Corrections may change only the title, description and prose');
  if(!same(code(before.body),code(after.body))||occurrences(before.body,'```')!==occurrences(after.body,'```'))fail('Corrections must not change code blocks');
  if(!same(images(before.body),images(after.body)))fail('Corrections must not change images');
  for(const block of prose(after.body).split(/\n\n+/)){
    const rows=block.split('\n').filter(line=>line.startsWith('|'));
    if(new Set(rows.map(rowWidth)).size>1)fail('Corrected table rows have different widths');
  }
  return corrected;
}

/** Every record by edition key. An unreadable, misnamed or unknown file is an error. */
export async function readCorrections(base){
  const directory=resolve(await realpath(base),correctionsDirectory),records=new Map();
  let names;
  try{names=(await readdir(directory)).sort();}catch(error){if(error.code==='ENOENT')return records;throw error;}
  for(const name of names){
    const file=resolve(directory,name);
    if(await realpath(file)!==file)throw new Error(`Correction record must not be a symlink: ${name}`);
    const raw=await readFile(file,'utf8');
    let record;
    try{record=technicalCorrectionSchema.parse(JSON.parse(raw));}
    catch(cause){throw new Error(`Invalid correction record: ${name}\n${cause.message}`,{cause});}
    const key=`${record.language}-${record.translationKey}`;
    if(name!==`${key}.json`)throw new Error(`Correction record name and edition differ: ${name}`);
    records.set(key,{record,path:`${correctionsDirectory}/${name}`,sha256:sha(raw)});
  }
  return records;
}
