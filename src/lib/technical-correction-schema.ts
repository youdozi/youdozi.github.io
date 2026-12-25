import {translationLanguages} from './locales.ts';
import {z} from 'astro/zod';
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const text=z.string().trim().min(1);
/** The day has begun somewhere: the calendar date east of UTC runs up to 14 hours ahead. */
export const dayReached=(day:string,at=new Date())=>new Date(day).getTime()-14*3600_000<=at.getTime();
const day=z.iso.date().refine(d=>dayReached(d),'Future verification date');
/** One edition's fact corrections, applied on top of its approved draft. */
export const technicalCorrectionSchema=z.object({
  schemaVersion:z.literal(1),kind:z.literal('fact-correction'),
  language:z.enum(translationLanguages),
  translationKey:z.string().regex(/^\d{4}-\d{2}-\d{2}-[a-z0-9.-]+$/),
  // The approved draft and the English revision it translates. Neither changes.
  draftSha256:hash,sourceSha256:hash,
  correctedAt:z.iso.datetime({offset:true}).refine(t=>new Date(t)<=new Date(),'Future correction timestamp'),
  review:z.object({reviewedBy:text,scope:text}).strict(),
  changes:z.array(z.object({
    before:text,after:text,
    // Numbers, links, inline code and blocks that leave or enter the manuscript, in order. The check recomputes both lists.
    removed:z.array(text),added:z.array(text),
    reason:text,sources:z.array(z.url({protocol:/^https$/})).min(1),checkedAt:day,
  }).strict()).min(1),
}).strict();
export type TechnicalCorrection=z.infer<typeof technicalCorrectionSchema>;
