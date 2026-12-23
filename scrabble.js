/* Scrabble Helper: the board, the scoring, and the search for every play.
   A board is 225 characters, a row at a time: "." for an empty square, a small
   letter for a tile, and a capital for a blank standing in for that letter.
   A rack is small letters, with "?" for a blank. Works in a page and in Node. */
(() => {
  "use strict";
  const N = 15, SQUARES = N * N, CENTER = 112, RACK = 7, ALL_SEVEN = 50, BLANK = 26;
  const A = "abcdefghijklmnopqrstuvwxyz";
  const EMPTY = ".".repeat(SQUARES);
  const code = (ch) => ch.charCodeAt(0) - 97;

  const POINTS = [1, 3, 3, 2, 1, 4, 2, 4, 1, 8, 5, 1, 3, 1, 1, 3, 10, 1, 1, 1, 1, 4, 4, 8, 4, 10, 0];
  const COUNTS = [9, 2, 2, 4, 12, 2, 3, 2, 9, 1, 1, 4, 2, 6, 8, 2, 1, 6, 4, 6, 4, 2, 2, 1, 2, 1, 2];

  // The top left quarter of the board; the rest mirrors it. T and D are triple and double word, t and d letter.
  const QUARTER = ["T..d...T", ".D...t..", "..D...d.", "d..D...d", "....D...", ".t...t..", "..d...d.", "T..d...D"];
  const BONUS = Array.from({ length: SQUARES }, (_, i) => {
    const r = Math.floor(i / N), c = i % N;
    return QUARTER[Math.min(r, N - 1 - r)][Math.min(c, N - 1 - c)];
  }).join("");
  const LETTER_X = [...BONUS].map((b) => (b === "t" ? 3 : b === "d" ? 2 : 1));
  const WORD_X = [...BONUS].map((b) => (b === "T" ? 3 : b === "D" ? 2 : 1));

  // Words Scrabble has taken in since the ENABLE list was made, in the 1990s. Written from memory, not copied from a list.
  const NEWER = ("da das ew fe fes gi gis ki kis oi ok po pos qi qis te tes za zas " +
    "zen zuz emo emos pho phos pwn pwns vape vapes vaped vaping vlog vlogs wiki wikis bling blings " +
    "blog blogs blogged blogger bloggers blogging email emails emailed emailing emoji emojis google googled googles googling " +
    "ixnay judgy panini paninis qapik qapiks selfie selfies sriracha srirachas sudoku sudokus texted twerk twerked twerking twerks " +
    "barista baristas bitcoin bitcoins bromance bromances chillax facepalm facepalms hashtag hashtags macchiato macchiatos mojito mojitos " +
    "podcast podcasts qigong qigongs schmutz website websites yowza").split(" ");

  /* ---------- tidying what's typed or saved ---------- */

  /** A rack from typed text: letters, and ? (or a space, _ or *) for a blank; seven at most. */
  const cleanRack = (text) => String(text == null ? "" : text).toLowerCase().replace(/[\s_*]/g, "?").replace(/[^a-z?]/g, "").slice(0, RACK);

  const isBoard = (b) => typeof b === "string" && b.length === SQUARES && /^[a-zA-Z.]+$/.test(b);

  /** The words in a text file: the first word on each line, so a list with meanings after the words works too. */
  function wordsIn(text) {
    const words = new Set();
    for (const line of String(text).split(/[\r\n]+/)) {
      const m = /^\s*"?([A-Za-z]{2,15})(?![A-Za-z'’-])/.exec(line.replace(/^\uFEFF/, ""));
      if (m) words.add(m[1].toLowerCase());
    }
    return [...words].sort();
  }

  /* ---------- the tiles ---------- */

  const tileOf = (ch) => (ch === "?" || ch < "a" ? BLANK : code(ch));

  /** How many of each tile aren't on the board or the rack: a to z, then blanks. Below zero means too many are out. */
  function unseen(board, rack = "") {
    const left = COUNTS.slice();
    for (const ch of board) if (ch !== ".") left[tileOf(ch)]--;
    for (const ch of rack) left[tileOf(ch)]--;
    return left;
  }

  const sum = (list) => list.reduce((a, b) => a + b, 0);

  /** The rack after some tiles are played, or null if it doesn't have them. */
  function rackAfter(rack, tiles) {
    const left = [...rack];
    for (const [, ch] of tiles) {
      const at = left.indexOf(ch < "a" ? "?" : ch);
      if (at < 0) return null;
      left.splice(at, 1);
    }
    return left.join("");
  }

  // Roughly what each tile kept is worth to your next turns, in points: rules of thumb, not exact.
  const KEEP = [0, -2, 0.5, 0.5, 3, -2, -3, 0.5, -1.5, -2, -1.5, 0, 0.5, 0.5, -2, -0.5, -7, 1.5, 7.5, 0.5, -4.5, -5.5, -3.5, 3, -0.5, 4, 24];
  const VOWELS = new Set([0, 4, 8, 14, 20]);

  /** What the tiles you'd keep are worth: good single tiles, less for doubles and for all vowels or all consonants. */
  function keepValue(rack) {
    const n = new Array(27).fill(0);
    for (const ch of rack) n[tileOf(ch)]++;
    let value = 0, vowels = 0, others = 0;
    n.forEach((k, t) => {
      value += k * KEEP[t];
      if (t === BLANK) return;
      if (k > 1) value -= 3 * (k - 1);
      if (VOWELS.has(t)) vowels += k;
      else others += k;
    });
    if (n[code("q")] && n[code("u")]) value += 6;
    return value - Math.max(0, Math.abs(vowels - others) - 1) * 1.5;
  }

  /* ---------- words ---------- */

  /** A word list from flat tries (Playset's words.trie), with words left out. */
  function dictionary(tries, deny = []) {
    const no = new Set(deny);
    return { tries, no, has: (word) => !no.has(word) && tries.some((t) => t.has(word)) };
  }

  /** The whole run of tiles through square i, across (step 1) or down (step 15): { at, word } with its letters as they lie. */
  function runAt(board, i, step) {
    const pos = (k) => (step === 1 ? k % N : Math.floor(k / N));
    let at = i, end = i;
    while (pos(at) > 0 && board[at - step] !== ".") at -= step;
    while (pos(end) < N - 1 && board[end + step] !== ".") end += step;
    let word = "";
    for (let k = at; k <= end; k += step) word += board[k];
    return { at, word };
  }

  /** Every word on the board, as { at, step, word }. */
  function wordsOn(board) {
    const out = [];
    for (const step of [1, N]) {
      for (let i = 0; i < SQUARES; i++) {
        const first = step === 1 ? i % N === 0 : i < N;
        if (board[i] === "." || (!first && board[i - step] !== ".")) continue;
        const { word } = runAt(board, i, step);
        if (word.length > 1) out.push({ at: i, step, word: word.toLowerCase() });
      }
    }
    return out;
  }

  const place = (board, tiles) => {
    const b = [...board];
    for (const [i, ch] of tiles) b[i] = ch;
    return b.join("");
  };

  /**
   * Read tiles as one play: `board` is as it was before, `tiles` is [[square, letter], …].
   * Gives { ok, problem, words, score }. It doesn't look the words up.
   */
  function readPlay(board, tiles) {
    const fail = (problem) => ({ ok: false, problem, words: [], score: 0 });
    if (!tiles.length) return fail("none");
    const at = tiles.map(([i]) => i).sort((a, b) => a - b), first = at[0];
    const row = at.every((i) => Math.floor(i / N) === Math.floor(first / N)), col = at.every((i) => i % N === first % N);
    if (!row && !col) return fail("line");
    const next = place(board, tiles);
    const step = at.length > 1 ? (row ? 1 : N) : runAt(next, first, 1).word.length > 1 ? 1 : N;
    for (let i = first; i <= at[at.length - 1]; i += step) if (next[i] === ".") return fail("gap");
    const main = runAt(next, first, step);
    if (main.word.length < 2) return fail("short");
    const crosses = at.map((i) => runAt(next, i, step === 1 ? N : 1)).filter((r) => r.word.length > 1);
    if (board === EMPTY) {
      if (next[CENTER] === ".") return fail("center");
    } else if (main.word.length === at.length && !crosses.length) return fail("apart");
    const isNew = new Set(at);
    const points = ({ at: from, word }, by) => {
      let total = 0, times = 1;
      [...word].forEach((ch, k) => {
        const i = from + k * by, value = POINTS[tileOf(ch)];
        total += isNew.has(i) ? value * LETTER_X[i] : value;
        if (isNew.has(i)) times *= WORD_X[i];
      });
      return total * times;
    };
    const score = points(main, step) + sum(crosses.map((c) => points(c, step === 1 ? N : 1))) + (at.length >= RACK ? ALL_SEVEN : 0);
    return { ok: true, problem: "", words: [main, ...crosses].map((r) => r.word.toLowerCase()), score };
  }

  /* ---------- the search ----------
     Each row, then each column, is searched alone. From every square a word could
     start on, it walks the word list a letter at a time, using the tiles on the
     board where there are some and the rack's where there aren't. The crossing
     words are checked first, so each empty square knows which letters fit it. */

  /** Every play, best score first: { word, at, step, tiles, score, left, keep }. */
  function plays(board, rack, dict) {
    const letters = new Int8Array(SQUARES), points = new Int8Array(SQUARES);
    for (let i = 0; i < SQUARES; i++) {
      letters[i] = board[i] === "." ? -1 : code(board[i].toLowerCase());
      points[i] = board[i] === "." ? 0 : POINTS[tileOf(board[i])];
    }
    const have = new Array(27).fill(0);
    for (const ch of rack) have[tileOf(ch)]++;
    const best = new Map(), keeps = new Map();
    const started = board !== EMPTY;

    for (const step of [1, N]) {
      const over = step === 1 ? N : 1;
      const allowed = new Int32Array(SQUARES).fill(-1), crossed = new Int16Array(SQUARES).fill(-1), anchor = new Uint8Array(SQUARES);
      for (let i = 0; i < SQUARES; i++) {
        if (letters[i] >= 0) continue;
        const r = Math.floor(i / N), c = i % N;
        anchor[i] = started ? +((r > 0 && letters[i - N] >= 0) || (r < N - 1 && letters[i + N] >= 0) || (c > 0 && letters[i - 1] >= 0) || (c < N - 1 && letters[i + 1] >= 0)) : +(i === CENTER);
        const pos = over === 1 ? c : r;
        let before = "", after = "", total = 0;
        for (let k = i - over, p = pos; p > 0 && letters[k] >= 0; k -= over, p--) { before = A[letters[k]] + before; total += points[k]; }
        for (let k = i + over, p = pos; p < N - 1 && letters[k] >= 0; k += over, p++) { after += A[letters[k]]; total += points[k]; }
        if (!before && !after) continue;
        let mask = 0;
        for (let l = 0; l < 26; l++) if (dict.has(before + A[l] + after)) mask |= 1 << l;
        allowed[i] = mask;
        crossed[i] = total;
      }

      for (let line = 0; line < N; line++) {
        const base = step === 1 ? line * N : line;
        // How many tiles it takes to get from each square to one that touches the board.
        const need = new Array(N + 1).fill(99);
        for (let p = N - 1; p >= 0; p--) {
          const i = base + p * step;
          need[p] = letters[i] >= 0 ? need[p + 1] : anchor[i] ? 1 : need[p + 1] + 1;
        }
        const sofar = new Array(N), put = [];
        let start = 0;

        const record = (pos, total, times, extra) => {
          const word = sofar.slice(start, pos).join("");
          if (word.length < 2 || dict.no.has(word)) return;
          const score = total * times + extra + (put.length >= RACK ? ALL_SEVEN : 0);
          // One tile can make a word both ways: that's one play, not two.
          const key = put.length === 1 ? `${put[0]}${A[sofarCode(put[0])]}` : `${step},${base + start * step},${word}`;
          const old = best.get(key);
          if (old && old.score > score) return;
          const tiles = put.map((i, k) => [i, blanks[k] ? A[sofarCode(i)].toUpperCase() : A[sofarCode(i)]]);
          const left = rackAfter(rack, tiles);
          if (!keeps.has(left)) keeps.set(left, keepValue(left));
          const keep = keeps.get(left);
          if (old && old.score === score && old.keep >= keep) return;
          best.set(key, { word, at: base + start * step, step, tiles, score, left, keep });
        };
        const sofarCode = (i) => code(sofar[(i - base) / step]);
        const blanks = [];

        const walk = (trie, pos, node, touched, total, times, extra) => {
          const i = base + pos * step;
          if (pos < N && letters[i] >= 0) {
            const next = trie.step(node, letters[i]);
            if (next < 0) return;
            sofar[pos] = A[letters[i]];
            walk(trie, pos + 1, next, touched, total + points[i], times, extra);
            return;
          }
          if (put.length && touched && trie.end[node]) record(pos, total, times, extra);
          if (pos >= N || put.length >= rack.length || (!touched && need[pos] > rack.length - put.length)) return;
          for (let next = trie.child[node]; next >= 0; next = trie.next[next]) {
            const l = trie.letter[next];
            if (!(allowed[i] & (1 << l))) continue;
            sofar[pos] = A[l];
            for (const tile of [l, BLANK]) {
              if (!have[tile]) continue;
              have[tile]--;
              put.push(i);
              blanks.push(tile === BLANK);
              const value = POINTS[tile] * LETTER_X[i];
              walk(trie, pos + 1, next, touched || !!anchor[i], total + value, times * WORD_X[i],
                extra + (crossed[i] < 0 ? 0 : (crossed[i] + value) * WORD_X[i]));
              blanks.pop();
              put.pop();
              have[tile]++;
            }
          }
        };

        for (start = 0; start < N - 1; start++) {
          if (start && letters[base + (start - 1) * step] >= 0) continue;
          for (const trie of dict.tries) walk(trie, start, 0, false, 0, 1, 0);
        }
      }
    }
    return [...best.values()].sort((a, b) => b.score - a.score || b.keep - a.keep || (a.word < b.word ? -1 : 1));
  }

  /**
   * The plays in order of points plus what the kept tiles are worth. With the bag empty
   * those tiles have no future: then going out counts instead, for the tiles others are stuck with.
   */
  function byBalance(list, board, rack) {
    const left = unseen(board, rack), others = sum(left);
    const out = 2 * sum(left.map((k, t) => Math.max(0, k) * POINTS[t]));
    const worth = (m) => m.score + (others > RACK ? m.keep : m.left ? 0 : out);
    return list.map((m) => [worth(m), m]).sort((a, b) => b[0] - a[0] || b[1].score - a[1].score).map(([, m]) => m);
  }

  /** A square's name, the letter for its column and the number for its row: H8 is the middle. */
  const nameOf = (i) => A[i % N].toUpperCase() + (Math.floor(i / N) + 1);

  const api = { N, SQUARES, CENTER, RACK, EMPTY, BLANK, LETTERS: A, POINTS, COUNTS, BONUS, NEWER, cleanRack, isBoard, wordsIn, unseen, rackAfter, keepValue, dictionary, wordsOn, place, readPlay, plays, byBalance, nameOf };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.Scrabble = api;
})();
