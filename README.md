# Tulostaulu

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Mainokseton ja evästeetön live-tulospalvelu (iOS-sovellus **Tulostaulu**, App Store Connectissa entinen Pelitilastot). Versio 1 näyttää Liigan ja NHL:n ottelut, live-tilan ja sarjataulukot. Valioliiga ja Veikkausliiga on kytketty samaan sovitinrajapintaan, mutta niiden data tulee vaiheessa 2.

Sovellus ei lähetä evästeitä eikä käytä mainos- tai seurantapalveluita.

Oletuksena mobiilisovellus hakee NHL:n (`https://api-web.nhle.com/v1`) ja Liigan (`https://liiga.fi/api/v2`) tiedot suoraan laitteelta HTTPS:llä. Sovittimet ovat samat kuin backendissä (`mobile/src/direct`, synkronoidaan komennolla `npm run sync:direct` kansiossa `mobile/`), välimuisti on muistissa ja AsyncStoragessa, ja logot ja pelaajakuvat ladataan suoraan lähteen julkisista HTTPS-osoitteista. Oma Fastify-proxy on valinnainen: se otetaan käyttöön asettamalla `EXPO_PUBLIC_API_URL`.

## Rakenne

- `packages/shared`: yhteinen malli (`Match`, `StandingRow`, `PlayerProfile`, `TeamProfile`, `SeasonOption`, `SportAdapter`)
- `SPEC.md`: toiminnallinen kuvaus, historiallinen syvyys ja välimuisti
- `backend`: Fastify-proxy, välimuisti ja Liiga/NHL-sovittimet
- `mobile`: Expo-sovellus (iOS, Android ja web)

## Paikallinen ajo

```bash
pnpm install
pnpm --filter @tulospalvelu/shared build
pnpm dev:api
```

API kuuntelee osoitteessa `http://127.0.0.1:4780`.

```bash
cd mobile
npm install
npx expo start                      # suoraan NHL- ja Liiga-rajapintoihin
npm run live:direct                 # live-tarkistus suoria rajapintoja vasten
EXPO_PUBLIC_API_URL=http://127.0.0.1:4780 npx expo start   # oman proxyn kautta
```

Web-esikatselu:

```bash
EXPO_PUBLIC_API_URL=http://127.0.0.1:4780 npx expo start --web --port 43123
```

Simuloitu live-ottelu (Liiga ja NHL), kun oikeaa peliä ei ole käynnissä:

```bash
MOCK_LIVE=1 pnpm dev:api
```

Tai yksittäiseen pyyntöön `?mock=live`.

## Testit

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm build
pnpm smoke
```

Maestro-ajot ovat kansiossa `mobile/.maestro/`.

## Hetzner `hermano` (Docker Compose + Tailscale Serve)

Palvelu on tarkoitettu yhdelle kontille oman hännän taakse. Se ei koske muihin koneen palveluihin.

```bash
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:4780/v1/health
```

Tailscale Serve, vain tailnetiin, ilman erillistä julkista reverse proxyä:

```bash
tailscale serve --bg http://127.0.0.1:4780
tailscale serve status
```

Tuotannossa `MOCK_LIVE` jätetään arvoon `0` (näin on `docker-compose.yml`:ssä). Välimuisti elää kontin muistissa ja levyllä polussa `CACHE_DIR`. Live-ottelun aikana NHL haetaan korkeintaan 20 sekunnin välein ja Liigan päiväsyöte 10 sekunnin välein, riippumatta asiakkaiden määrästä. Jos lähde ei vastaa, viimeinen onnistunut vastaus palautetaan merkinnällä `stale: true`.

Mobiilisovellus osoitetaan tähän osoitteeseen:

```bash
EXPO_PUBLIC_API_URL=https://<hermano>.<tailnet>.ts.net
```

## Rajapinta

- `GET /v1/health`
- `GET /v1/matches?date=YYYY-MM-DD&leagues=liiga,nhl`
- `GET /v1/live?date=YYYY-MM-DD`
- `GET /v1/matches/:leagueId/:matchId`
- `GET /v1/seasons/:leagueId`
- `GET /v1/standings/:leagueId?season=`
- `GET /v1/teams?leagues=liiga,nhl`
- `GET /v1/teams/:leagueId/:teamKey?season=`
- `GET /v1/players/:leagueId/:playerId`
- `GET /v1/leaders/:leagueId`
- `GET /v1/logo/:leagueId/:teamKey`
- `GET /v1/player-photo/:leagueId/:playerId`

Kaudenvalitsin selaa valmiita kausia niin pitkälle kuin lähde yltää. NHL:n taulukko alkaa kaudesta 1917-18 (`standings-season` ja `standings/{standingsEnd}`). Liigan taulukko alkaa kaudesta 1975. API-Football Pro (vaihe 2) kattaa tyypillisesti kaudet noin vuodesta 2008-2010 eteenpäin, sarjasta riippuen. Valmista kautta ei haeta etukäteen: ensimmäinen pyyntö tallentaa sen levyvälimuistiin kymmeneksi vuodeksi. Kuluva kausi pysyy lyhyessä eliniässä. Tarkemmin `SPEC.md`.

Päivämäärä on Europe/Helsinki. NHL:n US Eastern -päivä haetaan kahtena vierekkäisenä päivänä ja suodatetaan Helsingin alkamisajan mukaan.

## Lisenssi

Liigan ja NHL:n rajapinnat ovat epävirallisia ja tarkoitettu tässä henkilökohtaiseen, ei-kaupalliseen käyttöön. Julkinen App Store- tai Play-jakelu tarvitsee erillisen luvan tai lisensoidun syötteen. Sovitinrajapinta on tehty niin, että lähde voidaan vaihtaa koskematta käyttöliittymään.
