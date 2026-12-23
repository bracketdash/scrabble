// Scrabble Helper checks: the search against a plain one. Run with: npm test, or node tests/search.test.js
"use strict";
const { S, W, Random, dict, bagOf } = require("./shared.js");
const { check, eq, section, done } = require("./check.js").suite();

/** Every play, found the plain way: try each word of a short list at every place, and read it. */
function brute(board, rack, words, d) {
  const out = new Map();
  // Skip a word at once when the rack and the tiles on its row or column couldn't spell it.
  const canSpell = (word, line) => {
    const have = [...line];
    let short = 0;
    for (const ch of word) { const k = have.indexOf(ch); if (k < 0) short++; else have.splice(k, 1); }
    return short <= [...rack].filter((c) => c === "?").length;
  };
  const lines = (step) => Array.from({ length: 15 }, (_, l) => rack + Array.from({ length: 15 }, (_, k) => board[step === 1 ? l * 15 + k : k * 15 + l]).join("").toLowerCase());
  for (const step of [1, 15]) for (const [l, line] of lines(step).entries()) for (const word of words) if (canSpell(word, line)) for (let k0 = 0; k0 < 15; k0++) {
    const at = step === 1 ? l * 15 + k0 : k0 * 15 + l;
    const pos = step === 1 ? at % 15 : Math.floor(at / 15);
    if (pos + word.length > 15) continue;
    if (pos && board[at - step] !== ".") continue;
    if (pos + word.length < 15 && board[at + word.length * step] !== ".") continue;
    const put = [];
    if (![...word].every((ch, k) => { const i = at + k * step; if (board[i] === ".") { put.push([i, ch]); return true; } return board[i].toLowerCase() === ch; }) || !put.length || put.length > rack.length) continue;
    // Every way to use blanks.
    for (let m = 0; m < 1 << put.length; m++) {
      const t = put.map(([i, ch], k) => [i, m >> k & 1 ? ch.toUpperCase() : ch]);
      if (S.rackAfter(rack, t) === null) continue;
      const p = S.readPlay(board, t);
      if (!p.ok || !p.words.every(d.has)) continue;
      const key = put.length === 1 ? `${put[0]}` : `${step},${at},${word}`;
      if (!(out.get(key) >= p.score)) out.set(key, p.score);
    }
  }
  return out;
}
const keyOf = (m) => (m.tiles.length === 1 ? `${m.tiles[0][0]},${m.tiles[0][1].toLowerCase()}` : `${m.step},${m.at},${m.word}`);

const rng = Random.seeded("scrabble search");

section("the search finds exactly the plays the rules allow", () => {
  let boards = 0, wrong = [], total = 0;
  for (let g = 0; g < 4; g++) {
    const bag = bagOf(rng);
    let board = S.EMPTY;
    for (let turn = 0; turn < 6; turn++) {
      const rack = g === 0 && turn < 3 ? bag.splice(0, 5).join("") + "??" : bag.splice(0, 7).join("");
      // A smaller list keeps the plain way quick: every word up to 4 letters, and a few of the rest.
      const words = W.list("enable").filter((w) => w.length < 4 || (w.length < 9 && rng() < 0.05)).concat(W.list("newer"));
      const small = S.dictionary([W.compileTrie(W.encodeTrie(words))], ["qi", "the"]);
      const mine = S.plays(board, rack, small), want = brute(board, rack, words, small);
      total += want.size; boards++;
      const got = new Map(mine.map((m) => [keyOf(m), m.score]));
      if (got.size !== mine.length || got.size !== want.size || [...want].some(([k, s]) => got.get(k) !== s)) wrong.push([board, rack, got.size, want.size]);
      const m = S.plays(board, rack, dict)[Math.floor(rng() * 5)];
      if (m) board = S.place(board, m.tiles);
    }
  }
  eq(`${boards} boards, ${total} plays`, wrong.slice(0, 2), []);
});

done();
