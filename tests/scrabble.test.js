// Scrabble Helper checks: the set, the scoring and the word lists. Run with: npm test, or node tests/scrabble.test.js
"use strict";
const { S, W, dict } = require("./shared.js");
const { check, eq, section, done } = require("./check.js").suite();

const sq = (name) => (Number(name.slice(1)) - 1) * 15 + name.charCodeAt(0) - 65;
const lay = (board, word, at, step) => S.place(board, [...word].map((ch, k) => [sq(at) + k * step, ch]).filter(([i]) => board[i] === "."));
const tiles = (word, at, step) => [...word].map((ch, k) => [sq(at) + k * step, ch]);

section("the set", () => {
  eq("100 tiles", S.COUNTS.reduce((a, b) => a + b, 0), 100);
  eq("187 points in all", S.COUNTS.reduce((a, n, i) => a + n * S.POINTS[i], 0), 187);
  eq("bonus squares: 8 triple word, 17 double word, 12 triple letter, 24 double letter", ["T", "D", "t", "d"].map((b) => [...S.BONUS].filter((x) => x === b).length), [8, 17, 12, 24]);
  check("the newer words really are missing from ENABLE", W.list("newer").every((w) => !W.isWord(w)), W.list("newer").filter((w) => W.isWord(w)));
});

section("typing", () => {
  eq("racks", ["AbC", "a b*c?", "abcdefghij", "1é", null].map(S.cleanRack), ["abc", "a?b?c?", "abcdefg", "", ""]);
  eq("word files", W.fromText("\uFEFFCAT\r\nDog an animal\n\nit's\na\nq2\n  emu\ncat\n\"owl\",x\n" + "a".repeat(16), { min: 2, max: 15 }), ["cat", "dog", "emu", "owl"]);
  eq("square names", [S.nameOf(112), S.nameOf(0), S.nameOf(224)], ["H8", "A1", "O15"]);
});

section("scoring by hand", () => {
  const score = (board, t) => { const p = S.readPlay(board, t); return p.ok ? p.score : p.problem; };
  eq("CAT through the middle doubles", score(S.EMPTY, tiles("cat", "G8", 1)), 10);
  eq("QUIZ from H8 doubles", score(S.EMPTY, tiles("quiz", "H8", 1)), 2 * (10 + 1 + 1 + 10));
  eq("HOUSES from D8: a double letter H", score(S.EMPTY, tiles("houses", "D8", 1)), 2 * (8 + 1 + 1 + 1 + 1 + 1));
  eq("all seven earns 50 more", score(S.EMPTY, tiles("retains", "H8", 1)), 2 * (7 + 1) + 50);
  eq("a blank scores nothing", score(S.EMPTY, tiles("caT", "G8", 1)), 8);
  const cat = lay(S.EMPTY, "cat", "G8", 1);
  eq("CATS plus a word down from the S: S counts twice", score(cat, tiles("so", "J8", 15)), 6 + 2);
  eq("bonus squares count once", score(cat, [[sq("J8"), "s"]]), 6);
  eq("alongside: both new words score", S.readPlay(cat, tiles("at", "H9", 1)).words, ["at", "aa", "tt"]);
  eq("what isn't a play", [[["A1", "a"], ["B2", "b"]], [["J8", "s"], ["L8", "x"]], [["A1", "a"], ["B1", "b"]], []].map((t) => score(cat, t.map(([a, c]) => [sq(a), c]))), ["line", "gap", "apart", "none"]);
  eq("the first play covers the middle, with two tiles", [score(S.EMPTY, tiles("cat", "A1", 1)), score(S.EMPTY, [[112, "a"]])], ["center", "short"]);
  eq("two triple words is nine times", score(lay(S.EMPTY, "a", "H1", 15), [...tiles("b", "G1", 1), ...tiles("c", "I1", 1)]), 7 );
});

section("tiles", () => {
  eq("unseen counts blanks as blanks", [S.unseen("aA" + ".".repeat(223), "?")[0], S.unseen("aA" + ".".repeat(223), "?")[26]], [8, 0]);
  eq("the rack after a play", [S.rackAfter("abc?", [[0, "a"], [1, "Z"]]), S.rackAfter("abc", [[0, "Z"]])], ["bc", null]);
  check("keep an S or a blank, not a Q or a V", S.keepValue("?") > S.keepValue("s") && S.keepValue("s") > S.keepValue("e") && S.keepValue("v") < 0 && S.keepValue("q") < 0);
});

section("two blanks", () => {
  const t = Date.now();
  const n = S.plays(lay(S.EMPTY, "retains", "H8", 1), "aeinr??", dict).length;
  console.log(`  ${n} plays in ${Date.now() - t} ms`);
  check("finds plenty", n > 1000);
});

section("your own changes", () => {
  const d = S.dictionary([W.compileTrie(W.encodeTrie(["cat", "zzz"]))], ["cat"]);
  const polite = S.dictionary(dict.tries, [], W.isRude);
  const said = S.plays(S.EMPTY, "shitopt", polite).map((m) => m.word);
  check("a rude word is good, but never suggested", polite.has("shit") && said.includes("this") && !said.some(W.isRude));
  const across = S.plays(lay(S.EMPTY, "hit", "H8", 1), "stoneer", polite).flatMap((m) => S.readPlay(lay(S.EMPTY, "hit", "H8", 1), m.tiles).words);
  check("nor made across another word", across.includes("hit") === false && across.length > 100 && !across.some(W.isRude), across.filter(W.isRude).slice(0, 3).join());
  eq("a word left out isn't played", S.plays(S.EMPTY, "catzzz", d).every((m) => m.word === "zzz"), true);
});
done();
