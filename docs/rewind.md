# Rewind

Folder: `games/rewind/`. Hear a mystery song, place it in your line by the year it came out.

| File | Job |
|---|---|
| `songs.js` | 459 songs: `[code, title, artist, year, 0 int / 1 ita, single year, Apple track id, clip]` |
| `game.js` | Phone game, mystery player for cards, card printing |
| `assets/js/qrcode.js` | QR code maker (MIT), also used by the home page |

The rules of "put it in order" games are common property. Name, cassette look and texts are ours: keep it that way.

## Two ways to play

**Phone.** Three modes:
- **Solo:** 2 to 8 players, each with their own line, first to 5, 8 or 10 points.
- **Teams:** 2 to 4 teams (red, blue, green, yellow), one line per team. Names are optional, up to 24. New names go to the smallest team, a tap moves a name to the next team, "Mix the teams" shuffles. With names, the app says who in the team holds the phone, taking turns. In the code this is mode `teams`; `team` is the older Together mode.
- **Together:** one line for everybody, 3 lives.
- **On a computer** (900 px and wider) a game is played on a green table: cards next to each other, all teams' lines on top (`tableTurn`, `tableResult`, `board`). Cards keep a `data-key`, so `move()` lets them travel between screens; the card turns over where it was put. Phones keep the list.
- **Decades (since 27 December 2026):** 1940s to 2020s. A phone game takes at most 30 songs per decade, a new pick each time (`gamePool`), so no decade takes over. `mask` is for phone games, `printMask` for printing: it starts with the first 324 songs, and `rewind-decades.js` checks that the printed sets of 60 and 120 never change.
- The years of the 1940s-70s and 2020s songs were set by hand and only partly checked against MusicBrainz and Apple, less carefully than the first 324.

Right place: keep the song. Exact year as well: 1 extra point. Everyone gets the same number of turns, and a tie means another round. Same year on either side counts as right.

**Printed cards.** QR code on the front, year, title and artist on the back (colour = decade). Italian songs have a small flag on the **front**, so they can be left out without seeing any answer (a white dot in black & white).
- The cards page explains the rules as an animated scene (`renderHowTo`, `.hw-*`): one card goes through a whole turn, and you place it yourself. A step only changes `data-step`, CSS does the moving. The print page shows how the paper turns or folds (`sheetFigure`).
- 6.2 cm (12 per page) or 4.7 cm (24 per page); 60, 120 or all cards.
- Two-sided: the back page is mirrored, so choose "flip on long edge". Or one-sided: front and back next to each other, fold on the dotted line.
- Smaller sets are spread evenly over the years and are always the same for the same choices, so a lost sheet can be printed again.
- A scanned code opens `.../games/rewind/#K7Q`: a page that plays the clip and shows nothing else until you tap. It also links to the rules ("New here? How to play"), so nobody needs to bring them; the back button returns to the same song.

**Printed cards depend on three things:** the site address (`HOME` in `game.js`), the song codes, and this page staying online.

## The clips

- 30-second previews from Apple, no account needed. They need internet.
- The address is stored per song. If Apple moves a clip, the page asks Apple for the new address with the track id, once, before showing an error.
- The title never shows: not in the page, the tab, or on the lock screen (`mediaSession`).
- The answer links to Apple Music (as thanks for the clip) and YouTube Music.

## Which year counts

**The year the recording you hear first came out, on an album or as a single.** If the single came later, the answer says so ("On the album in 1982, a single in 1983").

Checked in December 2026 against Wikipedia (English and Italian) and Apple Music, with MusicBrainz for some. 28 years differ from Music Bingo, which has years from memory.

Left out, because the sources give more than one year: Better Off Alone, Thank You (Dido), Royals, Turn the Lights Off.

Chosen on purpose:
- Take On Me is 1985, the version everyone knows. An earlier recording came out in 1984.
- Macarena is the Bayside Boys Remix, 1995. The original is from 1993.
- Old Town Road is the version with Billy Ray Cyrus, 2019.
- The Man Who Sold the World is Nirvana's unplugged version, 1994.

## Adding or fixing a song

1. `python3 tools/find-song.py "Title" "Artist"` shows Apple's versions, Wikipedia's release text, and a new unused code.
2. Pick the **original** recording: not live, karaoke, remix, sped up, or re-recorded. Watch the album name and length. Search results often put a wrong version first.
3. Decide the year with the rule above and add the row. Fixing a year or clip of an existing song is fine; changing its code is not.
4. Run the tests in `docs/testing.md`.
