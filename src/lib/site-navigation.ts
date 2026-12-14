import {entries, publishedLanguages} from './content';
import {archiveAlternates, hasSection} from './discovery';
import {guideIndexAlternates} from './technical-guides';

async function buildNavigation() {
  const allEntries = await entries();
  const availableLanguages = await publishedLanguages();
  const archives = archiveAlternates(allEntries);
  const guides = guideIndexAlternates(allEntries);
  const sections = new Map(availableLanguages.map(lang => [lang, {
    archiveLink: archives.find(item => item.language === lang),
    guideLink: guides.find(item => item.language === lang),
    posts: hasSection(allEntries, lang, 'posts'),
    digest: hasSection(allEntries, lang, 'digest'),
    categories: hasSection(allEntries, lang, 'categories'),
    tags: hasSection(allEntries, lang, 'tags'),
  }]));
  return {allEntries, availableLanguages, sections};
}

// Share only build-wide data. Canonical paths and language targets depend on the page.
let navigation: ReturnType<typeof buildNavigation> | undefined;
export function siteNavigation() {
  return navigation ??= buildNavigation();
}
