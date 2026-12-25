#!/usr/bin/env python3
"""Check emitted HTML references and migration coverage without network access."""
from technical_publications import technical_records
from functools import cache
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote, urljoin
import json
import re

ROOT = Path('dist').resolve()
SITE = 'https://youdozi.github.io'
LANGUAGES = json.loads(Path('src/lib/locales.json').read_text())['locales']

CODE = frozenset(('pre', 'code', 'script', 'style', 'svg'))
INLINE = frozenset(('a', 'abbr', 'b', 'cite', 'del', 'em', 'i', 'img', 'ins', 'kbd', 'mark', 'q', 's', 'small', 'span',
                    'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr'))
BLOCK = '\0'  # Marks where a paragraph, list item or table cell starts or ends.
LINK_END = '\x01'  # Keeps a finished link followed by "(...)" from looking like "](...".
# A finished link leaves no "](" behind, so these find one that did not parse.
# Prose can put brackets side by side too: "[disk](/dev/sda1 or /dev/sdb1)", "Done![1](see a, b)".
# Only a web or mail address is enough on its own. Other targets need more evidence.
RAW_LINK = re.compile(r'''
    \]\(\x01?\s*<?(?: https?:// | ftp:// | mailto: )
    # A whole path or anchor without spaces, such as "docs](/en/a/)". "(#123)" may be an issue number.
  | \]\(\s*(?: \.{0,2}/ | \#(?!\d+\)) )[^\s()]+\)
    # A path, anchor or file name whose parenthesis never closes.
  | \]\(\x01?\s*<?(?: \.{0,2}/ | \# | www\. | [\w%.~-]+(?:/[\w%.~-]+)*\.(?:md|html?|pdf|zip|svg|png|jpe?g|gif|webp|avif)\b )
        (?! [^()]*(?:\([^()]*\)[^()]*)*\) )
    # An image file, even when a space in its name broke the link.
  | !\[[^][]*(?:\[[^][]*\][^][]*)*\]\([^()]*\.(?:svg|png|jpe?g|gif|webp|avif)(?:\s+["'“‘][^()]*)?\s*\)
''', re.VERBOSE | re.IGNORECASE)


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.text = []
        self.code = 0
        self.references = []
        self.ids = set()
        self.lang = None
        self.canonical = []
        self.h1 = 0

    def handle_starttag(self, tag, attrs):
        if tag in CODE:
            if not self.code:
                self.text.append('`…`')
            self.code += 1
        elif not self.code and tag not in INLINE:
            self.text.append('\n' if tag == 'br' else BLOCK)
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.add(attrs['id'])
        if tag == 'html':
            self.lang = attrs.get('lang')
        if tag == 'h1':
            self.h1 += 1
        for key in ('href', 'src'):
            if attrs.get(key):
                self.references.append(attrs[key])
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.canonical.append(attrs.get('href'))

    def handle_endtag(self, tag):
        if tag in CODE:
            self.code = max(0, self.code - 1)
        elif not self.code and tag == 'a':
            self.text.append(LINK_END)
        elif not self.code and tag not in INLINE:
            self.text.append(BLOCK)

    def handle_data(self, data):
        if not self.code:
            self.text.append(data)

    def raw_links(self):
        """Return the text around each Markdown link that readers would see as source."""
        # Joining the text hides tags, such as an automatic link inside a broken one.
        found = []
        for block in ''.join(self.text).split(BLOCK):
            if '](' in block:
                for match in RAW_LINK.finditer(block):
                    # Show the whole address, then the words after it.
                    end = re.compile(r'\S*').match(block, match.end()).end()
                    context = block[max(0, match.start() - 60):end + 60].replace(LINK_END, '')
                    found.append(' '.join(context.split()))
        return found


def main():
    errors = []
    favicon = ROOT / 'favicon.ico'
    if not favicon.is_file():
        errors.append('missing root favicon.ico')
    else:
        with favicon.open('rb') as icon:
            header = icon.read(6)
        if len(header) != 6 or header[:4] != b'\x00\x00\x01\x00' or header[4:] == b'\x00\x00':
            errors.append('favicon.ico: expected an ICO header with at least one image')
    expected_languages = {'en', 'ko'} | {json.loads(p.read_text())['language'] for p in Path('src/content/translations').glob('*.json')}
    expected_languages.update(record['language'] for record in technical_records(Path('.')).values())
    for lang in LANGUAGES:
        if (ROOT/lang/'index.html').exists() != (lang in expected_languages):
            errors.append(f'{lang}: language routes must match approved translations')
    pages = {}
    for file in ROOT.rglob('*.html'):
        if file.parent == ROOT and (
            file.name.startswith(('google', 'naver')) or re.fullmatch(r'yandex_[0-9a-f]{16}\.html', file.name)
        ):
            continue  # Search-engine ownership files intentionally contain only verification text.
        page = Page(); page.feed(file.read_text(encoding='utf-8')); page.close()
        errors.extend(f'{file.relative_to(ROOT)}: Markdown link shown as text: {context}' for context in page.raw_links())
        if page.code:
            # Everything after it was skipped as code, so the search above is incomplete.
            errors.append(f'{file.relative_to(ROOT)}: unclosed {", ".join(sorted(CODE))} element')
        page.text.clear()
        pages[file] = page
        if page.lang not in LANGUAGES:
            errors.append(f'{file.relative_to(ROOT)}: missing language')
        if len(page.canonical) != 1:
            errors.append(f'{file.relative_to(ROOT)}: must have exactly one canonical')
        if file.name != '404.html' and any(lang in file.relative_to(ROOT).parts[:1] for lang in LANGUAGES) and page.h1 != 1:
            errors.append(f'{file.relative_to(ROOT)}: expected one h1, found {page.h1}')
    # The sealed dist tree is immutable during this pass. Keep relative URLs
    # page-specific and share filesystem lookups across repeated menu links.
    @cache
    def destination(path):
        dest = ROOT / unquote(path).lstrip('/')
        if dest.is_dir():
            dest /= 'index.html'
        return dest if dest.is_file() else None

    for file, page in pages.items():
        base = SITE + '/' + file.relative_to(ROOT).as_posix()
        for ref in page.references:
            target = urlsplit(urljoin(base, ref))
            if target.scheme not in ('http', 'https') or target.netloc != 'youdozi.github.io':
                continue
            dest = destination(target.path)
            if dest is None:
                errors.append(f'{file.relative_to(ROOT)}: missing target {ref}')
            elif target.fragment and dest in pages and unquote(target.fragment) not in pages[dest].ids:
                # Old taxonomy fragments are preserved separately in the migration redirects.
                errors.append(f'{file.relative_to(ROOT)}: missing anchor {ref}')
    for lang in LANGUAGES:
        if lang not in expected_languages and (ROOT/lang).exists():
            errors.append(f'{lang}: unpublished language has public output')
    ko = json.loads((ROOT/'ko/search-index.json').read_text())
    en = json.loads((ROOT/'en/search-index.json').read_text())
    indexes = {lang: json.loads((ROOT/lang/'search-index.json').read_text()) for lang in LANGUAGES if (ROOT/lang/'search-index.json').exists()}
    urls = [e['url'] for index in indexes.values() for e in index]
    if len(urls) != len(set(urls)):
        errors.append('duplicate article URLs in search indexes')
    legacy_count = len(list(Path('_posts').rglob('*.markdown')))
    examples = sum('reviewStatus: \"example\"' in p.read_text() for p in Path('src/content/posts/ko').glob('*.md'))
    if len(ko) + examples < legacy_count:
        errors.append(f'migration lost entries: {len(ko)} < {legacy_count}')
    # No build tools, source archives or evidence audit logs in the published tree.
    for name in ('scripts', '_posts', '.pipeline', 'Gemfile', 'package.json'):
        if (ROOT/name).exists():
            errors.append(f'non-public source included: {name}')
    for error in sorted(set(errors)):
        print('[error]', error)
    if not errors:
        counts = ', '.join(f'{lang}: {len(index)}' for lang, index in indexes.items())
        print(f'[ok] Published language indexes: {counts}')
        print(f'[ok] {len(pages)} HTML pages; {len(ko)} Korean / {len(en)} English listed entries; {examples} unlisted examples; internal links, images and anchors verified.')
    return int(bool(errors))


if __name__ == '__main__':
    raise SystemExit(main())
