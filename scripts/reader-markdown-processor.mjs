import {satteri} from '@astrojs/markdown-satteri';
import {readerMarkdown} from '../src/lib/reader-markdown.ts';
import {articleImagePlugin} from './article-images.mjs';
import {localizedArticleLinks} from './localized-article-links.mjs';

const rollbackKitNotice = 'Can the previous version of your Spring Boot application still read and write through its API after a PostgreSQL migration? My rollback kit lets you rehearse that locally with a synthetic example, an editable checklist, and two runnable tests. The kit costs US$15. [View the rollback kit](https://dozi3.gumroad.com/l/cldhfl?utm_source=youdozi-blog&utm_medium=article&utm_campaign=rollback-readiness-kit&utm_content=ai-agent-operations-en)';

// The published translations pin the English source bytes, so add the notice during rendering.
function addRollbackKitNotice(content, fileURL) {
  if (!fileURL?.pathname.endsWith('/src/content/posts/en/2026-10-31-ai-agent-operations.md')) return content;
  const rollbackBoundary = /^For migrations, verify schema compatibility [^\n]*Application rollback, reverse migration, and backup restoration are different operations\.\n\n(?=## Executable example: check whether evidence from all six areas is ready$)/m;
  return content.replace(rollbackBoundary, paragraph => `${paragraph}${rollbackKitNotice}\n\n`);
}

// The seven translation drafts compare against the pinned English Markdown.
function addPartialIndexExampleLink(content, fileURL) {
  if (!fileURL?.pathname.endsWith('/src/content/posts/en/2026-11-27-postgres-queue-partial-index.md')) return content;

  const example = 'The [Reproduction SQL and EXPLAIN JSON](https://github.com/youdozi/postgres-partial-index-explain-example/tree/981d3403aa41e0a57e1a0048dd030145c56abf1f) come from a separate run on a standalone PostgreSQL 17.9 server, with one `VACUUM (ANALYZE)` before the first plan capture.';
  const sqlBlock = /^## Run the same query twice\n\n[^\n]+\n\n```sql\n[\s\S]*?^```\n\n/m;
  return content.replace(sqlBlock, block => `${block}${example}\n\n`);
}

// Keep the translation source hash stable during the link placement experiment.
function moveRollbackKitOffer(content, fileURL) {
  if (!fileURL?.pathname.endsWith('/src/content/posts/en/2026-11-29-spring-postgres-rollback.md')) return content;

  const offer = 'I sell the rollback kit for US$15. It includes the full local lab, two HTTP integration tests, and an editable release checklist. [View the rollback kit](https://dozi3.gumroad.com/l/cldhfl?utm_source=youdozi-blog&utm_medium=article&utm_campaign=rollback-readiness-kit&utm_content=spring-postgres-rollback-en)';
  const failure = 'The rename preserved stored values. The old app still used `name` in its SQL, so GET and PUT both returned HTTP 500. [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)';
  const paragraphs = content.replace(/\n$/, '').split('\n\n');
  const failureIndex = paragraphs.indexOf(failure);
  if (paragraphs.at(-1) !== offer || failureIndex === -1 || !paragraphs[failureIndex + 1]?.startsWith('With the generated column,')) return content;

  paragraphs.pop();
  paragraphs.splice(failureIndex + 1, 0, offer.replace('utm_content=spring-postgres-rollback-en', 'utm_content=spring-postgres-rollback-en-after-failure'));
  return paragraphs.join('\n\n') + (content.endsWith('\n') ? '\n' : '');
}

export function readerMarkdownProcessor() {
  const processor = satteri({hastPlugins:[articleImagePlugin(),localizedArticleLinks()]});
  return {
    name: 'reader-markdown',
    options: processor.options,
    async createRenderer(shared) {
      const renderer = await processor.createRenderer(shared);
      return {render: (content, options) => {
        const fileURL = options?.fileURL;
        const markdown = addRollbackKitNotice(readerMarkdown(content), fileURL);
        return renderer.render(addPartialIndexExampleLink(moveRollbackKitOffer(markdown, fileURL), fileURL), options);
      }};
    },
  };
}
