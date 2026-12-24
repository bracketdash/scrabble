# Scrabble Helper

Finds every play for your tiles on a Scrabble board, scores each one, and suggests the best.

1. Go here: https://bracketdash.github.io/scrabble/
2. Type your tiles. Use `?` or a space for a blank.
3. Add the words on the board: tap a square and type. Tap the square again (or press Space) to type down instead of across. For a blank, hold Shift as you type its letter, or press **Blank** afterward.
4. The best plays appear as you go. Tap one to see it on the board, and **Play** to put it down and take its tiles off your rack.

When someone plays a word, type it in to see what it scores, then press **Someone else did**. If it was yours, **I played it** takes the tiles off your rack too. **Undo** goes back one step at a time. The game is saved in your browser.

**Tiles left** counts the tiles you can't see: the ones in the bag and on the other racks.

## Best overall, or most points

**Most points** puts the highest score first. **Best overall** also counts the tiles you'd keep: an S or a blank is worth holding on to, and a Q or a pile of vowels isn't. Once the bag is empty, it counts the points you'd get for going out instead. (It takes seven tiles to be on the other rack, as in a game for two. With more players, the bag runs out a little sooner than it thinks.) In 360 made-up games between the two, best overall won 222, by about 28 points a game on average.

It doesn't look at what your play opens up for the next player, or guess what they hold.

## Which words count

The official Scrabble word lists aren't included, because they're copyrighted: NASPA's list (used in the United States and Canada) and Collins Scrabble Words (used in most other places) belong to their publishers, and can't be passed on without permission. If you have your own copy, you can load it into the page (see below).

Instead, the page uses ENABLE, a public domain list of about 173,000 words made for word games, plus some newer words it's missing, such as QI, ZA and EMOJI. That's close to the official lists, but not the same, so check a word you're not sure of. Rude words are never suggested, but the page accepts one that's played.

Under **Check or change words** you can:

- look up a word, then allow it or leave it out;
- use your own list, if you have the official one as a text file with one word on each line (anything after the first word is ignored, so a list with meanings works too). It's read and kept in your browser, and never sent anywhere.

## How it works

The word list is held as a tree of letters. For each row and column, the search starts from every square a word could begin on and walks down the tree, using the tiles on the board where there are some and yours where there aren't. It works out beforehand which letters each empty square could take, given the words that would cross it, so it never goes far down a dead end. That takes a few hundredths of a second, or about a quarter of a second with two blanks.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window and the light / dark / system switch. Its utils plugin saves the game and [AnnaGram](https://bracketdash.github.io/anna-gram/), a word library that plugs into Playset, brings the ENABLE list and the newer words. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `scrabble.js` (the scoring and the search) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. They check the scoring against plays worked out by hand, compare the search with a plain one that tries every word in every place, and play whole games to see that every score, word and tile adds up. `GAMES=60 node tests/games.test.js` plays more games. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.

Scrabble is a trademark of Hasbro and of Mattel. This helper isn't connected with them.
