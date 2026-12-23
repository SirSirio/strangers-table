# Music Bingo

Folder: `games/music-bingo/`

| File | Job |
|---|---|
| `data.js` | Song lists `[title, artist, year]`, `DATA_VERSION` |
| `game.js` | Everything else: codes, cards, screens, printing, DJ file |
| `festive.js` | Artwork for the festive printed cards (SVG, in millimetres) |
| `game.css` | Styles, including print |

## How a game works

- The host picks songs (International, Italian, or both), decades, card size (5×5 with a free middle, or 4×4), length (30, 45 or 60 songs) and prizes (2 to 5).
- A **line is a full row**, no columns or diagonals: easier to check on paper, prizes spread out better, and it matches the pandoro's layers.
- Prizes in order: 1 line, 2 lines, ... and the full card is always last. A 4×4 card has at most 4 prizes.
- With 45 songs and about 15 cards, the prizes come after about 18, 28, 34 and 41 songs. Full cards come after about 90% of the songs, whatever the number of players.
- Players use a printed card (numbers 1 to 60) or their phone (1000 to 9999), mixed in one game if they like. The host checks a card by its number.
- The app doesn't play music. It shows one song at a time, so the host can play too.

## Game codes

Everything is in the code, nothing is stored on a server. 5 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` = 25 bits:

`seed (11) | prizes (2) | length (2) | song sets (2) | list version (3) | size (1) | decades (4)`

- The code decides which songs are in the game, their order, and every card. So "Host a game you printed" plus the code brings back the same game on any phone, at any time.
- Songs already played are only stored on the hosting phone (`localStorage`, `st.mb.host.v1`).
- Old 4-character codes get a message asking for the new code.

## The song list is frozen

`DATA_VERSION` is 5. Adding, removing, reordering or re-dating songs changes the cards of existing codes. If the list ever changes:

1. Raise `DATA_VERSION` (1 to 7, then back to 1). Old codes are then refused instead of giving wrong cards.
2. Tell the owner that printed cards stop working.
3. Update the counts in `README.md` and the home page.

Now: 263 international (46 / 59 / 61 / 97 by decade) and 65 Italian (17 / 16 / 11 / 21). The owner reviewed every list on a private page called "Music Bingo song review" (Claude artifact, it has its own saved data). The lists here are the final result.

## Printed cards

| Design | Per A4 | |
|---|---|---|
| Christmas jumper | 2 | Knitted title, reindeer. Default |
| Candy cane | 2 | Striped frame, holly. Least ink |
| Pandoro | 1 | Straight sides, deep star ridges, sugared star on top, red table. Each row is a layer |
| Classic | 2 | Plain, six one-colour palettes |

All in colour and in black & white (pure black, no grey text).

- Squares are always light, so a pen cross shows.
- `fitPrint()` measures each title and shrinks it to fit. No word is ever split.
- The preview uses songs from another game on purpose, so it doesn't spoil.
- SVG pattern ids must be different on every card (`uid()`): a pattern inside a hidden preview doesn't print.

Tried and rejected by the owner: pastel rainbow, Retro, Sunset, Disco, "New Year" and "Cenone" palettes, a black record as the free square, outlined poster style for black & white, a bell-shaped pandoro, baubles.

## Save playlist

Downloads one HTML file that runs the whole game offline: one song at a time, copy button, YouTube Music link, card check, prizes. Upcoming songs are hidden, also in the file's source (encoded). It reuses the app's own functions, so its cards are always the same.
