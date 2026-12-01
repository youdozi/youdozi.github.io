---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-28-free-deployment-guide",
  "routeSlug": "2026-11-28-free-deployment-guide",
  "kind": "post",
  "title": "Kostenloses Hosting für statische Websites, Backend-APIs und PostgreSQL",
  "description": "Build-Limits, der erste Aufruf nach einer Pause und die Lebensdauer von Datenbanken helfen bei der Wahl des Hostings für Blogs, Notiz-Apps und Demos.",
  "categories": [
    "tips"
  ],
  "tags": [
    "deployment",
    "hosting",
    "postgresql"
  ],
  "sourcePath": "src/content/posts/en/2026-11-28-free-deployment-guide.md",
  "sourceSha256": "8b6f302b3bd4d67cfdab89aa5df44a86110c0736e0b41d0ef84481ef2117ef87",
  "draftSha256": "31b556df88ed1ada3849777526ffd5714bb6689e84a19bc838a9aee813bf9552",
  "manifestPath": ".pipeline/technical-translations/batch-160/manifest.json",
  "manifestSha256": "0cbc43dd7bf2dd3032e888a7dc64a435e3e08fe3aceb38f344fcb0cd1202dd16",
  "publishedAt": "2026-11-28T07:59:07.913Z",
  "updatedAt": "2026-11-28T07:59:07.913Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 230,
    "approvedAt": "2026-11-28T07:59:07.913Z",
    "basis": "Explicit item 160 approval to publish the free deployment comparison in all nine site languages. Original publication approval is recorded in PR #230. The owner-requested editorial revision and updated hashes are submitted for review in PR #250."
  }
}
---

Wähle das kostenlose Hosting danach aus, was dein Projekt ausführen muss. Ein statisches Blog braucht Platz für die Build-Dateien, eine API eine passende Laufzeitumgebung. Bei PostgreSQL zählen der Speicherplatz und die Frage, wie lange die Daten verfügbar bleiben.

Vergleiche in den Tabellen die Build-Limits, das Wiederanlaufen nach einer Pause und die Bedingungen, unter denen eine Datenbank pausiert oder abläuft.

**Grundlage sind die offiziellen Dokumentationen und Preislisten vom 28. November 2026. Die Konfigurationen sind Beispiele. Wir haben keine Konten angelegt, Beispiele bereitgestellt oder Antwortzeiten gemessen.**

## Bei statischen Websites zählt das Build-Ergebnis

Entstehen die Seiten schon beim Build, wie bei einem Astro-Blog oder HTML-Portfolio, genügt statisches Hosting. Für die Wahl sind Dateigröße, Build-Häufigkeit und Verwendungszweck entscheidend.

| Dienst | Geeignete Projekte | Bedingungen im kostenlosen Tarif |
| --- | --- | --- |
| GitHub Pages | Blogs, Projektdokumentation und Portfolios in öffentlichen Repositorys | Die veröffentlichte Website darf bis zu 1 GB groß sein. Für die Bandbreite gilt ein weiches Limit von 100 GB pro Monat. Für Websites, die vorrangig dem Betrieb eines Onlinehandels oder der Bereitstellung kommerzieller SaaS dienen, gelten Nutzungsbeschränkungen. [Limits von GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) |
| Cloudflare Pages | Statische Astro- oder Vite-Sites, Projekte mit Vorschau pro Branch | 500 Builds pro Monat, 1 Build gleichzeitig, höchstens 25 MiB pro Datei. Für Zugriffe auf statische Dateien ohne Aufruf von Functions gibt es kein Anfragelimit. [Pages-Limits](https://developers.cloudflare.com/pages/platform/limits/) · [Abrechnung für statische Dateien und Functions](https://developers.cloudflare.com/pages/functions/pricing/) |
| Vercel Hobby | Private, nichtkommerzielle Next.js-Projekte | Statische Seiten und Functions lassen sich im selben Projekt bereitstellen. Zu prüfen sind die zulässige Nutzung von Hobby und der Verbrauch der Functions. [Hobby-Tarif](https://vercel.com/docs/plans/hobby) · [Fair-Use-Richtlinien](https://vercel.com/docs/limits/fair-use-guidelines) · [Preise von Vercel](https://vercel.com/pricing) |

Wer Beiträge wie in diesem Blog vorab baut, kann mit GitHub Pages einsteigen. Wie wir den Build von der Veröffentlichung getrennt haben, beschreibt ein früherer Beitrag. [Von der automatischen Veröffentlichung mit Jekyll zur Prüfung von Entwurfs-PRs mit Astro](../2026-04-07-jekyll-github-actions-content-pipeline/)

## Wie soll die Backend-API laufen?

| Dienst | Geeignete APIs | Bedingungen im kostenlosen Tarif |
| --- | --- | --- |
| Cloudflare Workers | Schlanke HTTP-APIs, die Eingaben prüfen, Daten abfragen und JSON zurückgeben | 100.000 Anfragen pro Tag und 10 ms CPU-Zeit pro Anfrage. Gezählt wird die Zeit der Codeausführung ohne Wartezeiten auf Netzwerkantworten. Pages Functions nutzen dasselbe kostenlose Anfragekontingent. [Workers-Limits](https://developers.cloudflare.com/workers/platform/limits/) · [Preise für Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/) |
| Render Free Web Service | Demos mit einem HTTP-Serverprozess, etwa mit FastAPI oder Express | Nach 15 Minuten ohne eingehenden Verkehr stoppt der Dienst. Die nächste Anfrage startet ihn erneut. Laut Render dauert das etwa eine Minute. Jeder Workspace erhält monatlich 750 kostenlose Instanzstunden. Lokale Dateiänderungen gehen bei Neustart, erneutem Deployment oder Wechsel in den Ruhezustand verloren. [Kostenloses Hosting bei Render](https://render.com/docs/free) |

Was passiert mit der Python-Notiz-App aus dem früheren Beitrag auf Render? Selbst wenn `GET /health` erfolgreich antwortet, können Notizen in einer lokalen SQLite-Datei nach einer Ruhephase mit anschließendem Neustart verschwunden sein. Für die dauerhafte Speicherung empfiehlt sich eine externe PostgreSQL-Datenbank. Nach dem Neustart sollte dieselbe Notiz wieder abrufbar sein. [Die Notiz-App selbst hosten](../2026-11-28-self-hosting-ai-notes/) · [Dateisystem bei Render](https://render.com/docs/free#local-files-lost-on-redeploy)

## Bei PostgreSQL auf Speicherplatz und Ruhephasen achten

| Dienst | Kostenlos enthalten | Folgen einer Nutzungspause |
| --- | --- | --- |
| Neon Free | 1 GB PostgreSQL-Speicher und monatlich 100 CU-Stunden Rechenleistung pro Projekt | Nach 5 Minuten ohne Aktivität stoppt die Recheninstanz und startet bei der nächsten Abfrage automatisch. Ist das monatliche Rechenkontingent erschöpft, bleibt sie bis zum nächsten Abrechnungszeitraum oder einem Upgrade angehalten. [Preise von Neon](https://neon.com/pricing) |
| Supabase Free | 500 MB Datenbankspeicher pro Projekt sowie verwaltetes PostgreSQL, Auth und die Data API | Bei geringer Datenbankaktivität über 7 Tage kann das Projekt pausiert werden. Im Dashboard lässt es sich wieder aktivieren. [Preise von Supabase](https://supabase.com/pricing) · [Projektpausen](https://supabase.com/docs/guides/platform/free-project-pausing) |
| Render Free Postgres | 1 kostenlose Datenbank pro Workspace mit 1 GB Speicher | Die Datenbank läuft unabhängig von ihrer Nutzung 30 Tage nach der Erstellung ab. Ohne Upgrade innerhalb von 14 Tagen nach Ablauf löscht Render die Daten. [Kostenloses PostgreSQL bei Render](https://render.com/docs/free#free-postgres) |

Wer einen eigenen API-Server betreiben und direkt SQL schreiben will, kann zuerst Neon prüfen. Für Projekte, die zusätzlich eine Anmeldung und eine API für Datenabfragen benötigen, bietet sich Supabase an. Bei Aufrufen der Supabase Data API aus dem Browser kommt ein öffentlicher Schlüssel zum Einsatz. Richtlinien für Row-Level Security (RLS) legen fest, welche Zeilen die jeweiligen Nutzer lesen und schreiben dürfen. Die Datenbank-Verbindungszeichenfolge und geheime Administratorschlüssel gehören auf den Server. [API-Schlüssel von Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [Row-Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Passende Kombinationen je nach Projekt

![Oberfläche im Browser · Cloudflare Pages → API für Notizen · Workers → Gespeicherte Notizen · Neon PostgreSQL](/assets/diagrams/technical/de-2026-11-28-free-deployment-guide.svg)

- **Technisches Blog oder Dokumentationsseite.** Nur das Build-Ergebnis auf GitHub Pages oder Cloudflare Pages veröffentlichen.
- **Schlanke Notiz-App.** Die Oberfläche auf Cloudflare Pages, die API auf Workers und die Daten auf Neon unterbringen. Nach einer längeren Pause einen Ladehinweis anzeigen, bis die erste Abfrage abgeschlossen ist.
- **Demo einer vorhandenen Python-API.** Den Server auf Render betreiben und die Daten auf Neon speichern. Vor der Vorführung die Antwortzeit des ersten Aufrufs nach einer Pause prüfen und kontrollieren, ob die Daten ein erneutes Deployment überstehen.
- **Privates Projekt mit Anmeldung.** Die Oberfläche auf Cloudflare Pages bereitstellen und mit Supabase Auth und der Data API verbinden. Mit zwei Konten prüfen, dass keines die Notizen des anderen lesen oder bearbeiten kann.

Sobald die Startseite lädt, **einen neuen Datensatz speichern, die API erneut bereitstellen und denselben Datensatz wieder abrufen**. Werden die Daten nach der Demo noch gebraucht, auch das Ablaufdatum des kostenlosen Tarifs und die Exportmöglichkeiten prüfen.

## Weitere Beiträge

- [Auf kostenlose Kontingente und Backups vorbereitet sein](../2026-12-01-free-hosting-zero-cost/)
- [Die Notiz-App mit Cloudflare Workers und Neon deployen](../2026-11-28-cloudflare-workers-neon-notes/)
