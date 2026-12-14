# Hör mal!

Fragen auf dem Lehrkraft-Gerät einsprechen, auf dem Lern-Gerät mit einem USB-Taster oder durch Antippen anhören.

**App:** https://walteroelf.github.io/hoer-mal/

**Anleitung als PDF:** [infoblatt/Hoer-mal-Anleitung.pdf](infoblatt/Hoer-mal-Anleitung.pdf)

## Einrichten (einmal)

1. **Lehrkraft-Gerät:** `lehrkraft.html` in Safari öffnen, „Teilen“ → „Zum Home-Bildschirm“.
2. **Lern-Gerät:** `lernen.html` in Safari öffnen, „Teilen“ → „Zum Home-Bildschirm“.
3. Auf dem Lern-Gerät die App vom Home-Bildschirm öffnen, „QR-Code scannen“, auf den QR-Code des Lehrkraft-Geräts halten.
4. **Taster anlernen:** Zahnrad oben rechts eine Sekunde halten → „Taster anlernen“ → Taster drücken.
   Ohne Anlernen zählt jede Taste. Die Schaltersteuerung in den Bedienungshilfen muss aus sein.

## Im Unterricht

- Lehrkraft-Gerät: „Neue Frage aufnehmen“, sprechen, „Fertig“. Fragen lassen sich anhören, neu einsprechen, umsortieren, löschen.
- Lern-Gerät: Nach dem Öffnen einmal „Los geht’s“ antippen (Ton freischalten).
- Der Taster spielt die aktuelle Frage. Weiteres Drücken wiederholt nur diese Frage, während des Abspielens passiert nichts.
- Nach dem Hören erscheint **„Weiter“**. Nur Antippen führt zur nächsten Frage, keine Taste.
- Sitzt niemand beim Kind, schaltet **„Weiter“ auf dem Lehrkraft-Gerät** das Lern-Gerät weiter. Dafür müssen beide Apps offen und online sein.

## iPad oder Laptop

Beide Seiten laufen in Safari, Chrome und Edge. Auf dem Lern-Gerät zählen Taster, Antippen und Mausklick. Hat ein Laptop keine
Kamera, am Lehrkraft-Gerät „Link kopieren“ und am Lern-Gerät einfügen.

## Technik und Datenschutz

HTML und JavaScript ohne Build-Schritt, GitHub Pages. Kein Konto, kein Cloud-Speicher. Die Aufnahmen liegen nur auf den
beiden Geräten und gehen per WebRTC direkt von Gerät zu Gerät (PeerJS vermittelt nur den Verbindungsaufbau). Zum Übertragen
müssen beide Apps offen sein und Internet haben. Bereits übertragene Fragen laufen auch ohne Internet.

Lokal testen: `python3 -m http.server 8766`, dann `lehrkraft.html?net=bc` und `lernen.html?net=bc` im selben Browser.

© 2026 Walteroelf · [CC BY-NC-SA 4.0](LICENSE.md)
