# SE2-2 (test build)

Parallel build of the Skytraders SE2A flight record form with a recipient accept / re-open lock.
Separate from the live form at `/se2a-flight-record/`: its own storage (`se22.*`), its own service worker cache (`se22-form-v1`, scope `/se2-2/`) and its own home-screen names.

- `index.html` – the form (SE2-2 TEST BUILD)
- `recipient.html` – recipient app (PIN gated; default PIN 1234, changeable in the app)
- `lockcode.js` – shared code generator (HMAC-SHA256 over `SHEET NO|ACTION|LOCK COUNT`, 6 characters)
- `sw.js`, `manifest.json`, `recipient-manifest.json`, icons

Beta only: the shared secret is in public JavaScript, so the codes are a speed bump, not real security.
