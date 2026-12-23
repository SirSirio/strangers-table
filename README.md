# strangers table

Party games for any table: friends, strangers, or both. One phone, works offline.

**Play:** https://sirsirio.github.io/strangers-table/

## Games

- **Fake Translation** (3 to 12 players). Someone shares a real word from their language, everyone else secretly writes a fake meaning, and the table tries to find the real one.
- **Music Bingo** (2 to 60 players). One phone plays DJ with 328 hits from the 80s to the 2010s: 263 international and 65 Italian. Players join on their own phones with a 6-letter code, or play on printed cards. Games last 20, 30 or 45 songs (25 to 55 minutes), with 2 to 5 prizes, and printed cards never tie. A second game for the same evening uses other songs. Printed cards come in festive designs (Christmas jumper, candy cane, pandoro) or plain.
- **Rewind** (2 to 8 players or teams). Hear 30 seconds of a mystery hit and place it in your line of songs by the year it came out. Pass one phone around, or print cards with a QR code on the front and the answer on the back. The clips come from Apple Music, so this one needs internet.
- **Odd Word Out** (3 to 16 players). Everyone gets the same secret word, except the impostor, who gets a close word or a hint, and the Blank, who gets nothing. One clue each, then the table votes. Three difficulty levels, words in English or Italian.
- More coming: The Odd Artist, Somewhere Between, Find Someone Who.

## How it works

- Plain HTML, CSS and JavaScript. No build step, no backend, no accounts.
- One phone is passed around the table. Nothing leaves the phone: games and collected words are kept in `localStorage`.
- A service worker (`sw.js`) caches everything on the first visit, so the games keep working without Wi-Fi (Rewind needs internet for its clips). Add it to your home screen to open it like an app.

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

## Working on it

Start with [CLAUDE.md](CLAUDE.md) and [docs/STATUS.md](docs/STATUS.md): rules, current state and decisions.

## Credits

Icons by [Phosphor](https://phosphoricons.com) (MIT). Fonts: Bricolage Grotesque, Figtree and Berkshire Swash (SIL Open Font License). QR codes by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
