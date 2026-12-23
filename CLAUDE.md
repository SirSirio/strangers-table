# strangers table: read this first

Party games on a static website. Plain HTML, CSS and JavaScript: no build, no backend, no accounts.
Live at https://sirsirio.github.io/strangers-table/ (GitHub Pages, `main` branch, root folder).

## Where things are written down

| File | What's in it |
|---|---|
| `docs/STATUS.md` | What's live, what isn't, open questions, what to do next. **Update it at the end of every session.** |
| `docs/music-bingo.md` | Music Bingo: rules, game codes, frozen song list, print designs, DJ file, history of choices |
| `docs/rewind.md` | Rewind (put songs in order by year): rules, clips, QR cards, how the years were checked |
| `docs/odd-word-out.md` | Odd Word Out (impostor and Mr. White game): rules, how the words were chosen and checked |
| `docs/testing.md` | How to test without a web server, known traps, the scripts in `tools/` |
| `README.md` | Public description, how to run, how to add a game |

## Rules that must not be broken

1. **Don't change the Music Bingo songs, their order or their years before 2027** (`games/music-bingo/data.js`), unless the owner asks. Cards are printed for a party. Any change makes the printed game codes useless. See `docs/music-bingo.md`.
2. **Never change or reuse a song code in `games/rewind/songs.js`.** The codes are inside the QR codes on printed, laminated cards. The site address must stay the same for the same reason.
3. **Only publish (push to `main`) when the owner says so.** Work on a branch and show pictures of visual changes first.
4. **Don't spoil the games.** Never show songs from a real game in chat or previews. Use a sample game.
5. When any file changes, bump `VERSION` in `sw.js`. New files also go in its `FILES` list.
6. This repository is public: no private details in code, docs or commits.

## How the owner likes to work

- Writes short messages, often by voice, in English with some Italian. Explain in plain words, without code talk. End with the link and clear steps.
- Wants to see designs as pictures before they go live.
- Taste: festive and rich designs for holidays, one clear idea per design. Disliked palettes with many pastel colours, "cheap" plain layouts and anything overwhelming. Rounded corners are good.
- Plays music with Metrolist, an Android app for YouTube Music, not Spotify. Copy buttons and `music.youtube.com` links are the useful ones.
- Prints at home in colour, cuts, and laminates.
- Song taste: famous sing-along hits. For Italian 2000s and 2010s: rap and pop-rap.

## House style

- Reuse `assets/css/base.css` and `assets/js/icons.js` (Phosphor icons). No emoji in the interface.
- Buttons are pills, cards have 20px corners, accent colour `#ff5a36`. Fonts: Bricolage Grotesque and Figtree. Light and dark mode.
- App text is in short, plain English.
- Original games only. Similar rules to a known game are fine, but use our own name, look and wording.
