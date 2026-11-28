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

export function readerMarkdownProcessor() {
  const processor = satteri({hastPlugins:[articleImagePlugin(),localizedArticleLinks()]});
  return {
    name: 'reader-markdown',
    options: processor.options,
    async createRenderer(shared) {
      const renderer = await processor.createRenderer(shared);
      return {render: (content, options) => renderer.render(addRollbackKitNotice(readerMarkdown(content), options?.fileURL), options)};
    },
  };
}
