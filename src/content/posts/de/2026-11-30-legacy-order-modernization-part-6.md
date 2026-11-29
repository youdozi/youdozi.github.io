---
{
  "title": "Legacy-Modernisierung, Teil 6: Das alte Bestellsystem sicher außer Betrieb nehmen",
  "description": "Seltene Abläufe und die Wiederherstellung aus Backups erproben und das alte Bestellsystem schrittweise stilllegen.",
  "language": "de",
  "translationKey": "2026-11-30-legacy-order-modernization-part-6",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-6",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:16+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture"
  ],
  "reviewSources": [
    "https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig"
  ]
}
---

In diesem fiktiven Shop können selbst an dem Tag, an dem alle neuen Bestellungen im neuen System eingehen, die Verwaltungsfunktion für Erstattungen von Bestellungen des Vormonats oder der Monatsabschluss noch den alten Server nutzen. Vor der Außerbetriebnahme **die jüngsten Anfragezahlen prüfen und sicherstellen, dass sich auch seltene Geschäftsvorgänge auf dem neuen Pfad abschließen lassen**.

## 1. Verbleibende Aufrufe und Berechtigungen ermitteln

Neben Anfragen in den Router-Protokollen auch Datenbankkonten, geplante Aufgaben, Webhook-Endpunkte, Wiederholungswarteschlangen und Betriebsskripte prüfen. Vorgänge wie Monatsabschluss oder Erstattungen für alte Bestellungen, auf die man im normalen Betrieb lange warten müsste, mit repräsentativen Daten proben.

Für jede verbleibende Abhängigkeit den bisherigen Aufrufer, den Ersatzpfad, das Ergebnis des letzten Laufs oder der Probe und die für die Stilllegung zuständige Person festhalten. Wenn externe Clients die bisherige URL weiter brauchen, eine zuständige Person für den Kompatibilitätspfad benennen, der Anfragen an das neue System weiterleitet. Die öffentliche Adresse kann nach Abschaltung des internen Servers bestehen bleiben. [Strangler-Fig-Muster und Kompatibilitätsadapter von Microsoft](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

## 2. Die für die Wiederherstellung benötigten Unterlagen tatsächlich öffnen

Bestellhistorien, Abschlussberichte, Positionen von Ereignissen und Aufgaben, das zuletzt bereitgestellte Artefakt und die Wiederherstellungsanleitung gemäß Aufbewahrungsumfang zusammenstellen. Zugriffsrechte und Löschkriterien festhalten. Die zuständige Person spielt ein Backup in einer isolierten Umgebung ein und ruft den Stornierungsverlauf einer konkreten alten Bestellung sowie die Datengrundlage des Monatsabschlusses ab. Wiederherstellungszeit und abfragbare Daten festhalten, um zu beurteilen, ob die Unterlagen innerhalb der fachlich erforderlichen Frist bereitstehen.

Die in der Probe wiederhergestellten Daten dienen der Untersuchung und Wiederherstellung. Beim direkten Überschreiben aktueller Produktionsdaten könnten nach der Umstellung festgeschriebene Transaktionen verloren gehen. Bei einer tatsächlichen Wiederherstellung separat abgleichen, welche Bestellungen nach dem Wiederherstellungspunkt angenommen und welche externen Operationen danach begonnen wurden.

## Ablaufplan zur Außerbetriebnahme

<div class="runbook-table">

| Phase | Durchführung und Kriterien für den nächsten Schritt |
|---|---|
| **Schreibvorgänge einstellen** | Das Betriebsteam deaktiviert Schreibvorgänge, Versand und Batchläufe im alten System und gleicht laufende Aufgaben ab. Bestellerstellung, Abfrage, Stornierung, Benachrichtigungen und Statistiken müssen auf dem neuen Pfad funktionieren. |
| **Eingeschränkter Betrieb** | Offene Anfragen zu früheren Bestellungen über genehmigte Lesezugänge oder archivierte Daten bearbeiten. Die zuständige Person prüft Aufrufe des Altsystems und Berechtigungsfehler. |
| **Zugriff sperren** | Alte Zugangskonten schrittweise entziehen und interne Pfade sperren. Bei einem noch nicht umgestellten Verbraucher die Löschung aussetzen und den Ersatzpfad prüfen. Nötige Kompatibilitätspfade mit dem neuen System verbinden. |
| **Endgültige Stilllegung** | Die fachlich zuständige Person bestätigt, dass keine Geschäftsvorgänge oder externen Verbindungen mehr zu migrieren sind. Das Betriebsteam prüft die Wiederherstellungsprobe und die Aufbewahrungskriterien. Nach der Einigung über die Stilllegung den alten Dienst und ungenutzte Ressourcen entfernen. |

</div>

Die letzte Prüfung ist einfach. Bei einer Kundenanfrage zu einer alten Bestellung muss die zuständige Person auf dem neuen Pfad **die Bestellung finden, ihren Stornierungs-, Erstattungs- und Benachrichtigungsverlauf erklären und den Bericht mit der Transaktion einsehen** können. Dann lässt sich der Bestellbetrieb auch nach Abschalten des alten Systems fortführen.

Vorheriger Artikel — [Legacy-Modernisierung, Teil 5: Schreibverantwortung für Bestellerstellung und Stornierung übertragen](../2026-11-30-legacy-order-modernization-part-5/)
