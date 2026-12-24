from pathlib import Path
import tempfile
import unittest
from urllib.parse import quote

import check_discovery as discovery
from check_seo import SITE, emitted_url


class DiscoveryTests(unittest.TestCase):
    def test_contextual_incoming_does_not_count_navigation_self_or_other_language(self):
        target = SITE + '/en/posts/target/'
        def page(html):
            parsed = discovery.DiscoveryPage(); parsed.feed(html); return parsed
        public = {
            target: page('<div class="prose"><a href="#details">Self</a></div>'),
            SITE + '/en/posts/donor/': page('<nav><a href="/en/posts/target/">Navigation</a></nav>'
                '<div class="prose"><div><a href="/en/posts/target/#details">Context</a></div>'
                '<a href="/en/posts/target/">Repeated</a></div>'),
            SITE + '/ko/posts/donor/': page('<div class="prose"><a href="/en/posts/target/">Foreign</a></div>'),
            SITE + '/en/': page('<div class="prose"><a href="/en/posts/target/">Home</a></div>'),
        }
        self.assertEqual(discovery.contextual_incoming(public, [target]), {target: 1})
        public[SITE + '/en/posts/donor/'] = page('<div class="prose">Text</div>'
            '<aside><a href="/en/posts/target/">Related</a></aside>')
        self.assertEqual(discovery.contextual_incoming(public, [target]), {target: 0})

    def test_runtime_articles_require_home_and_same_language_guide_links(self):
        target = SITE + '/en/posts/runtime/'
        home = SITE + '/en/'
        guide = SITE + '/en/categories/jdk/'
        articles = [{'key': 'runtime', 'guide': 'jdk'}]
        public = {target: object(), home: object(), guide: object()}
        graph = {home: {target}, guide: {target}}
        self.assertEqual(discovery.runtime_discovery(public, graph, articles), ([], 1))
        del graph[guide]
        errors, count = discovery.runtime_discovery(public, graph, articles)
        self.assertEqual(count, 1)
        self.assertEqual(len(errors), 1)
        self.assertIn(guide, errors[0])
        graph[guide] = {SITE + '/ko/posts/runtime/'}
        self.assertTrue(discovery.runtime_discovery(public, graph, articles)[0])
        self.assertEqual(discovery.runtime_discovery({}, graph, articles), ([], 0))

    def test_priority_articles_require_home_and_three_contextual_links(self):
        key, language = 'target', 'zh-CN'
        home, target = f'{SITE}/{language}/', f'{SITE}/{language}/posts/{key}/'
        registry = {'articles': [key], 'homes': {language: [key]}}
        def page(html):
            parsed = discovery.DiscoveryPage(); parsed.feed(html); return parsed
        link = f'<div class="prose"><a href="/{language}/posts/{key}/">Context</a></div>'
        public = {home: page(link), target: page('')}
        public.update({f'{SITE}/{language}/posts/donor-{n}/': page(link) for n in range(3)})
        graph = {home: {target}}
        self.assertEqual(discovery.priority_discovery(public, graph, registry), ([], {target: 3}))

        errors, _ = discovery.priority_discovery(public, {home: set()}, registry)
        self.assertEqual(len(errors), 1)
        self.assertIn('missing direct HTML link from ' + home, errors[0])

        # A related-article list or another language does not replace a body link.
        public[f'{SITE}/{language}/posts/donor-2/'] = page(f'<aside>{link.replace("prose", "related")}</aside>')
        public[f'{SITE}/ja/posts/donor/'] = page(link)
        errors, incoming = discovery.priority_discovery(public, graph, registry)
        self.assertEqual(incoming, {target: 2})
        self.assertEqual(len(errors), 1)
        self.assertIn('2 incoming', errors[0])

        del public[target]
        errors, _ = discovery.priority_discovery(public, graph, registry)
        self.assertEqual(errors, [target + ': priority article is not a public page'])

    def test_inspect_reports_priority_errors(self):
        registry = {'articles': ['example'], 'homes': {'en': ['example']}}
        errors, report = discovery.inspect(self.root, registry)
        self.assertEqual(len(errors), 2)
        self.assertEqual(report['priorityContextualIncoming'], {SITE + self.article: 0})

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.article = '/en/posts/example/'
        self.page('/en/', ['/en/archive/'])
        self.page('/en/archive/', [self.article])
        self.page(self.article, [])
        self.sitemap(['/en/', '/en/archive/', self.article])

    def page(self, path, links, extra=''):
        file = self.root / path.strip('/') / 'index.html'
        file.parent.mkdir(parents=True, exist_ok=True)
        language = path.strip('/').split('/')[0]
        url = SITE + quote(path, safe='/')
        file.write_text(f'<html lang="{language}"><head><link rel="canonical" href="{url}">{extra}</head><body>'
                        + ''.join(f'<a href="{href}">Link</a>' for href in links) + '</body></html>')

    def sitemap(self, paths):
        (self.root / 'sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
            + ''.join('<url><loc>' + SITE + quote(path, safe='/') + '</loc></url>' for path in paths) + '</urlset>')

    def test_all_sitemap_articles_are_reachable_with_at_most_two_link_steps(self):
        errors, report = discovery.inspect(self.root)
        self.assertEqual(errors, [])
        self.assertEqual(report['languages']['en']['maxArticleLinkSteps'], 2)
        self.assertEqual(report['languages']['en']['reachableSitemapURLs'], 3)

    def test_noindex_search_is_allowed_but_links_to_empty_lists_fail(self):
        self.page('/en/search/', [], '<meta name="robots" content="noindex">')
        self.page('/en/tags/', [], '<meta name="robots" content="noindex">')
        file = self.root / 'en/tags/index.html'
        file.write_text(file.read_text().replace('</body>', '<div class="empty">Empty</div></body>'))
        self.page('/en/', ['/en/archive/', '/en/search/', '/en/tags/'])
        errors, report = discovery.inspect(self.root)
        self.assertTrue(any('empty noindex' in error for error in errors))
        self.assertEqual(report['emptyDestinationLinks'], 1)

    def test_other_language_menus_cannot_hide_a_missing_same_language_route(self):
        self.page('/ko/', ['/en/archive/'])
        self.page('/ko/posts/example/', [])
        self.sitemap(['/en/', '/en/archive/', self.article, '/ko/', '/ko/posts/example/'])
        errors, _ = discovery.inspect(self.root)
        self.assertTrue(any('/ko/posts/example/' in error and 'not reachable' in error for error in errors))

    def test_noindex_and_redirect_shortcuts_cannot_count_as_public_discovery_paths(self):
        for extra in ['<meta name="robots" content="noindex">', '<meta http-equiv="refresh" content="0;url=/en/posts/example/">']:
            self.page('/en/archive/', [self.article], extra)
            errors, _ = discovery.inspect(self.root)
            self.assertTrue(any('not reachable' in error for error in errors))

    def test_long_chain_fails_even_when_the_article_is_eventually_reachable(self):
        self.page('/en/archive/', ['/en/more/'])
        self.page('/en/more/', [self.article])
        errors, _ = discovery.inspect(self.root)
        self.assertTrue(any('more than two' in error for error in errors))

    def test_native_unicode_paths_are_included_and_fragments_keep_the_same_page(self):
        path = '/en/tags/한글/'
        self.page(path, [self.article])
        self.page('/en/', [path + '#year', '/en/archive/'])
        self.sitemap(['/en/', '/en/archive/', self.article, path])
        errors, report = discovery.inspect(self.root)
        self.assertEqual(errors, [])
        self.assertEqual(report['publicPages'], 4)
        file = self.root / 'en/tags/한글/index.html'
        self.assertEqual(emitted_url(self.root, file), SITE + '/en/tags/%ED%95%9C%EA%B8%80/')

    def test_empty_duplicate_and_invalid_namespace_sitemaps_fail(self):
        self.sitemap([])
        self.assertTrue(discovery.inspect(self.root)[0])
        self.sitemap(['/en/', '/en/'])
        self.assertTrue(discovery.inspect(self.root)[0])
        (self.root / 'sitemap.xml').write_text('<urlset/>')
        with self.assertRaises(ValueError):
            discovery.inspect(self.root)


if __name__ == '__main__':
    unittest.main()
