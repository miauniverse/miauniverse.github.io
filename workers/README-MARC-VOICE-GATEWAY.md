# Marc-Voix gateway — installation and release gate

This Worker source is a server-side relay for the private VPS voice. It is not activated by GitHub Pages and must not be copied into browser code.

## Required bindings and variables

Attach these to the public Cloudflare Worker that serves the Mia Universe API:

- `MARC_VOICE`: service binding to the existing private Worker `marc-voix-prive-test`.
- `MARC_VOICE_PREVIEW_KEY`: secret matching that private Worker's `PREVIEW_KEY`. Never commit or send it to the browser.
- `FIREBASE_WEB_API_KEY`: the Firebase project's web API key used by `firebase-config.js`.
- `MARC_RATE_LIMIT`: per-user Cloudflare rate-limit binding. The gateway fails closed if it is missing or unavailable.

The private worker remains unreachable through a public hostname; the public gateway calls it through the service binding and forwards the secret server-side.

## Request path

1. The page requires a Firebase email/password account with a verified email.
2. The browser sends the Firebase ID token and a short text segment to `/marc-voice`.
3. The gateway validates the token with Firebase, applies the per-account limit, then calls the private Worker.
4. The private Worker streams 24 kHz mono signed 16-bit PCM from the VPS; the browser schedules those chunks and can abort the request when the user interrupts.

## Release gate

- Keep the existing `/chat` and generic `/voice` routes unchanged.
- Verify Firebase email/password sign-in and email verification on the configured project.
- Verify the new Worker bindings and secret without exposing secret values in logs or GitHub.
- From the signed-in page, test a short spoken answer, a longer segmented answer, and interruption during playback.
- Confirm unauthenticated, unverified, foreign-origin, over-limit, and missing-binding requests fail closed.
- Do not mark the voice live until these checks pass. The private endpoint is currently disabled for public access.
