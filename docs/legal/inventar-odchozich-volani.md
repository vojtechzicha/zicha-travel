# Inventář odchozích volání a úložiště v prohlížeči (položka 21)

Datum: 2026-08-16. **Pravidlo:** nový endpoint, cookie nebo klíč
localStorage = aktualizace tohoto souboru, zásad (`/soukromi` kap. 7 a
11), CSP v `next.config.mjs` a případně `zpracovatele-a-predavani.md` —
ve stejném PR.

## Odchozí volání (server)

| Cíl | Odkud | Co odchází |
| --- | --- | --- |
| Supabase (pooler, S3 API) | server | veškerá data aplikace |
| Resend API | server (`lib/email.ts`) | e-maily |
| Cloudflare `siteverify` | server (`lib/turnstile.ts`) | Turnstile token + IP |
| Microsoft `login.microsoftonline.com` | server + redirect | OAuth výměna |
| Google `accounts.google.com` + `oauth2.googleapis.com` | server + redirect | OAuth výměna |
| Apple `appleid.apple.com` | server + redirect (callback přichází jako POST od Applu) | OAuth výměna |
| PostHog EU | server-side jen přes rewrites `/ingest` | statistické události |
| Google Fotky (`photos.app.goo.gl`, `photos.google.com`, `goo.gl`) | server (`api/chatas/[id]/album-photos`, cache ~6 h) | URL veřejné stránky sdíleného alba — bez osobních údajů |
| Rohlík `identity.rohlik.cz` (OAuth, dynamická registrace klienta) | server + prohlížeč pokladníka (`api/shopping-items/rohlik/connect` a `/complete`; Rohlík vrací na `http://localhost/zicha-travel-rohlik`, adresu pokladník vloží zpět) | OAuth výměna pokladníkova účtu (PKCE); tokeny ukládáme šifrovaně |
| Rohlík MCP `mcp.rohlik.cz/mcp` | server (`api/shopping-items/rohlik/search` a `/send`, denní kontrola cen `api/rohlik-prices`; vždy s tokenem pokladníka) | hledaný text a seznam produktů s množstvím do pokladníkova košíku; při kontrole cen jen čísla produktů ze seznamu; žádná jména ani e-maily účastníků |

Konektor Claude (`/api/mcp`, docs/MCP.md) žádné nové odchozí volání
nepřidává: Claude volá nás (příchozí požadavky s tokenem uživatele) a
nástroje volají vlastní API aplikace uvnitř procesu. Jediný nástroj, který
sahá ven, je hledání a plnění košíku na Rohlíku, a to přes tutéž cestu
jako web (řádek Rohlík výše). Nová cookie ani klíč v prohlížeči nevznikají;
souhlasová stránka `/oauth/authorize` používá běžnou `payload-token`.

## Odchozí volání (prohlížeč návštěvníka)

| Cíl | Odkud | Co odchází |
| --- | --- | --- |
| `/ingest` (first-party proxy → PostHog EU) | AnalyticsProvider | anonymní události |
| `challenges.cloudflare.com` | TurnstileWidget (login, claim, hlasování v plánování) | signály prohlížeče |
| `api.open-meteo.com` | TripWeather (jen s koordináty + blízkým termínem) | souřadnice, IP |
| `api.paylibo.com` | QRPayment (`<img>`) | účet příjemce, částka, zpráva, IP |
| bucket S3 (presigned PUT) | ExpenseComposer upload | soubor účtenky |
| `lh3.googleusercontent.com` | AlbumMoments (jen přihlášení, chata se sdíleným albem Google Fotek) | IP při načtení náhledů fotek |
| `cdn.rohlik.cz` | ShoppingView (obrázky produktů v nákupním seznamu, `<img>`) | IP při načtení obrázků; CSP beze změny (`img-src https:`) |
| `tile.openstreetmap.org` | PlanningMap (mapa ubytování v plánování, `<img>` dlaždice; jen když má chata nebo chalupa souřadnice) | IP, která oblast mapy; CSP beze změny (`img-src https:`) |
| Google (Kalendář/Mapy), Mapy.com | až po kliknutí na odkaz | obsah odkazu |

Pozadí chat se od blockeru 10 hostují lokálně (fetch-and-store); staré
externí řádky převede `pnpm backgrounds:selfhost`. Admin fonty jsou v
`public/fonts`.

## Cookies

`payload-token` (1 rok, obnovuje se používáním / 2 h správci),
`zt_consent` (12 m),
`NEXT_LOCALE` (12 m), `oauth-state` + `oauth-return-to` (10 min),
`rohlik-oauth-state` (10 min, propojení pokladníka s Rohlíkem),
`zt_login_evt` (sekundy), `ph_*` (12 m, jen se souhlasem). Detaily a
právní režim: zásady kap. 11.

## localStorage

`zt_theme`, `chata-overview-mode`, `chata-selected-participant-*`,
`zt_session_refreshed_at`, PostHog `ph_*` (jen se souhlasem). Vedle toho
drží service worker (PWA) v Cache Storage prohlížeče kopie naposledy
otevřených stránek a dat pro offline režim — jen v zařízení, verzované
podle buildu a mazané s daty prohlížeče.
