import {readdirSync} from 'node:fs';
import { technicalPublicationSchema } from './lib/technical-publication-schema';
import { digestSchema } from './lib/digest-schema';
import { translationSchema } from './lib/translation-schema';
import { renewalSchema } from './lib/renewal-schema';
import { nativeLanguages, translationLanguages } from './lib/locales';
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(), language: z.enum([...nativeLanguages, ...translationLanguages]), translationKey: z.string(),
    routeSlug: z.string().regex(/^[a-z0-9][a-z0-9._-]*$/), kind: z.enum(['post', 'digest']),
    publishedAt: z.coerce.date(), categories: z.array(z.string()).default([]), tags: z.array(z.string()).default([]),
    updatedAt: z.coerce.date().optional(), reviewedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    reviewScope: z.string().optional(), archiveBodySha256: z.string().length(64).optional(),
    reviewSources: z.array(z.url()).default([]), reviewStatus: z.enum(['revised', 'source-audited', 'example']).optional(),
    description: z.string().optional(), image: z.string().optional(), legacyUrl: z.string().optional(), legacySource: z.string().optional(),
    socialImage: z.object({
      src: z.string().regex(/^\/assets\/img\/social\/[a-z0-9-]+\.png$/),
      alt: z.string().min(1), width: z.literal(1200), height: z.literal(630),
    }).optional(),
  }),
});
const digests = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/digests' }),
  schema: digestSchema,
});
const renewals = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/renewals' }),
  schema: renewalSchema,
});
const translations = defineCollection({loader:glob({pattern:'*.json',base:'./src/content/translations'}),schema:translationSchema});
const technicalTranslations = defineCollection({
  loader: readdirSync('src/content/technical-translations',{recursive:true}).some(path=>String(path).endsWith('.md'))
    ? glob({pattern:'**/*.md',base:'./src/content/technical-translations'}) : async()=>[],
  schema: technicalPublicationSchema,
});
export const collections = { posts, digests, renewals, translations, technicalTranslations };
