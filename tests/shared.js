// What the test files share: the full word list, a seeded shuffle and a bag of tiles.
"use strict";
const S = require("../scrabble.js");
const W = require("playset-words");
const Random = require("playset/utils").random;

const dict = S.dictionary([W.trie("enable"), W.compileTrie(W.encodeTrie(S.NEWER))]);
const bagOf = (rng) => Random.shuffle(S.COUNTS.flatMap((n, t) => Array(n).fill(t === 26 ? "?" : S.LETTERS[t])), rng);

module.exports = { S, W, Random, dict, bagOf };
