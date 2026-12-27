# Testing

There's no test framework: small Playwright scripts in `tools/test/` that use the real pages.

```sh
node tools/test/bingo.js        # a full game, DJ file, reopening from a code
node tools/test/bingo-ties.js   # plays many games: no two printed cards may win together
node tools/test/bingo-two.js    # game 1 and game 2: no song twice, progress, codes, typos
node tools/test/bingo-play.js   # play buttons, in the app and in the saved playlist; ids match the song list
node tools/test/bingo-print.js  # all card designs to PDF, checks that titles fit
node tools/test/rewind.js       # phone game, scanned cards, moved and missing clips, card printing
node tools/test/odd-words.js    # Odd Word Out: no word twice, no hint that gives a word away
node tools/test/odd-word-out.js # Odd Word Out: full rounds with random votes, points, guesses, pictures
node tools/test/rewind-teams.js # Rewind in teams: names, whose turn it is, play again
node tools/test/rewind-decades.js # 40s to 2020s, 3 teams of 3 on a computer, printed sets unchanged
node tools/test/rewind-table.js   # the table on a computer: fits without scrolling, answers, reload, resize
node tools/test/rewind-howto.js # the animated rules: right and wrong place, no jumping buttons, clip
python3 tools/test/rewind-qr.py # scans the printed codes, checks the right answer is behind each
python3 tools/test/clips.py     # asks Apple for every clip
```

Pictures and PDFs go to `tools/test/out/` (not in git). **Look at them**: most design mistakes only show in the picture.
Needs: Node with Playwright, poppler (`pdftoppm`, `pdftotext`), and for the QR test `pip install opencv-python-headless`.

`tools/test/browser.js` serves the files inside the test browser at `http://local.test/`, so no web server is needed.

## Traps we fell into

- **Titles measured wrong with "reduce motion" on.** A CSS transition was still running while the size was measured. Print and preview elements therefore have `transition: none !important`. Keep it.
- **After `page.pdf()` the page measures wrong.** Use a new page for every PDF.
- **Clicks hit the sticky button.** At the bottom of the setup screens it covers other options. Click with `el.click()` inside the page.
- **Full-page screenshots show the sticky bar and button in the middle.** That's the screenshot, not a bug.
- **`file://` pages can't load the fonts**, so titles get other widths. Use `local.test`.
- **OpenCV misses a good QR code now and then.** Try other sizes or a second reader (jsQR) before blaming the code.
- The test browser can't play Apple's clips (no AAC). The tests use a silent WAV instead.

## Network in Claude's cloud sessions

The site itself (`sirsirio.github.io`) can't be opened from there. To see if a deploy worked, read the check runs of the commit:
`gh api repos/SirSirio/strangers-table/commits/<sha>/check-runs`

The environment "strangers-table" allows `musicbrainz.org`, `en.wikipedia.org`, `it.wikipedia.org`, `itunes.apple.com` and `audio-ssl.itunes.apple.com`, for checking years and clips. Be gentle: Apple allows about 20 searches a minute, MusicBrainz 1 request a second, and Wikipedia wants many titles in one request instead of many requests.
