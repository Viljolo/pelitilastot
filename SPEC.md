# Tulospalvelu v1

Mainokseton ja evästeetön live-tulospalvelu. Versio 1 kattaa Liigan ja NHL:n. Valioliiga ja Veikkausliiga käyttävät samaa `SportAdapter`-rajapintaa, mutta niiden data tulee vaiheessa 2.

Sovellus ei aseta evästeitä eikä kutsu kolmansia osapuolia. Logot ja pelaajakuvat haetaan oman backendin kautta. Palkat ja sopimukset eivät kuulu versioon 1: mallissa ei ole palkka-, cap-hit- tai sopimuskenttiä eikä käyttöliittymässä niille varattua tilaa.

## Ottelut

Oletuspäivä on kuluva päivä aikavyöhykkeellä Europe/Helsinki, myös UTC-vuorokauden yli. Käyttäjä siirtyy edelliseen ja seuraavaan päivään sekä valitsee päivän seitsemän päivän nauhasta tai päivämääräkentästä. Sarjasuodatin on Kaikki, Liiga tai NHL.

Jokainen ottelukortti näyttää tilanteen ilman lisänapautusta: maalit, kellon tai erän, ja tilan (LIVE, erätauko, päättynyt, Helsingin alkamisaika, siirretty, peruttu). Käynnissä olevat ottelut ovat oma osionsa. Näkymä päivittyy 15 sekunnin välein, kun valittu päivä on tänään tai listalla on käynnissä oleva ottelu. Muina päivinä automaattista päivitystä ei ole.

## Sarjataulukko ja joukkue

Sarjataulukossa vaihdetaan Liiga ja NHL. NHL:llä on divisioonat, wild card ja koko liiga. Vanhemmilla kausilla, joilla konferenssia ei ole, taulukko on yksi lista. Rivi avaa joukkueen. Tähti on erillinen suosikkitoiminto.

Pistepörssi on sama näkymä, erillisenä tilana. Maalivahtien torjuntaprosentti ja päästettyjen keskiarvo näkyvät pelaajasivulla. Liigan julkinen pistepörssi ei palauta maalivahtitilastoja.

Joukkuesivu näyttää valitun kauden sarjasijoituksen, kokoonpanon, tulokset ja tulevat ottelut sekä kausikohtaisen historian, jonka lähde oikeasti palauttaa.

## Pelaaja

Pelaajasivu näyttää kauden tilastot (ottelut, maalit, syötöt, pisteet, plus-miinus tai torjuntaprosentti ja päästettyjen keskiarvo) ja koko uran kausi kerrallaan. Mukana ovat seurat, jotka syöte palauttaa. Jos uraa ei tule, näkymä sanoo sen suoraan eikä täytä lukuja.

## Historiallinen syvyys

Syvyys on tarkistettu julkisista syötteistä 3.12.2026, paitsi API-Football Pro, jota ei ole kytketty eikä avaimella varmistettu.

| Lähde | Mitä | Miten pitkälle | Miten se haetaan |
| --- | --- | --- | --- |
| NHL `api-web.nhle.com/v1` | Sarjataulukko | `standings-season` palauttaa 109 kautta, ensimmäinen `19171918` (19.12.1917–6.3.1918). Nykykausi on `standings/now`. | Mennyt kausi: `standings/{standingsEnd}`. Päivä kauden päättymisen jälkeen palauttaa tyhjän listan, joten päivämäärää ei arvata. |
| NHL | Joukkueen kausi, kokoonpano, ottelut | `club-stats/{ABB}/{season}/2` toimii kaudesta 1917-18. `roster/{ABB}/{season}` toimii myöhemmiltä kausilta (esimerkiksi 1967-68) ja antaa 404 kaudella 1917-18, jolloin kokoonpano jää tilastoista. `club-schedule-season/{ABB}/{season}` palauttaa kauden ottelut. | Yksi kausi kerrallaan kaudenvalitsimesta. |
| NHL | Pelaajan ura | `player/{id}/landing` ja `seasonTotals` (runkosarja, `gameTypeId` 2). Mukana seura, liiga ja kausi. | Koko lista näytetään. Ei erillistä historiahakua. |
| Liiga `liiga.fi/api/v2` | Sarjataulukko | `standings?season=YYYY&tournament=runkosarja` palauttaa taulukon kaudesta 1975. Kaudet 1974 ja sitä vanhemmat palauttavat tyhjän olion. Kausilista rakennetaan tästä vakiosta kuluvaan kauteen, koska indeksipistettä ei ole. | `?season=` on päättymisvuosi: 2026-27 on 2027. |
| Liiga | Joukkueen kausihistoria | `teams/info` palauttaa seuran kausirivit. Valitun kauden sijoitus tulee saman kauden `standings`-kutsusta, kokoonpano `players/info`- ja `players/stats/summed`-kutsuista. | Päiväämätöntä `/games`-syötettä ei kutsuta. Menneen kauden ottelulistaa ei siksi ole. Kauden tulos on taulukko ja kausiyhteenveto. |
| Liiga | Pelaajan ura | `players/info/{id}` ja `historical.regular` / `playoffs`, mukaan lukien aiemmat seurat. Maalivahdin torjuntaprosentti vain, jos pelipaikka on maalivahti. | Kenttäpelaajan urasumma lasketaan Liigan runkosarjakausista. |
| API-Football Pro | Valioliiga ja Veikkausliiga, vaihe 2 | Tyypillinen kattavuus alkaa noin kaudesta 2008-2010, sarjasta riippuen. Tarkkaa alkua ei ole varmistettu ilman avainta. | Sovitin palauttaa tyhjät listat. Ottelu, pelaaja ja joukkue vastaavat "tulee vaiheessa 2". |

## Välimuisti

Valmiita kausia ei haeta etukäteen. Pyyntö hakee yhden kauden ja tallentaa sen levyvälimuistiin (`CACHE_DIR`, JSON). Valmis kausi ei muutu, joten sen elinikä on kymmenen vuotta (`FINISHED_SEASON_TTL_MS`). Kuluva kausi pysyy lyhyessä eliniässä: sarjataulukko 15 minuuttia, joukkue, pistepörssi ja pelaaja 5 minuuttia, NHL:n live-ottelu 20 sekuntia ja Liigan päiväsyöte 10 sekuntia.

NHL:n kausiluettelo (`standings-season`) päivittyy kauden aikana, koska `standingsEnd` siirtyy. Sen elinikä on kuusi tuntia. Liigan kausilista on laskettu, ei haettu.

Tyypillinen koko on pieni. Yksi sarjataulukko on kymmeniä kilotavuja ja kausiluettelo noin 25 kilotavua. Vuosien selailu jää kymmeniin megatavuihin, ei erilliseen tietokantaan eikä massalataukseen. SQLiteä ei käytetä.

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

NHL-kauden tunniste on `20262027`. Liigan tunniste on päättymisvuosi, esimerkiksi `2027`. Ilman `season`-parametria vastaus on kuluva kausi. Kuluva kausi käyttää lyhyttä välimuistia, vaikka asiakas lähettäisi sen tunnisteen.
