# Music Bingo

Folder: `games/music-bingo/`

| File | Job |
|---|---|
| `data.js` | Song lists `[title, artist, year]`, `DATA_VERSION` |
| `videos.js` | YouTube video id per song, for the play button. Safe to change: codes and cards don't depend on it |
| `game.js` | Everything else: codes, cards, screens, printing, DJ file |
| `festive.js` | Artwork for the festive printed cards (SVG, in millimetres) |
| `game.css` | Styles, including print |

## How a game works

- The host picks songs (International, Italian, or both), decades, card size (5×5 with a free middle, or 4×4), length (20, 30 or 45 songs), how many cards get printed, and prizes (2 to 5).
- **Lengths** at 1 minute per song, with pauses: 20 songs = 25 min (4×4 cards only), 30 = 40 min, 45 = 55 min. The owner found an hour too long, so 60 songs was retired. It stays in the `LENGTHS` list because codes store the place in that list. Only add at the end.
- A **line is a full row**, no columns or diagonals: easier to check on paper, prizes spread out better, and it matches the pandoro's layers.
- Prizes in order: 1 line, 2 lines, ... and the full card is always last. A 4×4 card has at most 4 prizes.
- With 45 songs and about 15 cards, the prizes come after about 18, 28, 34 and 41 songs. Full cards come after about 90% of the songs, whatever the number of players.
- Players use a printed card (numbers 1 to 60) or their phone (1000 to 9999), mixed in one game if they like. The host checks a card by its number.
- The app doesn't play music itself. It shows one song at a time, so the host can play too.
- **"Play in my music app"** opens the phone's share sheet with the song's YouTube Music link; the host picks Metrolist and the song plays. A tapped link opens Chrome instead (tested by the owner). Share only the `url`: Android puts a title or text in front of it and the app can't read it. Metrolist seems to understand links to one video, not searches, so every song has a video id. No share button on most laptops.
- The ids come from Wikipedia and web search, and were checked with YouTube's oembed (title and channel). Chosen on purpose: Macarena (Bayside Boys Remix), Blue (Gabry Ponte mix), The Man Who Sold the World (MTV Unplugged).

## No ties

The code fixes the song order and every card, so the winners are known before the game starts. `pickGame()` tries at least 400 codes and keeps one where no two printed cards (1 to the number of cards asked) win a prize on the same song. Among those it prefers games that stay free of ties if the last 1 to 3 cards aren't used, and, with 6 cards or more, where each prize goes to a different card. With 5 or fewer it's left to chance. Owner's choice: the app must not tell players about this, so they keep hoping for a second prize. Without this, about 2 of 3 games with 45 songs, 10 cards and 5 prizes had a tie.

- Only for printed cards, handed out from number 1. Phone cards have random numbers, so they can tie.
- A missed song or a late shout can still give two winners. The game can't prevent that.
- Undo must never change the song order (it used to), or the promise breaks.
- The last 30 codes made on a phone aren't used again (`st.mb.made.v1`).

## Game 2

"Make game 2" on the code screen makes a second game for the same evening, with its own code, cards and settings.

- The code holds a **split** (6 bits, puts all 328 songs in one order) and a **part**. Game 1 takes songs from the front, game 2 from the back (`songsFor()`). So songs only repeat when the mix is too small for both games. Italian only: 30 + 30 and 45 + 20 have no repeats, 45 + 45 has 25. The setup screen says how many.
- The two games are kept together on the host's phone (`host.other`), each with its own progress. Opening both codes on another phone pairs them again.
- Cards and the saved playlist say "Game 1" or "Game 2" next to the code. If game 1 was printed before game 2 was made, its cards only say "Game".

## Game codes

Everything is in the code, nothing is stored on a server. 6 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` = 30 bits, mixed so that a typo is nearly always refused:

`prizes (2) | length (2) | song sets (2) | list version (3) | size (1) | decades (4) | split (6) | part (1) | seed (9)`

- Codes of 5 characters (before 24 December 2026) have an 11-bit seed and no split. They still open the same game, but have no game 2 and weren't checked for ties.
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
- The preview uses songs from another game on purpose (another split), so it doesn't spoil. Measure it before scaling it down, or long titles get cut.
- SVG pattern ids must be different on every card (`uid()`): a pattern inside a hidden preview doesn't print.

Tried and rejected by the owner: pastel rainbow, Retro, Sunset, Disco, "New Year" and "Cenone" palettes, a black record as the free square, outlined poster style for black & white, a bell-shaped pandoro, baubles.

## Save playlist

Downloads one HTML file that runs the whole game offline: one song at a time, copy button, YouTube Music link, card check, prizes. Upcoming songs are hidden, also in the file's source (encoded). It reuses the app's own functions, so its cards are always the same.
