# FamilyBlocks

Ein eigenes Fallblock-Duell für die Familie: zwei Geräte, ein Raumcode, drei Rundensiege.
Eigene Steine aus 3 bis 5 Kästchen, eigenes Feld (11 × 19), eigene Grafik und Musik.

- Lokal starten: `node server.mjs`, dann `http://localhost:4173`
- Duell mit zwei Spielern nebeneinander: `http://localhost:4173/duell-test.html`
- Tests: `node --test test/`

Die Spielzüge laufen flüchtig über Supabase Realtime (`js/config.js`). Es wird nichts gespeichert.
