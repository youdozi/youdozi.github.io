"""Read canonical JSON frontmatter for the translation publication checks."""
from datetime import datetime, timezone
import json
from pathlib import Path


def technical_records(base):
    records = {}
    for path in sorted((Path(base) / 'src/content/technical-translations').glob('*/*.md')):
        parts = path.read_text().split('---\n', 2)
        if len(parts) != 3 or parts[0] or not parts[1].strip().startswith('{'):
            raise ValueError('Expected canonical technical publication JSON frontmatter')
        data = json.loads(parts[1])
        if data.get('state') != 'approved' or data.get('kind') != 'post':
            raise ValueError('Unapproved technical publication')
        url = f"/{data['language']}/posts/{data['routeSlug']}/"
        if url in records: raise ValueError('Duplicate technical publication URL')
        body = parts[2]
        supplement = Path(base) / 'src/content/article-supplements' / f"{data['routeSlug']}-{data['language']}.md"
        if supplement.is_file():
            _, metadata, extra_body = supplement.read_text().split('---\n', 2)
            data['updatedAt'] = json.loads(metadata)['updatedAt']
            body = body.rstrip() + '\n\n' + extra_body.lstrip()
        records[url] = {**data, 'body': body}
    return records


def localized_post_records(base, languages):
    records = {}
    for language in set(languages) - {'en', 'ko'}:
        for path in (base / 'src/content/posts' / language).rglob('*.md'):
            post = json.loads(path.read_text().split('---\n', 2)[1])
            section = 'digest' if post['kind'] == 'digest' else 'posts'
            records[f"/{post['language']}/{section}/{post['routeSlug']}/"] = post
    return records


def digest_feed_record(base, slug, record):
    path = base / 'src/content/renewal-supplements' / f"{slug}-{record['language']}.md"
    if not path.is_file():
        return record
    metadata = json.loads(path.read_text().split('---\n', 2)[1])
    return {**record, 'updatedAt': metadata['updatedAt']}


def feed_date(record):
    date = datetime.fromisoformat((record.get('updatedAt') or record['publishedAt']).replace('Z', '+00:00'))
    return date if date.tzinfo else date.replace(tzinfo=timezone.utc)
