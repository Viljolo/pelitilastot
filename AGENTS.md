# Tulospalvelu

## Boundaries

- The mobile app calls only this backend. It must never request `api-web.nhle.com`, `liiga.fi`, `assets.nhle.com`, `cdn.builder.io`, or any other third party.
- Adapters own source fields. Domain objects (`Match`, `MatchEvent`, `StandingRow`, `Team`) must not leak upstream names, odds, ticket links, or CDN URLs.
- Logo responses are proxied from `GET /v1/logo/...` by the backend. The mobile app defaults to direct mode (`mobile/src/direct`, no `EXPO_PUBLIC_API_URL`): it runs the same adapters on-device and resolves those paths to the upstream public HTTPS URLs. After changing `backend/src/adapters`, `service.ts`, `util.ts`, `labels.ts` or `mockLive.ts`, run `node mobile/scripts/sync-direct.mjs` (a backend test fails on drift).
- Do not set `Set-Cookie`. Do not add analytics, ads, or account storage.
- Do not call the undated Liiga `/games` feed on a user request. Use `date=`.
- NHL dates are US Eastern. A Helsinki date loads NHL `date-1` and `date`, then keeps games whose `startTimeUTC` falls on that Helsinki date.
- Liiga points and ranks are read from the payload. Do not recompute them from wins and losses.
- Ignore Liiga `end` when it is missing or earlier than `start`. Use `started` and `ended`.
- Ignore Liiga `cacheUpdateDate`. Freshness is the backend fetch time.
- Premier League and Veikkausliiga stay behind `SportAdapter`. Empty lists are valid. Detail returns "tulee vaiheessa 2" until a source is chosen. API-Football Pro coverage, once wired, is typically from about 2008-2010 and depends on the league. Do not invent earlier seasons.
- Salaries and contracts are out of scope. Do not add salary, cap-hit, contract fields, or fallback UI for them.
- Historical browsing is on demand. NHL standings go back to 1917-18 via `standings-season` and `standings/{standingsEnd}` (use the catalog end date, not a guessed spring date). Liiga standings start at season 1975; earlier seasons return an empty object. Never call the undated Liiga `/games` feed to reconstruct old seasons.
- Finished seasons use `FINISHED_SEASON_TTL_MS` (ten years) in the disk cache. The current season keeps the short TTL. Do not bulk-load every season.
- Finnish copy does not use em dashes.

## Layout

- `packages/shared`: types, Helsinki time, standings groups, event labels
- `backend/src/adapters`: NHL, Liiga, and phase 2 stubs
- `backend/src/mockLive.ts`: compressed live simulation
- `mobile/src/app`: Ottelut, Live, Sarjataulukot, Suosikit, ottelu-, joukkue- ja pelaajanäkymä
- `SPEC.md`: historical depth and cache rules
