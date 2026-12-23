# Odd Word Out

A hidden-word game for 3 to 16 players and one phone. Folder: `games/odd-word-out/`.
Same family as Undercover, Impostor and Mr. White, with our own name, look and wording.

## Rules

- **Regulars** all get the same word. The **impostor** gets a close word (and doesn't know they're the impostor) or only a hint (and knows). The **Blank** gets an empty card. Many people know the Blank as Mr. White, and the start screen says so.
- One clue each, around the table. Then everyone points and the player with the most fingers is out. A tie: nobody goes, next clues.
- A caught player who never had the word (Blank, or an impostor with a hint) gets one guess. Right: they win the round.
- The regulars win when everyone odd is caught. The others win when only one regular is left.
- Points: 2 to every regular (also those voted out), or 4 to each impostor or Blank still in, or 4 for the right last guess. Points stay when players or difficulty change.

Choices behind it:

- The regulars are always more than the others together, so the number of impostors and Blanks has a limit.
- The Blank never gives the first clue of a round.
- "I don't know this word" deals new words to everyone. Important with many languages at the table.
- A guess forgives typos and plurals. For another language or another name, the table can let it count.
- The words of a voted-out player stay secret until the end of the round.
- The idea came from the owner's example, https://edoardopaolini.github.io/Imposter-Game/ (Italian and English, impostor with a hint, no Mr. White). Its hints were loose associations, which is what the owner disliked. Code, words and texts here are our own.
- A word comes back only when all pairs of that level have been played on that phone.

## The words

`words.js` (English) and `words-it.js` (Italian): about 240 pairs each, of two words and one hint. The Italian list is its own list, not a translation. The app itself stays in English. Either word can be the secret one, so the hint must be true for both. The rules for a good pair and the meaning of easy, medium and hard are at the top of `words.js`. Read them before adding words.

How the list was checked (December 2026): the first version was rated by two reviewers who saw the pairs shuffled and without their level. They found pairs with nothing in common, hints that were too vague ("Film", "Red") and words that school English doesn't cover. About half the list was changed, then a new reviewer rated it blind again. The Italian list had its own blind check, which also caught hints that gave a word away by gender or number, and words with two meanings on their own card (batteria, vespa). All reviewers were AI: no real table has tested the words yet.

After a change: `node tools/test/odd-words.js`. It finds repeated words and hints that give a word away. If two words *feel* right is still a human decision.

Unlike Music Bingo and Rewind, nothing is printed, so these words can change at any time.
