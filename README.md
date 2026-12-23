# strangers table

Party games for any table: friends, strangers, or both. One phone, works offline.

**Play:** https://sirsirio.github.io/strangers-table/

## Games

- **Fake Translation** (3 to 12 players). Someone shares a real word from their language, everyone else secretly writes a fake meaning, and the table tries to find the real one.
- **Music Bingo** (2 to 60 players). One phone plays DJ with 328 hits from the 80s to the 2010s: 263 international and 65 Italian. Players join on their own phones with a 5-letter code, or play on printed cards. Games last 30, 45 or 60 songs, with 2 to 5 prizes. Printed cards come in festive designs (Christmas jumper, candy cane, baubles, pandoro) or plain.
- More coming: The Odd Artist, Somewhere Between, Find Someone Who.

## How it works

- Plain HTML, CSS and JavaScript. No build step, no backend, no accounts.
- One phone is passed around the table. Nothing leaves the phone: games and collected words are kept in `localStorage`.
- A service worker (`sw.js`) caches everything on the first visit, so the games keep working without Wi-Fi. Add it to your home screen to open it like an app.

## Run it locally

Double-click `index.html` and it plays. For offline mode and the custom fonts you need a real web server:

```sh
python -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

GitHub Pages: Settings, Pages, deploy from the `main` branch, root folder.

When you change any file, bump `VERSION` in `sw.js` so phones that already cached the old version get the new one. If you add a file, add it to the `FILES` list in `sw.js` too.

## Adding a game

1. Create `games/<game-name>/` with its own `index.html`, CSS and JS.
2. Reuse `assets/css/base.css` (colours, fonts, buttons) and `assets/js/icons.js`.
3. Add a card for it in the games section of `index.html`, and its files to `sw.js`.

## Credits

Icons by [Phosphor](https://phosphoricons.com) (MIT). Fonts: Bricolage Grotesque and Figtree (SIL Open Font License).
