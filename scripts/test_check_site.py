import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import check_site


class SiteLinks(unittest.TestCase):
    def test_shared_targets_still_check_each_fragment_and_relative_base(self):
        script = Path(__file__).with_name('check_site.py').resolve()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'src/lib').mkdir(parents=True)
            (root / 'src/lib/locales.json').write_text('{"locales":["en","ko"]}')
            for lang in ('en', 'ko'):
                page = root / 'dist' / lang
                page.mkdir(parents=True)
                (page / 'search-index.json').write_text('[]')
                (page / 'index.html').write_text(
                    f'<html lang="{lang}"><link rel="canonical" href="/{lang}/">'
                    '<h1 id="title">Title</h1><a href="/en/#title">OK</a>'
                    '<a href="/en/#missing">Broken</a><img src="local.svg"></html>')
            (root / 'dist/ko/raw.html').write_text(
                '<html lang="ko"><link rel="canonical" href="/ko/raw.html"><h1>Raw</h1>'
                '<p>See [docs](<a href="https://example.com/a">https://example.com/a</a> here.</p></html>')
            (root / 'dist/en/local.svg').touch()
            (root / 'dist/en/unclosed.html').write_text(
                '<html lang="en"><link rel="canonical" href="/en/unclosed.html"><h1>Open</h1><p><code>x</p></html>')
            (root / 'dist/favicon.ico').write_bytes((script.parent.parent / 'public/favicon.ico').read_bytes())
            result = subprocess.run([sys.executable, '-B', script], cwd=root,
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(result.stdout.count('missing anchor /en/#missing'), 2)
            self.assertIn('ko/index.html: missing target local.svg', result.stdout)
            self.assertIn('ko/raw.html: Markdown link shown as text: See [docs](https://example.com/a here.', result.stdout)
            self.assertIn('en/unclosed.html: unclosed code, pre, script, style, svg element', result.stdout)
            self.assertEqual(result.stdout.count('[error]'), 5)

    def page(self, html):
        page = check_site.Page()
        page.feed(html)
        page.close()
        return page

    def raw_links(self, html):
        return self.page(html).raw_links()

    def test_unclosed_link_is_reported_with_its_whole_sentence(self):
        # The renderer turns the bare URL into a link of its own, together with the text that touches it.
        url = 'https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md#git-options에'
        self.assertEqual(
            self.raw_links('<p>Other paragraph.</p><li>첫 커밋의 <code>base</code> 한 줄뿐입니다. '
                           f'[문서](<a href="{url}">{url}</a> 나온 대로 읽습니다.</li>Next.'),
            [f'첫 커밋의 `…` 한 줄뿐입니다. [문서]({url} 나온 대로 읽습니다.'])

    def test_broken_links_and_images_are_found_in_any_text(self):
        for text in (
            '[docs](https://example.com/a b)', '[docs](&lt;https://example.com/a is open.', '[docs](\nHTTPS://example.com/a',
            '[docs](ftp://example.com/a', '[docs](mailto:a@example.com is open.', 'docs](https://example.com/a)',
            '[<strong>docs</strong>](https://example.com/a', '[<a href="/">b</a>](https://example.com/a',
            '<a href="/">[docs](https://example.com/a</a>',
            '<a href="https://a.example">https://a.example](</a><a href="https://a.example/x">https://a.example/x</a> b)',
            'docs](/en/a/)', 'docs](#options)', 'docs](../guide.md)',
            '[docs](/en/posts/a/ is open.', '[docs](/en/a/ is open (really).', '[docs](#part is open.', '[docs](../guide.md is open.',
            '[docs](./guide is open.', '[docs](guide/setup.md is open.', '[docs](guide.html is open.', '[docs](www.example.com is open.',
            '![diagram](/assets/a b.svg)', '![diagram](그림 1.png)', '![a [b] c](diagram 1.PNG "Title")',
            '![<svg><path/></svg>d](a b.png)', '<span>[docs]</span>(/en/a/)',
        ):
            for start, end in (('<p>', '</p>'), ('<table><tr><td>', '</td><td>x</td></tr></table>'), ('</code></p>', '')):
                with self.subTest(text=text, start=start):
                    self.assertEqual(len(self.raw_links(start + text + end)), 1)

    def test_code_is_not_searched(self):
        for html in (
            '<p>Write <code>[docs](https://example.com/a</code> here.</p>',
            '<pre><code><span>[docs]</span><span>(https://example.com/a</span>\n![x](/a b.png)</code> [d](/a b</pre>',
            '<script>f["](/a"]</script><style>a::after{content:"](/a"}</style><svg><text>[a](/b</text></svg>',
            '<p>[<code>name</code>](<code>/path</code>)</p>',
        ):
            with self.subTest(html=html):
                self.assertEqual(self.raw_links(html), [])
                self.assertEqual(self.page(html).code, 0)
        # Without this count an unclosed element would silently hide the rest of the page.
        self.assertTrue(self.page('<p><code>x</p><p>[docs](/a b</p>').code)

    def test_ordinary_sentences_are_not_links(self):
        for text in (
            'f[0](x, y), a[i][j], matrix[1](2.5), [1] (https://example.com/a) and “[quoted]”(note)!',
            'It works![1](see the note below)', '太好了![1](见下文 说明)', 'callbacks![name](x, y) and vec![a, b](x, y)',
            'Fixed the scan [regression](#463 and #462).', '[BUG](#123)', '[disk](/dev/sda1 and /dev/sdb1)',
            '[disk](/dev/sda1 (boot) and /dev/sdb1)', '[disk](/dev/sda1<br>and /dev/sdb1)', '[flag](/v or /verbose)',
            '[설정](README.md 참고)을 확인합니다.', '[Smith 2020](paper.pdf, p. 4)', '[Office](Tel: 02-1234-5678)',
            '[Node](www.nodejs.org 참고)', '[docs]</p><p>(https://example.com/a)',
            '<a href="https://example.com/a">[1]</a>(<a href="https://example.com/a">https://example.com/a</a>)',
            '<a href="https://example.com/a_(b)">docs [1]</a>(#2 below)',
        ):
            with self.subTest(text=text):
                self.assertEqual(self.raw_links(f'<p>{text}</p>'), [])
