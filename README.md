# Geos: map quizzes

Geography games played on a map. The home page (`/`) lists the games; so far there is one:

## Capitals (`/capitals/`)

You're shown a country highlighted on a map and you type its capital.

Two ways to play, chosen on the start screen:

- **One at a time:** each country is highlighted in turn and you type its capital.
- **Name them all:** pick a region and type every capital you can think of, in any order. An exact answer is accepted as you type, and its country fills in on the map. Press Enter for small typos, or when one capital is the start of another (`Kuwait` / `Kuwait City`). Typing a capital from outside the region tells you whose it is. **Give up** ends the round and lists the ones you missed; you can then practise those one at a time. Best scores are kept separately for this type.

**Regions:** both game types can also be played on a smaller region:

- Africa: North (6), West (16), Central (9), East (13), Southern (10)
- Europe: Western (25), Eastern (21)
- Asia: East & Southeast (17), South & Central (13), Western Asia (17)

The rest of this list describes *One at a time*:

- **Modes:** The World (196 countries), Africa, Asia, Europe, North America, South America, Oceania. The map stays on the whole mode area (e.g. all of Europe) and highlights each country; very small countries get a pulsing marker.
- **Map:** a plain map with country borders (Natural Earth 1:50m), drawn on a canvas. Drag to pan, scroll or pinch to zoom.
- **Guess until you get it:** a correct answer is accepted as soon as you've typed it, with no need to press Enter (Enter is only needed for small typos, or when one accepted answer is the start of another, like `Kuwait` / `Kuwait City`). A correct guess moves straight on, and the capital flashes on the map. A wrong guess (on Enter) keeps you on the same country so you can try again.
- **Reveal** is the only way to miss a country: it shows the answer and counts as missed, and you have to type the capital out before moving on. Normally a revealed country is closed for good.
- **Revealed countries come back** (setting, off by default): a revealed country is asked again a few countries later until you get it right. It still counts as missed; the results list it as "got it later".
- **Skip** sets a country aside (shown in purple). Go back to it from the skipped list in the top bar or by clicking it on the map; any you leave come back at the end of the round.
- **Show country names** (on the start screen and in the question panel) can be turned off so you identify countries from the map alone. Best scores are kept separately for rounds played with names hidden.
- **Answers:** accents and punctuation are optional, `St.` = `Saint`, and small typos are accepted. Alternate and former capitals are also accepted (e.g. Bujumbura, La Paz, Kiev).
- At the end you can retry only the ones you missed.
- **Dark and light mode** follow your system setting by default; the toggle remembers your choice. Best scores are saved in `localStorage`.

## Run

No build step and no network needed. Open `public/index.html` in a browser, or serve the folder:

```sh
cd public && python3 -m http.server 8000   # then visit http://localhost:8000
```

## Deploy

The site is a Cloudflare Worker named `geos`, served at geos.joswinjohn.com (set in `cloudflare.config.ts`). Deploy with the `cf` CLI:

```sh
npm install          # installs cf, which the config imports
cf deploy public
```

## Files

All under `public/`.

| Path | What |
| --- | --- |
| `index.html`, `home.css`, `home.js` | Home page: the game picker |
| `shared.css` | Shared by every page: theme colours, buttons, top bar, sheets |
| `theme.js` | Shared: applies the saved or system theme before first paint |
| `capitals/` | The Capitals game (`index.html`, `styles.css`, `app.js`) |
| `data/capitals.js` | Countries, capitals, accepted alternates, continent, capital coordinates (Israel is not included) |
| `data/world.js` | Country borders: world-atlas `countries-50m` (Natural Earth, public domain) |
| `data/world-lo.js` | Simplified copy of the borders for zoomed-out views |
| `vendor/` | d3 v7.9.0 and topojson-client v3.1.0 |

Continent grouping: Russia and Cyprus count as Europe; Turkey, Georgia, Armenia and Azerbaijan count as Asia; Central America and the Caribbean count as North America.

Region grouping (the `sub` field in `data/capitals.js`):

- **Africa** follows the UN regions, except that Zambia, Zimbabwe, Malawi, Mozambique and Madagascar count as Southern Africa rather than East Africa. Sudan is in North Africa; Angola is in Central Africa; Mauritius, Comoros and Seychelles are in East Africa.
- **Europe:** Eastern Europe is the former Eastern Bloc, the former Soviet Union and former Yugoslavia, plus Albania and Kosovo. Everything else, including Finland, Greece and Cyprus, is Western Europe.
- **Asia:** Western Asia is the Middle East and the Caucasus, including Iran and Turkey. South & Central Asia is the Indian subcontinent, Afghanistan and the five Central Asian republics.
