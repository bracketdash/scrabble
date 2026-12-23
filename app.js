/* Scrabble Helper: the page. The rules, the scoring and the search live in scrabble.js. */
(() => {
  "use strict";
  const S = window.Scrabble, Words = AnnaGram;
  const STORAGE_KEY = "scrabble", LIST_KEY = "scrabble-list";
  const OWN = "scrabble-own", ALLOWED = "scrabble-allowed";
  const HISTORY_LIMIT = 200, PAGE = 12;
  const BONUS = { T: ["3W", "triple word"], D: ["2W", "double word"], t: ["3L", "triple letter"], d: ["2L", "double letter"] };

  const $ = (id) => document.getElementById(id);
  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const plural = (n, one, many = one + "s") => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
  const listOf = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

  /* ---------- the game, saved with an undo history ----------
     `added` holds the squares filled since the last play. */

  function normalize(s) {
    s = s && typeof s === "object" ? s : {};
    const board = S.isBoard(s.board) ? s.board : S.EMPTY;
    const added = Array.isArray(s.added) ? [...new Set(s.added)].filter((i) => Number.isInteger(i) && i >= 0 && i < S.SQUARES && board[i] !== ".") : [];
    return { board, rack: S.cleanRack(s.rack), added };
  }
  const cleanWords = (list) => (Array.isArray(list) ? [...new Set(list)].filter((w) => typeof w === "string" && /^[a-z]{2,15}$/.test(w)).sort() : []);

  const saved = Playset.store.read(STORAGE_KEY) || {};
  let game = normalize(saved.state);
  const history = Playset.store.history(HISTORY_LIMIT, saved.history, normalize);
  let order = saved.order === "points" ? "points" : "balance";
  let allow = cleanWords(saved.allow), deny = cleanWords(saved.deny);
  let down = false, cursor = S.CENTER;
  let found = [], sorted = [], shown = PAGE, pick = null, dict = null;
  let ownList = Playset.store.read(LIST_KEY);

  const save = () => Playset.store.write(STORAGE_KEY, { state: game, history: history.list, order, allow, deny }, { shrink: () => history.halve() });

  function change(next) {
    next = normalize({ ...game, ...next });
    if (JSON.stringify(next) === JSON.stringify(game)) return;
    history.push(game);
    game = next;
    refresh();
  }

  /* ---------- the word list ---------- */

  if (ownList && typeof ownList.packed === "string" && ownList.packed.startsWith("{") && ownList.count > 0) Words.add(OWN, ownList.packed);
  else ownList = null;

  function setWords() {
    const lists = ownList ? [OWN] : ["enable", "newer"];
    const tries = lists.map((name) => Words.trie(name));
    const extra = allow.filter((w) => !tries.some((t) => t.has(w)));
    if (extra.length) {
      Words.add(ALLOWED, extra);
      tries.push(Words.trie(ALLOWED));
    }
    dict = S.dictionary(tries, deny, Words.isRude); // swearing and slurs (undefined, so nothing, in an AnnaGram from before isRude)
  }

  /** Allow a word, or leave it out. Either way the other choice is undone. */
  function setWord(word, ok) {
    allow = allow.filter((w) => w !== word);
    deny = deny.filter((w) => w !== word);
    setWords();
    if (dict.has(word) !== ok) (ok ? allow : deny).push(word);
    allow.sort();
    deny.sort();
    setWords();
    refresh();
  }

  /* ---------- the board ---------- */

  const squares = [];
  {
    const board = $("board");
    const edge = (text) => {
      const e = make("span", "edge", text);
      e.setAttribute("aria-hidden", "true");
      board.append(e);
    };
    edge("");
    for (let c = 0; c < S.N; c++) edge(S.LETTERS[c].toUpperCase());
    for (let i = 0; i < S.SQUARES; i++) {
      if (i % S.N === 0) edge(i / S.N + 1);
      const sq = make("div", "sq"), bonus = BONUS[S.BONUS[i]];
      if (bonus) sq.dataset.bonus = S.BONUS[i];
      const mark = make("span", "mark", i === S.CENTER ? "★" : bonus ? bonus[0] : "");
      const input = make("input", "cell"), points = make("span", "points"), way = make("span", "way");
      for (const e of [mark, points, way]) e.setAttribute("aria-hidden", "true");
      Object.assign(input, { type: "text", autocomplete: "off", spellcheck: false, tabIndex: -1 });
      // "none", so a capital only comes from Shift, which means a blank.
      for (const [k, v] of Object.entries({ autocapitalize: "none", autocorrect: "off", enterkeyhint: "next" })) input.setAttribute(k, v);
      input.dataset.i = i;
      sq.append(mark, input, points, way);
      board.append(sq);
      squares.push({ sq, input, points, way });
    }
  }

  function drawBoard() {
    const { board } = game, added = new Set(game.added);
    const ghosts = new Map(pick ? pick.tiles : []);
    squares.forEach(({ sq, input, points, way }, i) => {
      const ch = board[i], has = ch !== ".", blank = has && ch < "a", bonus = BONUS[S.BONUS[i]];
      const text = has ? ch.toUpperCase() : "";
      if (input.value !== text) input.value = text;
      input.tabIndex = i === cursor ? 0 : -1;
      input.setAttribute("aria-label", `${S.nameOf(i)}${blank ? ", blank" : ""}${!has && bonus ? `, ${bonus[1]}` : ""}`);
      sq.classList.toggle("has-tile", has);
      sq.classList.toggle("is-blank", blank);
      sq.classList.toggle("is-added", added.has(i));
      points.textContent = has && !blank ? S.POINTS[S.LETTERS.indexOf(ch)] : "";
      way.textContent = down ? "↓" : "→";
      const old = sq.querySelector(".ghost"), letter = ghosts.get(i);
      if (old) old.remove();
      if (letter && !has) {
        const ghost = make("span", `ghost${letter < "a" ? " is-blank" : ""}`, letter);
        ghost.setAttribute("aria-hidden", "true");
        sq.append(ghost);
      }
    });
    $("direction").textContent = `Typing ${down ? "down ↓" : "across →"}`;
    const at = blankSpot();
    $("blank").disabled = at < 0;
    $("blank").setAttribute("aria-pressed", String(at >= 0 && board[at] < "a"));
    $("undo").disabled = !history.canUndo();
    $("new").disabled = board === S.EMPTY && !game.rack;
  }

  /** The square one step on (or back) in the typing direction, or the same one at the edge. */
  function along(i, by) {
    const pos = down ? Math.floor(i / S.N) : i % S.N;
    return pos + by < 0 || pos + by >= S.N ? i : i + by * (down ? S.N : 1);
  }

  /** The tile the Blank button is about: the one at the cursor, or the one just typed before it. */
  function blankSpot() {
    if (game.board[cursor] !== ".") return cursor;
    const before = along(cursor, -1);
    return game.board[before] !== "." ? before : -1;
  }

  function moveTo(i, focus = true) {
    cursor = i;
    drawBoard();
    if (focus) {
      squares[i].input.focus({ preventScroll: false });
      squares[i].input.select();
    }
  }

  function turn() {
    down = !down;
    drawBoard();
  }

  /** Put letters down from square i, in the typing direction. Capitals are blanks. */
  function type(i, letters) {
    let { board } = game, at = i;
    const added = new Set(game.added);
    for (const ch of letters) {
      // Typing a whole word runs through the tiles already there.
      if (board[at].toLowerCase() !== ch.toLowerCase()) {
        if (board[at] === ".") added.add(at); // changing a tile from before only corrects it
        board = S.place(board, [[at, ch]]);
      }
      const next = along(at, 1);
      if (next === at) break;
      at = next;
    }
    cursor = at;
    change({ board, added: [...added] });
    moveTo(at);
  }

  function clear(i) {
    change({ board: S.place(game.board, [[i, "."]]) });
    moveTo(i);
  }

  let shift = false, again = false;
  const boardEl = $("board");
  const indexOf = (e) => (e.target.matches(".cell") ? Number(e.target.dataset.i) : -1);

  boardEl.addEventListener("focusin", (e) => {
    const i = indexOf(e);
    if (i < 0) return;
    e.target.select();
    if (i !== cursor) { cursor = i; drawBoard(); }
  });
  boardEl.addEventListener("pointerdown", (e) => { again = document.activeElement === e.target; });
  boardEl.addEventListener("click", (e) => {
    if (indexOf(e) < 0) return;
    e.target.select();
    if (again) turn();
  });

  boardEl.addEventListener("keydown", (e) => {
    const i = indexOf(e);
    if (i < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    shift = e.shiftKey;
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      if (game.board[i] !== ".") return clear(i);
      if (e.key === "Delete") return;
      // Step back over tiles from earlier plays to the last letter typed.
      let at = along(i, -1);
      while (game.added.length && game.board[at] !== "." && !game.added.includes(at) && along(at, -1) !== at) at = along(at, -1);
      if (game.added.includes(at) || !game.added.length) clear(at);
      else moveTo(along(i, -1));
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      turn();
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      moveTo(Playset.grid.arrow(i, e.key, S.N, S.N));
    }
  });

  boardEl.addEventListener("input", (e) => {
    const i = indexOf(e);
    if (i < 0) return;
    const old = game.board[i], raw = e.target.value;
    let letters = raw.replace(/[^a-zA-Z]/g, "");
    if (/\s/.test(raw)) {
      drawBoard();
      return turn();
    }
    if (!letters) return raw ? drawBoard() : clear(i);
    // The old letter may still be there, before or after the new one.
    if (old !== "." && letters.length > 1) {
      if (letters[0] === old.toUpperCase()) letters = letters.slice(1);
      else if (letters.at(-1) === old.toUpperCase()) letters = letters.slice(0, -1);
    }
    e.target.value = "";
    type(i, shift && letters.length === 1 ? letters.toUpperCase() : letters.toLowerCase());
  });

  /** Keep the board's keyboard up when a button under it is tapped. */
  for (const id of ["direction", "blank"]) $(id).addEventListener("pointerdown", (e) => { if (document.activeElement.matches(".cell")) e.preventDefault(); });
  $("direction").addEventListener("click", turn);
  $("blank").addEventListener("click", () => {
    const at = blankSpot();
    if (at < 0) return;
    const ch = game.board[at];
    change({ board: S.place(game.board, [[at, ch < "a" ? ch.toLowerCase() : ch.toUpperCase()]]) });
  });
  $("undo").addEventListener("click", () => {
    const last = history.undo();
    if (last) game = last;
    refresh();
  });
  $("new").addEventListener("click", () => {
    cursor = S.CENTER;
    down = false;
    change({ board: S.EMPTY, rack: "", added: [] });
    $("rack").focus();
  });

  /* ---------- the rack ---------- */

  function setRack(text) {
    change({ rack: text });
    const shownRack = game.rack.toUpperCase();
    if ($("rack").value !== shownRack) $("rack").value = shownRack;
  }
  $("rack").addEventListener("input", (e) => {
    const at = e.target.selectionStart;
    setRack(e.target.value);
    e.target.setSelectionRange(at, at);
  });
  $("rack").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
  $("rack-blank").addEventListener("click", () => setRack(game.rack + "?"));

  /* ---------- what's been added ---------- */

  const before = () => S.place(game.board, game.added.map((i) => [i, "."]));
  const addedTiles = () => game.added.map((i) => [i, game.board[i]]);

  function drawAdded() {
    const box = $("added"), n = game.added.length;
    box.hidden = !n;
    if (n) {
      const play = S.readPlay(before(), addedTiles());
      $("added-text").textContent = play.ok
        ? `${listOf(play.words.map((w) => w.toUpperCase()))}: ${plural(play.score, "point")}.`
        : `${plural(n, "new tile")}. ${play.problem === "center" ? "The first word has to cover the middle." : "They don't make one play, so there's no score."}`;
      $("mine").disabled = S.rackAfter(game.rack, addedTiles()) === null;
    }
    const bad = [...new Set(S.wordsOn(game.board).map((w) => w.word))].filter((w) => !dict.has(w));
    const note = $("unknown");
    note.hidden = !bad.length;
    note.replaceChildren();
    if (!bad.length) return;
    note.append(`Not in the word list: ${listOf(bad.slice(0, 6).map((w) => w.toUpperCase()))}${bad.length > 6 ? " and others" : ""}. `);
    const button = make("button", "ps-btn--link", bad.length === 1 ? "Allow it" : "Allow them");
    button.type = "button";
    button.addEventListener("click", () => bad.filter((w) => w.length <= 15).forEach((w) => setWord(w, true)));
    note.append(button);
  }

  $("mine").addEventListener("click", () => change({ rack: S.rackAfter(game.rack, addedTiles()) || "", added: [] }));
  $("theirs").addEventListener("click", () => change({ added: [] }));
  $("take-back").addEventListener("click", () => change({ board: before(), added: [] }));

  /* ---------- the plays ---------- */

  const idOf = (m) => `${m.step},${m.at},${m.word}`;
  let timer = 0;

  /** Look for plays, once the page has caught up with the typing. */
  function search() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      found = game.rack ? S.plays(game.board, game.rack, dict) : [];
      shown = PAGE;
      sort();
    }, 60);
  }

  function sort() {
    sorted = order === "points" ? found : S.byBalance(found, game.board, game.rack);
    pick = sorted[0] || null;
    drawPlays();
  }

  function drawPlays() {
    const total = $("total"), any = sorted.length > 0;
    total.classList.toggle("is-waiting", !any);
    if (any) total.textContent = `${plural(sorted.length, "play")}. Tap one to see it on the board.`;
    else if (!game.rack) total.textContent = "Type your tiles to see the best plays.";
    else {
      const bag = S.unseen(game.board, game.rack).reduce((a, b) => a + b, 0) - S.RACK;
      total.textContent = `Nothing to play with these tiles. ${bag >= S.RACK ? "Swap some, or pass." : "You'll have to pass."}`;
    }
    $("order-box").hidden = !any;
    $("order").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.order === order)));
    $("plays").hidden = !any;
    $("plays").replaceChildren(...sorted.slice(0, shown).map((m) => {
      const li = make("li"), button = make("button"), word = make("span", "word");
      button.type = "button";
      button.dataset.id = idOf(m);
      const mine = new Map(m.tiles);
      [...m.word].forEach((ch, k) => {
        const tile = mine.get(m.at + k * m.step);
        // Letters already on the board are lighter, and blanks underlined.
        word.append(tile ? (tile < "a" ? make("span", "is-blank", ch) : ch) : make("span", "on-board", ch));
      });
      button.append(word, make("span", "score", m.score), make("small", "", `${S.nameOf(m.at)} ${m.step === 1 ? "across" : "down"}`),
        make("small", "", m.left ? `keeps ${m.left.toUpperCase()}` : "uses them all"));
      button.lastChild.previousSibling.before(" ");
      li.append(button);
      return li;
    }));
    $("more").hidden = shown >= sorted.length;
    drawPick();
  }

  function drawPick() {
    $("plays").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(!!pick && b.dataset.id === idOf(pick))));
    if (pick) $("play").textContent = `Play ${pick.word.toUpperCase()}`;
    drawBoard();
  }

  $("plays").addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    pick = sorted.find((m) => idOf(m) === button.dataset.id) || pick;
    drawPick();
  });
  $("order").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    order = b.dataset.order;
    shown = PAGE;
    sort();
    save();
  });
  $("more").addEventListener("click", () => {
    const from = shown;
    shown += 40;
    drawPlays();
    const next = $("plays").children[from];
    if (next) next.firstChild.focus();
  });
  $("play").addEventListener("click", () => {
    if (!pick) return;
    change({ board: S.place(game.board, pick.tiles), rack: pick.left, added: [] });
    $("rack").focus();
  });

  /* ---------- tiles left ---------- */

  function drawLeft() {
    const left = S.unseen(game.board, game.rack), total = left.reduce((a, b) => a + Math.max(0, b), 0);
    $("left-title").textContent = `Tiles left: ${total}`;
    $("left").replaceChildren(...left.map((n, t) => {
      const li = make("li", n < 0 ? "is-over" : n ? "" : "is-none");
      li.append(make("b", "", t === S.BLANK ? "Blank" : S.LETTERS[t].toUpperCase()), " ", make("span", "", Math.max(0, n)));
      return li;
    }));
    const over = left.map((n, t) => (n < 0 ? (t === S.BLANK ? "blanks" : `${S.LETTERS[t].toUpperCase()}s`) : "")).filter(Boolean);
    $("rack-note").textContent = over.length ? `That's more ${listOf(over)} than the set has.` : game.rack ? "" : "Type ? or a space for a blank.";
  }

  /* ---------- checking and changing words ---------- */

  let checked = "";
  function drawVerdict() {
    const p = $("verdict");
    p.replaceChildren();
    if (!checked) return;
    const ok = dict.has(checked);
    p.append(`${checked.toUpperCase()} ${ok ? "is a good word." : "isn't in the list."} `);
    const button = make("button", "ps-btn--link", ok ? "Leave it out" : "Allow it");
    button.type = "button";
    button.addEventListener("click", () => { setWord(checked, !ok); $("verdict").querySelector("button").focus(); });
    p.append(button);
  }
  $("check").addEventListener("submit", (e) => {
    e.preventDefault();
    checked = $("word").value.toLowerCase().replace(/[^a-z]/g, "");
    if (checked.length < 2) checked = "";
    drawVerdict();
  });

  function drawWords() {
    drawVerdict();
    const box = $("changes"), row = (label, words, ok) => {
      if (!words.length) return;
      const p = make("p", "ps-hint", `${label}: `);
      words.forEach((w, k) => {
        const b = make("button", "ps-btn--link", w.toUpperCase());
        b.type = "button";
        b.setAttribute("aria-label", `${w.toUpperCase()}: undo this change`);
        b.addEventListener("click", () => setWord(w, !ok));
        p.append(k ? ", " : "", b);
      });
      p.append(". Tap a word to undo it.");
      box.append(p);
    };
    box.replaceChildren();
    row("You allowed", allow, true);
    row("You left out", deny, false);
    $("list-name").textContent = ownList
      ? `Yours: ${ownList.name}, ${plural(ownList.count, "word")}.`
      : `ENABLE, a free list of about 173,000 words made for word games, plus some newer ones like QI and ZA. It's close to the official Scrabble list, but not the same.`;
    $("usual").hidden = !ownList;
  }

  $("load").addEventListener("click", () => $("file").click());
  $("file").addEventListener("change", async () => {
    const file = $("file").files[0], note = $("list-note");
    $("file").value = "";
    if (!file) return;
    note.textContent = "Reading the list…";
    try {
      const words = Words.fromText(await file.text(), { min: 2, max: 15 });
      if (words.length < 100) {
        note.textContent = "That file doesn't look like a word list. It should be plain text, with one word on each line.";
        return;
      }
      ownList = { name: file.name, count: words.length, packed: Words.pack(words) };
      Words.add(OWN, ownList.packed);
      const kept = Playset.store.write(LIST_KEY, ownList);
      setWords();
      refresh();
      note.textContent = kept ? "Using your list." : "Using your list, but this browser has no room to remember it, so you'll need to load it again next time.";
    } catch (e) {
      note.textContent = "That file couldn't be read.";
    }
  });
  $("usual").addEventListener("click", () => {
    ownList = null;
    Playset.store.forget(LIST_KEY);
    setWords();
    refresh();
    $("list-note").textContent = "Back to the usual list.";
    $("load").focus();
  });

  /* ---------- drawing it all ---------- */

  function refresh() {
    pick = null; // it was for the board as it was
    if ($("rack").value.toUpperCase() !== game.rack.toUpperCase()) $("rack").value = game.rack.toUpperCase();
    drawBoard();
    drawAdded();
    drawLeft();
    drawWords();
    search();
    save();
  }

  setWords();
  refresh();
  window.ScrabbleApp = { get game() { return game; }, get plays() { return sorted; }, get pick() { return pick; }, set: (state) => change(state) };
})();
