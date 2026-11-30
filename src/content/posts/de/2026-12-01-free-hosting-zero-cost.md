---
{
  "title": "Eine Website für 0 € im Monat starten — mit GitHub Pages, Cloudflare und kostenloser Datenbank",
  "description": "Statisches Hosting fürs Blog oder Workers mit D1 oder Neon für eine App, die Daten speichert. Vergleiche die kostenlosen Kontingente und plane Backups ein.",
  "language": "de",
  "translationKey": "2026-12-01-free-hosting-zero-cost",
  "routeSlug": "2026-12-01-free-hosting-zero-cost",
  "kind": "post",
  "publishedAt": "2026-12-01T00:14:59+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "deployment",
    "hosting",
    "postgresql"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Die kostenlosen Kontingente wurden anhand offizieller Dokumentationen und Preislisten geprüft. Das Beispiel zur Speicherbestätigung wurde lokal ausgeführt.",
  "reviewSources": [
    "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages",
    "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits",
    "https://developers.cloudflare.com/pages/platform/limits/",
    "https://developers.cloudflare.com/d1/",
    "https://developers.cloudflare.com/workers/platform/limits/",
    "https://developers.cloudflare.com/pages/functions/pricing/",
    "https://developers.cloudflare.com/d1/platform/pricing/",
    "https://developers.cloudflare.com/d1/platform/limits/",
    "https://neon.com/docs/introduction/plans",
    "https://neon.com/pricing",
    "https://developers.cloudflare.com/workers/configuration/secrets/",
    "https://developers.cloudflare.com/d1/best-practices/import-export-data/",
    "https://developers.cloudflare.com/pages/get-started/git-integration/"
  ]
}
---

Für ein persönliches Blog, eine Dokumentation oder ein Portfolio genügt **GitHub Pages oder Cloudflare Pages**. Soll die Anwendung Notizen oder Lesezeichen speichern, bietet sich **Cloudflare Pages + Workers Free + D1 Free** an. Für Anwendungen, die bereits PostgreSQL nutzen, kommt **Cloudflare Pages + Workers Free + Neon Free** infrage.

Mit der vom Hoster bereitgestellten Adresse sparst du die Kosten für eine eigene Domain. Ist das kostenlose Build-Kontingent aufgebraucht, kann sich das nächste Deployment verzögern. Erreicht die API oder die Datenbank ein Limit, kann das Speichern auch in einer bereits veröffentlichten App fehlschlagen.

| Kombination | Zuerst prüfen |
| --- | --- |
| GitHub Pages oder Cloudflare Pages | Anzahl der Builds und Nutzungsbedingungen |
| Cloudflare Pages + Workers Free + D1 Free | Tägliche API-Anfragen sowie gelesene und geschriebene Zeilen |
| Cloudflare Pages + Workers Free + Neon Free | Tägliche API-Anfragen sowie monatlicher Rechenverbrauch und Datentransfer der Datenbank |

**Stand der Tarifprüfung ist der 1. Dezember 2026.** Die folgenden Verbrauchswerte sind Rechenbeispiele. Es gab kein neues Cloud-Deployment und keinen Lasttest.

## 1. Statisches Hosting für Blogs und Dokumentation

Veröffentliche die HTML-, CSS- und JavaScript-Dateien, die Astro oder Hugo beim Build erzeugen. Für einen neuen Beitrag genügt ein Git-Commit mit anschließendem Deployment. Eine eigene Datenbank ist dafür überflüssig. Die Anbieter stellen Adressen wie `username.github.io` oder `project.pages.dev` bereit. Der Build-Dienst von Cloudflare Pages Free erlaubt 500 Builds im Monat. [Über GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Limits von Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) · [Deployment per Git-Integration](https://developers.cloudflare.com/pages/get-started/git-integration/)

GitHub Pages verbietet den Betrieb eines Onlinegeschäfts und das Hosting von E-Commerce-Websites. Das gilt auch für Websites, deren Hauptzweck darin besteht, kommerzielle Transaktionen zu ermöglichen oder kommerzielle SaaS anzubieten. [Nutzungsgrenzen von GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 2. Notizen mit Workers und D1 speichern

Pages liefert die statische Oberfläche aus. Der Worker verarbeitet `GET /api/notes` für die Liste und speichert mit `POST /api/notes` in der SQLite-basierten Datenbank D1. Die Oberfläche soll auch bei einem API-Ausfall erreichbar bleiben. Zeige unterschiedliche Meldungen an, wenn die Liste nicht geladen werden kann oder das Speichern unbestätigt bleibt. [Über D1](https://developers.cloudflare.com/d1/)

Workers Free lässt pro Konto täglich 100.000 Anfragen zu. Anfragen an Pages Functions werden auf dasselbe Kontingent angerechnet. Es wird um Mitternacht UTC (9 Uhr koreanischer Zeit) zurückgesetzt. Überschreitet ein Worker das Limit, gibt er den Fehler `1027` zurück. [Workers-Limits](https://developers.cloudflare.com/workers/platform/limits/) · [Preise für Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/)

D1 Free erlaubt pro Konto und Tag 5 Millionen gelesene und 100.000 geschriebene Zeilen. Der Speicher ist auf 500 MB pro Datenbank und 5 GB pro Konto begrenzt. Sobald eines der Tageslimits erreicht ist, schlagen D1-Abfragen fehl. Ist das Speicherlimit erreicht, musst du vor dem Einfügen neuer Daten Platz schaffen. [D1-Preise](https://developers.cloudflare.com/d1/platform/pricing/) · [D1-Limits](https://developers.cloudflare.com/d1/platform/limits/)

Bei 1.000 Listenanfragen am Tag und durchschnittlich 5.000 gelesenen Zeilen pro Abfrage kommen täglich 5 Millionen Zeilen zusammen. Eine Abfrage kann nur 20 Zeilen zurückgeben und dennoch weit mehr Zeilen durchsuchen. Vergleiche für dieselbe Abfrage `meta.rows_read` vor und nach dem Anlegen eines Indexes auf der Filterspalte. Den zusätzlichen Schreibaufwand für die Indexpflege zeigt `meta.rows_written`. [D1-Verbrauchsmetriken](https://developers.cloudflare.com/d1/platform/pricing/)

![Bei HTTP 201 meldet die Anwendung die Notiz als gespeichert. Bei einer anderen Antwort oder einem Netzwerkfehler bleibt der Speichervorgang unbestätigt.](/assets/img/architecture/free-hosting-zero-cost-de.svg)

Das Beispiel zeigt, wie die Oberfläche die API-Antwort auswertet. Die API sendet HTTP 201 erst, wenn die Datenbank das Speichern bestätigt hat. Speichere den Code als `save-note.mjs` und führe `node save-note.mjs` mit Node.js 24 aus. Das Beispiel simuliert HTTP 201, HTTP 503 und einen Netzwerkfehler.

```javascript
async function saveNote(text, request = fetch) {
  try {
    const response = await request('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return response.status === 201 ? 'saved' : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

for (const status of [201, 503]) {
  console.log(await saveNote('Read the limits', async () => new Response(null, { status })));
}
console.log(await saveNote('Read the limits', async () => {
  throw new TypeError('Network error');
}));
```

Die lokale Ausgabe lautete der Reihe nach `saved`, `unconfirmed`, `unconfirmed`.

## 3. Bestehendes PostgreSQL mit Workers und Neon weiterverwenden

Wenn bestehende PostgreSQL-Migrationen, Abfragen und spezielle PostgreSQL-Funktionen erhalten bleiben sollen, kannst du die Datenbank bei Neon hosten und aus Workers darauf zugreifen. Hinterlege die Verbindungszeichenfolge als Worker-Secret. [Secrets für Workers](https://developers.cloudflare.com/workers/configuration/secrets/)

Neon Free umfasst pro Projekt monatlich 100 CU-Stunden, 1 GB PostgreSQL-Speicher und monatlich 5 GB Transfer über das öffentliche Netz. Für PostgreSQL-Speicher gilt außerdem ein Kontolimit von 20 GB. Postgres, Object Storage und Neon Functions teilen sich das Transferkontingent im Projekt. Bei 0,25 CU über 4 Stunden wird 1 CU-Stunde verbraucht. Nach 5 Minuten Inaktivität pausiert die Recheninstanz. Prüfe daher die Antwortzeit der ersten Anfrage beim Wiederanlaufen. Wird die Instanz wegen des Rechen- oder Transferlimits gesperrt, kann auch die Verbindung über `pg_dump` fehlschlagen. [Neon-Tarife und Limits](https://neon.com/docs/introduction/plans) · [Neon-Preise](https://neon.com/pricing)

## Vor dem Deployment

- Prüfe die bereitgestellte Adresse und den gewählten kostenlosen Tarif. Kläre auch die Preise für separat genutzte Domains, E-Mail und Speicher.
- Erfasse die Workers-Anfragen und bei D1 die gelesenen und geschriebenen Zeilen oder bei Neon den Rechenverbrauch und die übertragene Datenmenge. Zeige Erfolg erst an, wenn das Speichern bestätigt ist.
- Exportiere vor Erreichen eines Limits D1 mit `wrangler d1 export` oder PostgreSQL mit `pg_dump`. Stelle das Backup in einer separaten Umgebung wieder her und prüfe die Tabellen und typische Abfragen. Entscheide anhand des tatsächlichen Verbrauchs und der tolerierbaren Ausfallzeit, wann du migrierst oder auf einen kostenpflichtigen Tarif wechselst. [D1 exportieren und importieren](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Exportbedingungen bei Neon](https://neon.com/docs/introduction/plans)

Beginne mit statischem Hosting und ergänze API und Datenbank, sobald Besucher Daten speichern müssen.

## Weitere Beiträge

- [Kostenlose Deployment-Plattformen im Vergleich](/de/posts/2026-11-28-free-deployment-guide/)
- [Eine Notiz-App mit Cloudflare Workers und Neon bauen](/de/posts/2026-11-28-cloudflare-workers-neon-notes/)
