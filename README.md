# Hör mal!

Fragen auf dem Lehrkraft-iPad einsprechen, auf dem Lern-iPad mit einem USB-Taster anhören.

**App:** https://walteroelf.github.io/hoer-mal/

**Anleitung als PDF:** [infoblatt/Hoer-mal-Anleitung.pdf](infoblatt/Hoer-mal-Anleitung.pdf)

## Einrichten (einmal)

1. **Lehrkraft-iPad:** `lehrkraft.html` in Safari öffnen, „Teilen“ → „Zum Home-Bildschirm“.
2. **Lern-iPad:** `lernen.html` in Safari öffnen, „Teilen“ → „Zum Home-Bildschirm“.
3. Auf dem Lern-iPad die App vom Home-Bildschirm öffnen, „QR-Code scannen“, auf den QR-Code des Lehrkraft-iPads halten.
4. **Taster anlernen:** Zahnrad oben rechts eine Sekunde halten → „Taster anlernen“ → Taster drücken.
   Ohne Anlernen zählt jede Taste. Die Schaltersteuerung in den Bedienungshilfen muss aus sein.

## Im Unterricht

- Lehrkraft-iPad: „Neue Frage aufnehmen“, sprechen, „Fertig“. Fragen lassen sich anhören, neu einsprechen, umsortieren, löschen.
- Lern-iPad: Nach dem Öffnen einmal „Los geht’s“ antippen (iPad-Ton freischalten).
- Der Taster spielt die aktuelle Frage. Weiteres Drücken wiederholt nur diese Frage, während des Abspielens passiert nichts.
- Nach dem Hören erscheint **„Weiter“**. Nur Antippen führt zur nächsten Frage, keine Taste.
- Sitzt niemand beim Kind, schaltet **„Weiter“ auf dem Lehrkraft-iPad** das Lern-iPad weiter. Dafür müssen beide Apps offen und online sein.

## Technik und Datenschutz

HTML und JavaScript ohne Build-Schritt, GitHub Pages. Kein Konto, kein Cloud-Speicher. Die Aufnahmen liegen nur auf den
beiden iPads und gehen per WebRTC direkt von Gerät zu Gerät (PeerJS vermittelt nur den Verbindungsaufbau). Zum Übertragen
müssen beide Apps offen sein und Internet haben. Bereits übertragene Fragen laufen auch ohne Internet.

Lokal testen: `python3 -m http.server 8766`, dann `lehrkraft.html?net=bc` und `lernen.html?net=bc` im selben Browser.

© 2026 Walteroelf · [CC BY-NC-SA 4.0](LICENSE.md)
