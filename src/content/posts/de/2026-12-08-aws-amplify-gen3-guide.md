---
{
  "title": "Einstieg in AWS Amplify Gen 3 – Eine React-App aus GitHub bereitstellen",
  "description": "Verbinde eine React- und Vite-App auf GitHub mit Amplify Gen 3 und prüfe Build-Ausgabe, Browser-Routing und die Limits des Basic-Tarifs.",
  "language": "de",
  "translationKey": "2026-12-08-aws-amplify-gen3-guide",
  "routeSlug": "2026-12-08-aws-amplify-gen3-guide",
  "kind": "post",
  "publishedAt": "2026-12-08T13:08:22+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "aws",
    "deployment",
    "react",
    "vite"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "Ich habe die offizielle AWS-Dokumentation geprüft und eine React-Beispiel-App lokal mit Node.js 24.13.0 und Vite 8.4.1 gebaut. Die Bereitstellung über die Konsole und die erneute Bereitstellung nach einem Push zu GitHub habe ich in keinem AWS-Konto ausgeführt.",
  "reviewSources": [
    "https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy",
    "https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa",
    "https://aws.amazon.com/amplify/pricing/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html"
  ]
}
---

Wenn du in einer React-App `npm run build` ausführst, entstehen die HTML-, JavaScript- und CSS-Dateien für den Browser. Sobald du ein GitHub-Repository mit AWS Amplify verbindest, kann Amplify den Build und die Bereitstellung übernehmen. Beginne mit einer React-App auf Basis von Vite und prüfe, ob Änderungen aus `main` unter der öffentlichen URL ankommen.

AWS hat **Amplify Gen 3** am 30. November 2026 angekündigt. Damit lässt sich das Webhosting um PostgreSQL, eine Daten-API und Benutzerauthentifizierung erweitern. Hier stellst du nur das Frontend einer React- und Vite-App im Stammverzeichnis des Repositorys bereit. [Offizielle AWS-Ankündigung](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. Die Build-Ausgabe lokal prüfen

Du brauchst ein AWS-Konto und ein GitHub-Repository. Committe `package.json` und `package-lock.json` im Stammverzeichnis des Repositorys und führe den Build dort aus.

![React- und Vite-Quellcode → Build lokal und in Amplify → Ausgabe dist/index.html → Bereitstellung unter öffentlicher URL](/assets/img/architecture/amplify-gen3-deploy-de.svg)

Baue den React- und Vite-Quellcode zunächst lokal und prüfe die Ausgabe. Amplify baut den Quellcode aus dem verbundenen Branch `main` erneut und stellt die Ausgabe unter einer öffentlichen URL bereit.

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

Vite schreibt die Ausgabe standardmäßig nach `dist`. Falls das Projekt `build.outDir` ändert, verwende den tatsächlichen Ausgabepfad. Amplify stellt die Dateien aus diesem Verzeichnis bereit. Wenn du zuerst lokal nach `index.html` suchst, weißt du, welchen Pfad du angeben musst. [AWS-Anleitung zur App-Erstellung und -Bereitstellung](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. Das GitHub-Repository verbinden und die App bereitstellen

1. Wähle in der **Amplify-Gen-3-Konsole** **Deploy from GitHub**.
2. Wähle bei der Installation der GitHub App **Only select repositories** und gib das gewünschte Repository frei.
3. Wähle das Repository und `main` als Produktionsbranch. Gib dann einen **App name** ein. Wenn die App im Stammverzeichnis liegt, lass **Root directory** auf `./` stehen.
4. Prüfe das erkannte Framework und die Build-Einstellungen. In diesem Beispiel installiert `npm ci` die Abhängigkeiten, `npm run build` baut die App und `dist` ist das Ausgabeverzeichnis. Wähle **Create and Deploy**.
5. Öffne nach der Bereitstellung die URL aus der Konsole und prüfe die Startseite. Ändere einen Text auf der Seite und pushe die Änderung nach `main`. Wenn der neue Text nach der erneuten Bereitstellung erscheint, funktioniert die Verbindung zu GitHub. [Bereitstellung aus GitHub](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

Achte bei der Suche nach Konfigurationsdokumentation darauf, welches Produkt du in der Konsole verwendest. **Gen 3** verwendet `amplify.jsonc` für die Repository-Konfiguration. Das bisherige **Amplify Hosting** verwendet `amplify.yml` für die Build-Konfiguration. In Gen 3 trägst du den tatsächlichen Ausgabepfad unter `deploy.output_directory` ein. [Gen 3 und Amplify Hosting im Vergleich](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Konfigurationsreferenz für Gen 3](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. Die Startseite lädt, doch beim Neuladen von `/settings` kommt ein 404

Bei React Router löst der Browser den Pfad `/settings` auf, sobald die App geladen ist. Ein Link innerhalb der App kann funktionieren. Wenn du `/settings` direkt in die Adressleiste eingibst oder die Seite neu lädst, fordert der Browser diesen Pfad beim Server an. Gibt es dort keine passende Datei, kann der Server einen 404 zurückgeben.

Wenn das Routing im Browser erfolgt, füge `"spa_fallback": "/index.html"` auf der obersten Ebene von `amplify.jsonc` hinzu. Ersetze unten `react-demo` durch den App-Namen aus der Konsole.

```json
{
  "name": "react-demo",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

Stelle die App erneut bereit. **Öffne `/settings` direkt über die Adressleiste und lade die Seite neu**. Wer nur die Startseite und die Links in der App prüft, übersieht dieses Problem leicht. [AWS-Anleitung zum SPA-Routing](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## Was du vor dem Einstieg mit dem kostenlosen Tarif prüfen solltest

Stand 8. Dezember 2026 kostet **Basic** für Gen 3 **0 US-Dollar pro Monat**. Für Builds und Rechenleistung, Datentransfer sowie CDN-Anfragen gibt es Nutzungslimits. Überschreitest du im Basic-Tarif das Limit für Datentransfer oder CDN-Anfragen, liefert Amplify die Website erst wieder aus, wenn das Kontingent zurückgesetzt wird oder du in einen höheren Tarif wechselst. Für verbundene Dienste wie S3, Route 53 und CloudWatch Logs können getrennte Kosten anfallen. Wenn du mehr als eine persönliche Demo betreiben willst, prüfe neben dem Monatspreis auch, **wie sich erreichte Limits auf Bereitstellungen und den Zugriff auf die Website auswirken**. [Preise für Amplify](https://aws.amazon.com/amplify/pricing/) · [Nutzungslimits und Folgen einer Überschreitung](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*Ich habe die offizielle AWS-Dokumentation geprüft und eine React-Beispiel-App lokal mit Node.js 24.13.0 und Vite 8.4.1 gebaut. Die Bereitstellung über die Konsole und die erneute Bereitstellung nach einem Push zu GitHub habe ich in keinem AWS-Konto ausgeführt.*
