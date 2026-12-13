---
updatedAt: "2026-12-13T08:29:17Z"
description: "Verify which synthetic advisories match a filter and how sorting reorders those matches."
---

When checking a repository advisory list, compare the set of IDs left by the filters and the order in which they appear. In this fictional list of five advisories, four match RubyGems and three also match high severity. Sorting those three newest first changes the second row.

On May 6, GitHub announced that you could search repository advisories from the Security tab and named `sort`, `package`, `ecosystems`, and `severity`. The announcement uses `ecosystems` in its text and `ecosystem:rubygems` in its screenshot. Current GitHub documentation describes how to work with draft and published repository advisories. The offline SQL below illustrates selection and ordering with its own rules. GitHub's query parsing and default sort are outside the example. [May 6 announcement](https://github.blog/changelog/2026-05-06-search-and-filter-bar-for-repository-security-advisories) · [Repository security advisories documentation](https://docs.github.com/en/code-security/concepts/vulnerability-reporting-and-management/repository-security-advisories) · [May 7 digest entry in Korean](/ko/digest/2026-05-07/#3-search-and-filter-bar-for-repository-security-advisories)

## Check filtering and sorting separately

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Five synthetic advisories → Select by ecosystem and severity → Display by ID or by day" style="max-width:100%;height:auto;color:inherit"><title>Five synthetic advisories → Select by ecosystem and severity → Display by ID or by day</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Five synthetic advisories</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Select by ecosystem and severity</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Display by ID or by day</text></svg><figcaption>Adding a severity filter reduces the set. Changing only the sort changes the row order.</figcaption></figure>

In this fictional list, A2 is high severity but belongs to npm. A3 belongs to RubyGems but is moderate. For this example, newest first means larger day numbers come first. IDs break ties on the same day, as with A1 and A5.

~~~python
import sqlite3

with sqlite3.connect(":memory:") as db:
    db.execute("CREATE TABLE advisory (id TEXT, ecosystem TEXT, severity TEXT, day INTEGER)")
    db.executemany("INSERT INTO advisory VALUES (?, ?, ?, ?)", [
        ("A1", "rubygems", "high", 2),
        ("A2", "npm", "high", 4),
        ("A3", "rubygems", "moderate", 3),
        ("A4", "rubygems", "high", 1),
        ("A5", "rubygems", "high", 2),
    ])
    filtered = "SELECT id FROM advisory WHERE ecosystem = ? AND severity = ?"
    checks = [
        ("ecosystem only", "SELECT id FROM advisory WHERE ecosystem = ? ORDER BY id",
         ("rubygems",)),
        ("high by ID", filtered + " ORDER BY id", ("rubygems", "high")),
        ("high newest first", filtered + " ORDER BY day DESC, id", ("rubygems", "high")),
        ("critical", filtered + " ORDER BY id", ("rubygems", "critical")),
    ]
    for label, query, values in checks:
        print(f"{label}: {[row[0] for row in db.execute(query, values)]}")
~~~

Running `python3 github-security-advisory-search.py` on Python 3.13 produced this output. SQLite stores the rows in memory.

~~~text
ecosystem only: ['A1', 'A3', 'A4', 'A5']
high by ID: ['A1', 'A4', 'A5']
high newest first: ['A1', 'A5', 'A4']
critical: []
~~~

When working with a real list, record the original filters and sort for the same repository. Change one filter at a time and compare the IDs. If the result is empty, check the selected package or ecosystem, severity, and viewing permissions. The empty critical result in this example applies to these five rows.
