# Geos: map quizzes

Geography games played on a map. The home page (`/`) lists the games: Capitals, Countries, Rivers and Borders. The first three run on the same quiz (`public/quiz/`), set up per game at the top of `quiz.js`; Borders has its own script.

## Capitals (`/capitals/`)

You're shown a country highlighted on a map and you type its capital.

Two ways to play, chosen on the start screen:

- **One at a time:** each country is highlighted in turn and you type its capital.
- **Name them all:** pick a region and type every capital you can think of, in any order. An exact answer is accepted as you type, and its country fills in on the map. Press Enter for small typos. When one answer is the start of another (`Kuwait` / `Kuwait City`), the short one is accepted straight away and the box clears; if the next letters you type finish the longer answer, it replaces the short one, and anything else counts as a fresh answer. Typing a capital from outside the region tells you whose it is. **Give up** ends the round and lists the ones you missed; you can then practise those one at a time. Best scores are kept separately for this type.

**Regions:** both game types can also be played on a smaller region:

- Africa: North (6), West (16), Central (9), East (13), Southern (10)
- Europe: Western (25), Eastern (21)
- Asia: East & Southeast (17), South & Central (13), Western Asia (17)

The rest of this list describes *One at a time*:

- **Modes:** The World (196 countries), Africa, Asia, Europe, North America, South America, Oceania. The map stays on the whole mode area (e.g. all of Europe) and highlights each country; very small countries get a pulsing marker.
- **Map:** a plain map with country borders (Natural Earth 1:50m), drawn on a canvas. Drag to pan, scroll or pinch to zoom.
- **Guess until you get it:** a correct answer is accepted as soon as you've typed it, with no need to press Enter (Enter is only needed for small typos; if the answer is the start of a longer one, like `Kuwait` / `Kuwait City`, the rest of the longer one is cleared away rather than left in the next question's box). A correct guess moves straight on, and the capital flashes on the map. A wrong guess (on Enter) keeps you on the same country so you can try again.
- **Reveal** is the only way to miss a country: it shows the answer and counts as missed, and you have to type the capital out before moving on. Normally a revealed country is closed for good.
- **Revealed countries come back** (setting, off by default): a revealed country is asked again a few countries later until you get it right. It still counts as missed; the results list it as "got it later".
- **Skip** sets a country aside (shown in purple). Go back to it from the skipped list in the top bar or by clicking it on the map; any you leave come back at the end of the round.
- **Show country names** (on the start screen and in the question panel) can be turned off so you identify countries from the map alone. Best scores are kept separately for rounds played with names hidden.
- **Answers:** accents and punctuation are optional, `St.` = `Saint`, and small typos are accepted when you press Enter; the answer then shows what you typed ("Germany (you put Germny)"). Alternate and former capitals are also accepted (e.g. Bujumbura, La Paz, Kiev).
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
| `quiz/quiz.js`, `quiz/quiz.css` | The map quiz Capitals, Countries and Rivers run on; `GAMES` at the top holds each game's settings and wording |
| `capitals/index.html`, `countries/index.html`, `rivers/index.html` | Those games' pages (`<body data-game="…">` picks the game) |
| `borders/` | The Borders game: its page, script and styles |
| `data/capitals.js` | Countries, capitals, accepted alternates, continent, capital coordinates (Israel is not included) |
| `data/country-names.js` | Other accepted country names for the Countries and Borders games |
| `data/rivers.js` | River paths and names for the Rivers game (built by `tools/build-rivers.py`) |
| `data/world.js` | Country borders: world-atlas `countries-50m` (Natural Earth, public domain) |
| `data/world-lo.js` | Simplified copy of the borders for zoomed-out views |
| `vendor/` | d3 v7.9.0 and topojson-client v3.1.0 |

## Countries (`/countries/`)

The same quiz, but you type the country's name, which is never shown. Both ways to play (one at a time, name them all) work on The World and the six continents; there are no region maps and no "show country names" setting. Common short and former names are accepted (UK, Ivory Coast, Czech Republic, Burma, Swaziland…); they are listed in `data/country-names.js`. When one name is the start of another (`Niger` / `Nigeria`, `Guinea` / `Guinea-Bissau`, `UK` / `Ukraine`), the short one is accepted at once, as in Capitals: typing on to the longer name swaps it for that one.

Best scores and settings are kept per game in `localStorage` (`geos.capitals.*`, `geos.countries.*`, `geos.rivers.*`, `geos.borders.best`).

## Rivers (`/rivers/`)

The same quiz again, with 53 of the world's major rivers drawn over the map: a river is highlighted and you type its name, or you name every river you can. It has The World and five continents (Oceania, with only the Murray and Darling, is left out as a map of its own; both rivers are in The World). "River" is optional either side ("Nile River", "River Nile"), and other common names work (Yellow River, Chang Jiang, Dnieper, Ganga, Zaire…).

The rivers are in `data/rivers.js`, built by `tools/build-rivers.py` from Natural Earth's 1:10m rivers (public domain): each river is the Natural Earth sections that make it up, simplified to about 1 km. The Paraguay is missing from Natural Earth and the St. Lawrence stops at Cornwall, so those two are traced by hand through towns on their course and are approximate. To rebuild, download `ne_10m_rivers_lake_centerlines.geojson` and run `python3 tools/build-rivers.py path/to/it.geojson > public/data/rivers.js`.

## Borders (`/borders/`)

You're given a country, shown on its own in empty space, and name every country it shares a land border with; each neighbour appears on the map as you name it, and the map zooms out when one doesn't fit. Hover over (or tap) a country on the map for its name. A game is five countries, drawn at random from those with at least two neighbours; any country can be an answer. Borders also includes Israel, which the other games leave out. Each country scores right guesses ÷ all guesses as 0–100 points (5 right in 6 guesses is 83), so a game is out of 500. Every guess is made with Enter (nothing is accepted while typing, so `Niger` and `Nigeria` are never confused); small typos are accepted, and repeats and names that aren't countries never count. Giving up shows the neighbours you missed, each counted as a wrong guess.

Neighbours come from the shared edges in the map (`data/world.js`), with fixes in `borders/borders.js`: Somaliland counts as part of Somalia, and two borders too small for the map are added (Botswana–Zambia at Kazungula, Spain–Morocco at Ceuta and Melilla). France borders Brazil and Suriname through French Guiana. Some answers count neither way: places that aren't in the country list (Western Sahara, Hong Kong…), the UK for Spain (Gibraltar) and the Netherlands for France (Saint Martin).

## Data

Continent grouping: Russia and Cyprus count as Europe; Turkey, Georgia, Armenia and Azerbaijan count as Asia; Central America and the Caribbean count as North America.

Region grouping (the `sub` field in `data/capitals.js`):

- **Africa** follows the UN regions, except that Zambia, Zimbabwe, Malawi, Mozambique and Madagascar count as Southern Africa rather than East Africa. Sudan is in North Africa; Angola is in Central Africa; Mauritius, Comoros and Seychelles are in East Africa.
- **Europe:** Eastern Europe is the former Eastern Bloc, the former Soviet Union and former Yugoslavia, plus Albania and Kosovo. Everything else, including Finland, Greece and Cyprus, is Western Europe.
- **Asia:** Western Asia is the Middle East and the Caucasus, including Iran and Turkey. South & Central Asia is the Indian subcontinent, Afghanistan and the five Central Asian republics.
