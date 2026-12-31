# Tests

Die Tests bedienen die App in Chromium wie auf dem iPhone (Tippen, 393 × 852) und prüfen die wichtigsten Abläufe samt Konsolenfehlern.

```
cd tests
npm ci
npx playwright install chromium
npm test
```

Ein einzelner Bereich: `node --test fasten.test.js`

| Variable | Bedeutung | Standard |
|---|---|---|
| `APP_DIR` | Ordner mit der `index.html` | Ordner über `tests/` |
| `PORT` | fester Port, dann mit `--test-concurrency=1` | freier Port |
| `BILDER` | Ordner für Bildschirmfotos fehlgeschlagener Tests | keine Bilder |

Gut zu wissen:

- Jeder Test startet mit leerem Speicher. Es ist immer Mittwoch, 20. Januar 2027, 10:00 Uhr in Berlin. `tag(3)` ist der Tag vor drei Tagen.
- Jede Meldung in der Konsole und jeder Aufruf nach außen lässt den Test scheitern.
- Alle Testdaten sind erfunden. Bitte keine echten Backups oder Strong-Exporte ablegen, das Repo ist öffentlich.
- Nicht geprüft: Töne, Push-Mitteilungen, Service Worker und Eigenheiten von Safari.
