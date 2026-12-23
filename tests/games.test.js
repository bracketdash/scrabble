// Scrabble Helper checks: whole games. Run with: npm test, or node tests/games.test.js
"use strict";
const { S, Random, dict, bagOf } = require("./shared.js");
const { check, eq, section, done } = require("./check.js").suite();

const rng = Random.seeded(process.env.SEED || "scrabble games");

section("whole games", () => {
  let slow = 0, plays = 0, bad = [], wins = 0, diff = 0;
  const GAMES = Number(process.env.GAMES) || 4;
  for (let g = 0; g < GAMES; g++) {
    const bag = bagOf(rng), racks = ["", ""], score = [0, 0];
    let board = S.EMPTY, passes = 0, p = g % 2;
    while (passes < 2) {
      while (racks[p].length < 7 && bag.length) racks[p] += bag.pop();
      const t = Date.now();
      let list = S.plays(board, racks[p], dict);
      slow = Math.max(slow, Date.now() - t);
      if (p === 0) list = S.byBalance(list, board, racks[p]);
      const m = list[0];
      if (!m) passes++;
      else {
        passes = 0; plays++;
        const read = S.readPlay(board, m.tiles);
        if (!read.ok || read.score !== m.score || !read.words.every(dict.has) || S.rackAfter(racks[p], m.tiles) !== m.left) bad.push([board, m]);
        board = S.place(board, m.tiles); score[p] += m.score; racks[p] = m.left;
        if (!racks[p] && !bag.length) { const rest = [...racks[1 - p]].reduce((a, c) => a + S.POINTS[c === "?" ? 26 : c.charCodeAt(0) - 97], 0); score[p] += 2 * rest; break; }
      }
      p = 1 - p;
    }
    if (!S.wordsOn(board).every((w) => dict.has(w.word))) bad.push(board);
    if (S.unseen(board, racks[0] + racks[1] + bag.join("")).some(Boolean)) bad.push("tiles");
    wins += score[0] > score[1]; diff += score[0] - score[1];
  }
  eq(`${plays} plays: every score, word and rack adds up`, bad.slice(0, 1), []);
  console.log(`  minding the tiles you keep won ${wins} of ${GAMES} against points alone, by ${(diff / GAMES).toFixed(1)} on average; slowest search ${slow} ms`);
});

done();
