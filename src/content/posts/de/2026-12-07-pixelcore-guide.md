---
{
  "title": "PixelCore verwenden — beleuchtete Pixel-Art mit einem KI-Agenten erstellen",
  "description": "So kombiniert die WebGL2-Engine von PixelCore Ebenen und Beleuchtung. Ein Beispielprompt beschreibt eine sechssekündige Animation einer Bushaltestelle nach dem Regen.",
  "language": "de",
  "translationKey": "2026-12-07-pixelcore-guide",
  "routeSlug": "2026-12-07-pixelcore-guide",
  "kind": "post",
  "publishedAt": "2026-12-07T18:36:21+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "pixelcore",
    "pixel-art",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-07",
  "reviewStatus": "source-audited",
  "reviewScope": "Umfang der Prüfung. Ich habe die README, den Einstiegspunkt der Engine sowie die Skripte für Aufnahme und Umgebungsprüfung am angegebenen Commit von xikhar/pixelcore abgeglichen. Der Prompt zur Bushaltestelle ist ein Anwendungsbeispiel. Ich habe den Skill nicht installiert und keine neue Szene gerendert.",
  "reviewSources": [
    "https://github.com/xikhar/pixelcore",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs",
    "https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/gfx/renderer.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/selftest.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/harness.mjs"
  ]
}
---

In einer regnerischen Nacht geht die Lampe an der Bushaltestelle an. Ihr Licht spiegelt sich in einer Pfütze. Bewegt sich die Kamera, ziehen das nahe Schild und die fernen Gebäude unterschiedlich schnell vorbei. **PixelCore ist ein Open-Source-Skill, mit dem sich solche Pixel-Art-Szenen zusammen mit einem KI-Coding-Agenten erstellen lassen.** Zur Anleitung gehören eine WebGL2-Renderengine und Werkzeuge für Screenshots und Aufnahmen. Damit lassen sich Standbilder, Animationsschleifen und kleine Browserspiele erstellen. [Offizielles PixelCore-Repository](https://github.com/xikhar/pixelcore)

## Die Szene in Ebenen, Oberflächen, Licht und Bewegung aufteilen

Für die Bushaltestelle legst du zunächst unterschiedliche Tiefen für das Schild im Vordergrund, die Haltestelle in der Mitte und die Gebäude im Hintergrund fest. Wenn sich das nahe Schild bei derselben Kamerabewegung weiter über das Bild bewegt, entsteht der Eindruck von Tiefe. Lege dann die Form von Dach und Boden fest und wähle passende Materialien für Oberflächen, deren Aussehen sich unter Lichteinfall verändert, etwa nassen Asphalt.

Die Engine kombiniert Beleuchtung und Schatten anhand von Farbe, Ausrichtung, Tiefe und Lichtemission der Oberflächen. Danach passt sie die endgültigen Farben an die gewählte Palette an. Verschiebst du die Lampe, kann die Engine die Beleuchtung der gesamten Szene neu berechnen. Die offizielle Galerie zeigt Grundfarbe, Oberflächenausrichtung, Tiefe, Emission, Beleuchtung und das fertige Bild auf einer einzigen Übersicht der Renderdurchgänge. [Einstiegspunkt der Engine](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js) · [Beispiel für die Renderdurchgänge](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png)

![Ebenen, Oberflächen, Licht und Bewegung → Farbe, Ausrichtung, Tiefe und Leuchten → Beleuchtung und Schatten zusammenführen → Fertiges Bild in der gewählten Palette.](/assets/img/architecture/pixelcore-guide-de.svg)

## Erste Übung · Eine sechssekündige Schleife an der nächtlichen Bushaltestelle

Die offizielle README nennt diesen Befehl zur Installation des Skills im aktuellen Projekt. Zum Ansehen des Ergebnisses brauchst du einen WebGL2-fähigen Browser. Die Skripte für Screenshots und Aufnahmen verwenden Node.js 22 oder neuer und Chrome oder Chromium. Mit `ffmpeg` lassen sich MP4- oder GIF-Dateien erstellen. Ohne `ffmpeg` speichert das Aufnahmewerkzeug eine Folge von PNG-Bildern. [Installation und Voraussetzungen](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md) · [Aufnahmeskript](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

```bash
npx skills add xikhar/pixelcore
```

Für den Einstieg ist **eine Szene mit einer Lichtquelle und einer wiederkehrenden Bewegung** leichter zu handhaben als ein ganzes Spiel. Gib im Prompt Auflösung, Bildaufbau, das zu animierende Element und die Ausgabeformate vor.

```text
Erstelle mit PixelCore eine Pixel-Art-Szene mit 320×180 Pixeln
und eine sechs Sekunden lange Animationsschleife.

Die Szene zeigt eine kleine Bushaltestelle bei Nacht, kurz nach dem Regen.
Setze ein Schild in den Vordergrund, die Haltestelle und eine Pfütze
in die mittlere Ebene und Gebäude in den Hintergrund.
Halte den Hintergrund in dunklen Marineblautönen und lass das Licht
der orangefarbenen Lampe auf dem nassen Boden spiegeln.

Lass die Kamera fest stehen und die Wasseroberfläche sanfte Wellen ziehen.
Licht und Wellen sollen ohne Sprung wieder von vorn beginnen,
wenn die Schleife nach sechs Sekunden neu startet.

Liefere browserfähiges HTML und ein repräsentatives PNG.
Falls ffmpeg verfügbar ist, erstelle auch ein MP4.
```

Prüfe zuerst an einem Standbild, **wo die Lampe den Boden beleuchtet und wo die Spiegelung liegt**. Spiele dann den Übergang vom Ende zum Anfang mehrmals ab. Wenn Wellen oder Helligkeit an dieser Stelle springen, passe zuerst die Dauer des betreffenden Animationszyklus an. PixelCores `shot.mjs` kann ein Einzelbild und einzelne Beleuchtungsdurchgänge aufnehmen. `record.mjs` zeichnet Bilder in regelmäßigen Zeitabständen auf. [Screenshot-Skript](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs) · [Aufnahmeskript](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

Für ein Spiel kannst du mit **einem Prototyp auf einem Bildschirm beginnen, um Beleuchtung und Bewegung auszuprobieren**. Sobald die Stimmung steht, kannst du Lampenfarben, Schatten und Wellen in derselben Szene vergleichen. Wenn du eine Figurensteuerung hinzufügst, prüfe beim Spielen neben dem Aussehen auch Tasteneingaben, Bewegung und Kollisionen.

*Umfang der Prüfung. Ich habe die README, den Einstiegspunkt der Engine sowie die Skripte für Aufnahme und Umgebungsprüfung am angegebenen Commit von `xikhar/pixelcore` abgeglichen. Der Prompt zur Bushaltestelle ist ein Anwendungsbeispiel. Ich habe den Skill nicht installiert und keine neue Szene gerendert.* [Geprüfter Commit](https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42)
