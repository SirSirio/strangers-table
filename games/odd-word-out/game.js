(() => {
const { icon } = window.STIcons;
const WORDS = window.OW_WORDS;

const KEY_GAME = "st.ow.game.v1";
const KEY_NAMES = "st.ow.names.v1";
const KEY_OPTS = "st.ow.opts.v1";
const KEY_USED = "st.ow.used.v1";

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 16;
const LEVELS = ["easy", "medium", "hard"];

const PTS_TABLE = 2; // each regular, when everyone odd is caught
const PTS_ODD = 4; // an impostor or Blank still in at the end, or a right last guess

/* ---------- Helpers ---------- */

// Storage never throws: private mode or full storage just means no saving.
const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const uid = () => Math.random().toString(36).slice(2, 9);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const listNames = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/* ---------- Who gets what ---------- */

// The regulars are always more than the others together.
const maxOdd = (n) => Math.floor((Math.max(n, MIN_PLAYERS) - 1) / 2);

function suggested(n) {
  if (n < 5) return { imps: 1, blanks: 0 };
  if (n < 7) return { imps: 1, blanks: 1 };
  if (n < 11) return { imps: 2, blanks: 1 };
  return { imps: 3, blanks: 1 };
}

/* ---------- State ---------- */

let game = store.get(KEY_GAME, null);
let view = "intro"; // intro | setup | game
const opts = { lang: "en", level: "medium", sees: "word", imps: 1, blanks: 0, own: false, ...store.get(KEY_OPTS, {}) };
const ui = { names: store.get(KEY_NAMES, []), error: "", keep: false };

const save = () => store.set(KEY_GAME, game);
const player = (id) => game.players.find((p) => p.id === id);
const nameOf = (id) => player(id)?.name ?? "";
const roleOf = (id) => game.round.roles[id];
const isIn = (id) => !game.round.out.includes(id);
const inGame = () => game.players.map((p) => p.id).filter(isIn);
// Impostors who only see a hint are in the same boat as the Blank: they don't know the word.
const lacksWord = (id) => roleOf(id) === "blank" || (roleOf(id) === "impostor" && game.opts.sees === "hint");

function fitOdd() {
  const cap = maxOdd(ui.names.length);
  if (!opts.own) Object.assign(opts, suggested(ui.names.length));
  opts.imps = Math.min(opts.imps, cap);
  opts.blanks = Math.min(opts.blanks, cap - opts.imps);
  if (opts.imps + opts.blanks === 0) opts.imps = 1;
}

function newGame(names, scores = {}) {
  const { lang, level, sees, imps, blanks } = opts;
  game = {
    v: 1,
    players: names.map((name) => ({ id: uid(), name, score: scores[name] ?? 0 })),
    opts: { lang, level, sees, imps, blanks },
    roundNo: 0,
    phase: "pass",
    round: null,
  };
  deal();
}

// Words come back only when every pair of that level has been played on this phone.
function drawPair() {
  const { lang } = game.opts;
  const level = game.opts.level === "mix" ? pick(LEVELS) : game.opts.level;
  const list = WORDS[lang][level];
  let used = store.get(KEY_USED, []);
  const key = (p) => `${lang}:${p[0]}`;
  let pool = list.filter((p) => !used.includes(key(p)));
  if (!pool.length) {
    const again = list.map(key);
    used = used.filter((k) => !again.includes(k));
    pool = list;
  }
  const pair = pick(pool);
  store.set(KEY_USED, [...used, key(pair)]);
  const [word, other] = shuffle(pair.slice(0, 2));
  return { word, other, hint: pair[2], level };
}

function deal(again = false) {
  const ids = game.players.map((p) => p.id);
  const { imps, blanks } = game.opts;
  const roles = {};
  shuffle(ids).forEach((id, i) => (roles[id] = i < imps ? "impostor" : i < imps + blanks ? "blank" : "regular"));
  game.round = {
    ...drawPair(),
    roles,
    // The Blank never has to open: with nothing to go on, that would be the end of them.
    starter: pick(ids.filter((id) => roles[id] !== "blank")),
    seen: 0,
    again,
    out: [],
    votes: 0,
    suspect: null,
    guess: null,
    result: null,
    deltas: {},
  };
  game.phase = "pass";
  save();
}

/* ---------- Voting someone out ---------- */

function voteOut(id) {
  const r = game.round;
  r.out.push(id);
  r.suspect = id;
  r.guess = null;
  r.votes++;
  game.phase = "out";
  if (navigator.vibrate) navigator.vibrate(40);
}

// After a vote (and a last guess, if there is one): is the round over?
function settle() {
  const left = inGame();
  const odd = left.filter((id) => roleOf(id) !== "regular");
  if (!odd.length) return finish("table");
  if (left.length - odd.length <= 1) return finish("odd");
  nextStarter();
  game.phase = "clues";
}

function finish(result) {
  const r = game.round;
  if (r.result) return;
  r.result = result;
  const winners =
    result === "guess" ? [r.suspect] : game.players.map((p) => p.id).filter((id) => (result === "table" ? roleOf(id) === "regular" : isIn(id) && roleOf(id) !== "regular"));
  winners.forEach((id) => {
    r.deltas[id] = result === "table" ? PTS_TABLE : PTS_ODD;
    player(id).score += r.deltas[id];
  });
  game.phase = "result";
}

function nextStarter() {
  const ids = game.players.map((p) => p.id);
  let i = ids.indexOf(game.round.starter);
  do i = (i + 1) % ids.length;
  while (!isIn(ids[i]));
  game.round.starter = ids[i];
}

// Speaking order: around the table from the starter.
function order() {
  const ids = game.players.map((p) => p.id);
  const i = ids.indexOf(game.round.starter);
  return [...ids.slice(i), ...ids.slice(0, i)].filter(isIn);
}

/* ---------- Checking a guess ---------- */

const plain = (s) =>
  String(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/^l['’]/, "")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/^((the|an|a|il|lo|la|i|gli|le|un|uno|una) )+/, "")
    .replace(/\s+/g, "");

function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

const everyWord = new Set(Object.values(WORDS).flatMap((w) => LEVELS.flatMap((l) => w[l].flatMap((p) => [plain(p[0]), plain(p[1])]))));
["hostel", "planet"].forEach((w) => everyWord.add(w)); // one letter from a word in the list, but something else

// Forgives typos and plurals, but never takes one word of the game for another (Hotel is not Hostel).
function sameWord(guess, word) {
  const g = plain(guess);
  const w = plain(word);
  if (g === w) return true;
  if (!g || everyWord.has(g)) return false;
  if (g === `${w}s` || `${g}s` === w) return true;
  return distance(g, w) <= (w.length < 5 ? 0 : w.length < 9 ? 1 : 2);
}

/* ---------- Keep the screen awake while the phone is passed around ---------- */

let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && "wakeLock" in navigator && !wakeLock && document.visibilityState === "visible") {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => (wakeLock = null));
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {}
}
document.addEventListener("visibilitychange", () => keepAwake(view === "game"));

/* ---------- Rendering ---------- */

const root = document.getElementById("app");
const bar = document.getElementById("bar");

const SCREENS = { pass: renderPass, word: renderWord, clues: renderClues, forgot: renderForgot, "pass-peek": renderPass, peek: renderWord, vote: renderVote, out: renderOut, guess: renderGuess, missed: renderMissed, result: renderResult };

function render({ focus } = {}) {
  document.body.dataset.tone = view === "game" && game.phase.startsWith("pass") ? "accent" : "default";
  bar.innerHTML = renderBar();
  root.innerHTML = `<div class="screen ${focus ? "is-still" : ""}" data-screen="${view === "game" ? game.phase : view}">${view === "intro" ? renderIntro() : view === "setup" ? renderSetup() : SCREENS[game.phase]()}</div>`;
  fitCards();
  keepAwake(view === "game");
  const target = (focus && root.querySelector(focus)) || root.querySelector("h1");
  if (target) {
    if (target.tagName === "H1") target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: Boolean(focus) });
  }
  if (!focus) window.scrollTo(0, 0);
}

// Long words get a smaller size, so they never break in the middle.
function fitCards() {
  root.querySelectorAll(".place-word").forEach((el) => {
    let size = 64;
    el.style.fontSize = `${size}px`;
    while (size > 24 && (el.scrollWidth > el.clientWidth + 1 || el.offsetHeight > size * 2.2)) el.style.fontSize = `${(size -= 2)}px`;
  });
}
document.fonts?.ready.then(fitCards);
window.addEventListener("resize", fitCards);

function renderBar() {
  if (view === "intro") {
    return `<a class="icon-btn" href="../../index.html" aria-label="All games">${icon("house")}</a>
      <span class="bar-title">Odd Word Out</span><span class="bar-spacer"></span>`;
  }
  if (view === "setup") {
    return `<button class="icon-btn" data-action="go-intro" aria-label="Back">${icon("arrow-left")}</button>
      <span class="bar-title">${ui.keep ? "Change the table" : "New game"}</span><span class="bar-spacer"></span>`;
  }
  return `<button class="icon-btn" data-action="leave" aria-label="Leave game">${icon("x")}</button>
    <span class="bar-title">Round ${game.roundNo + 1}</span><span class="bar-spacer"></span>`;
}

const place = (label, text, { tag = "h1", cls = "", lang = "" } = {}) => `
  <div class="place ${cls}">
    <p class="place-label">${label}</p>
    ${text === null ? `<span class="place-empty"></span>` : `<${tag} class="place-word" ${lang ? `lang="${lang}"` : ""}>${esc(text)}</${tag}>`}
  </div>`;

/* ----- Intro ----- */

function renderIntro() {
  return `
    <h1 class="title">Odd Word Out</h1>
    <div class="fan" aria-hidden="true">
      <span>Lemon</span><span class="fan-odd">Lime</span><span>Lemon</span><span class="fan-blank"></span>
    </div>
    <p class="lede">Everyone gets the same secret word. Well, almost everyone. Find out who doesn't belong.</p>

    <ol class="steps">
      <li><span class="step-icon">${icon("cards")}</span>
        <div><strong>Look at your card</strong><p>The regulars share one word. The impostor gets a word that's close, or just a hint. The Blank gets nothing.</p></div></li>
      <li><span class="step-icon">${icon("chat-circle-dots")}</span>
        <div><strong>Give a clue</strong><p>One each, out loud. Too clear helps the impostor, too strange makes you look like one.</p></div></li>
      <li><span class="step-icon">${icon("hand-pointing")}</span>
        <div><strong>Vote someone out</strong><p>Point at who sounds wrong. Go on until they're all caught, or one regular is left.</p></div></li>
    </ol>
    <p class="helper">You may know the Blank as Mr. White.</p>

    <div class="points">
      <h2>Points</h2>
      <ul>
        <li><b>+${PTS_TABLE}</b><span>to every regular if everyone odd is caught</span></li>
        <li><b>+${PTS_ODD}</b><span>to an impostor or Blank who's still in at the end</span></li>
        <li><b>+${PTS_ODD}</b><span>to a player without a word who gets caught, then guesses it. That ends the round.</span></li>
      </ul>
    </div>

    <div class="actions">
      ${
        game
          ? `<button class="btn btn-primary btn-block" data-action="resume">Resume game ${icon("arrow-right")}</button>
             <p class="resume-note">${esc(listNames(game.players.map((p) => p.name)))}</p>
             <button class="btn btn-ghost btn-block" data-action="go-setup">New game</button>`
          : `<button class="btn btn-primary btn-block" data-action="go-setup">Set up the table ${icon("arrow-right")}</button>`
      }
    </div>`;
}

/* ----- Setup ----- */

const LEVEL_NOTES = {
  word: {
    easy: "The impostor's word is related, but clearly different. Like lemon and pear.",
    medium: "Two things from the same world. Like lemon and orange.",
    hard: "Almost the same thing. Like lemon and lime.",
    mix: "A different level every round. Nobody knows which.",
  },
  hint: {
    easy: "The hint says very little. For lemon: kitchen.",
    medium: "The hint helps a bit. For lemon: fruit.",
    hard: "The hint is close, so the impostor blends in. For lemon: sour.",
    mix: "A different level every round. Nobody knows which.",
  },
};
const SEES_NOTES = {
  word: "Impostors don't know they're impostors. So it could be you.",
  hint: "Impostors know who they are, and have to bluff.",
};

function segment(name, legend, choices, note) {
  return `<fieldset class="seg">
      <legend class="label">${legend}</legend>
      <div class="seg-row" style="--n:${choices.length}">
        ${choices
          .map(
            ([value, label]) => `<label class="seg-opt"><input type="radio" name="${name}" value="${value}" ${opts[name] === value ? "checked" : ""} data-opt>
              <span>${label}</span></label>`
          )
          .join("")}
      </div>
      ${note ? `<p class="helper">${note}</p>` : ""}
    </fieldset>`;
}

function stepper(key, name, note) {
  const cap = maxOdd(ui.names.length);
  const total = opts.imps + opts.blanks;
  return `<li>
      <div><strong>${name}</strong><p>${note}</p></div>
      <div class="stepper" role="group" aria-label="${name}">
        <button class="icon-btn" type="button" data-action="step" data-key="${key}" data-by="-1" aria-label="Fewer" ${opts[key] < 1 || total < 2 ? "disabled" : ""}>${icon("minus")}</button>
        <b aria-live="polite">${opts[key]}</b>
        <button class="icon-btn" type="button" data-action="step" data-key="${key}" data-by="1" aria-label="More" ${total >= cap && !(cap === 1 && opts[key] === 0) ? "disabled" : ""}>${icon("plus")}</button>
      </div>
    </li>`;
}

function renderSetup() {
  fitOdd();
  const n = ui.names.length;
  const missing = Math.max(0, MIN_PLAYERS - n);
  const full = n >= MAX_PLAYERS;
  return `
    <h1>Who's playing?</h1>
    <p class="hint">Add everyone in the order you're sitting. Best with 5 to 10.</p>

    <form class="add-form" data-form="add" novalidate>
      <label class="label" for="pname">Player name</label>
      <div class="add-row">
        <input class="input" id="pname" name="name" maxlength="16" autocomplete="off" autocapitalize="words" enterkeyhint="done"
          placeholder="e.g. Aiko" ${full ? "disabled" : ""} aria-describedby="pname-err" ${ui.error ? 'aria-invalid="true"' : ""}>
        <button class="btn btn-ink add-btn" type="submit" ${full ? "disabled" : ""}>${icon("plus")} Add</button>
      </div>
      <p class="field-error" id="pname-err" role="alert">${esc(ui.error)}</p>
    </form>

    ${
      n
        ? `<ol class="player-list">${ui.names
            .map(
              (name, i) => `<li><span class="seat">${i + 1}</span><span class="pname">${esc(name)}</span>
                <button class="icon-btn" type="button" data-action="remove" data-i="${i}" aria-label="Remove ${esc(name)}">${icon("x")}</button></li>`
            )
            .join("")}</ol>`
        : `<div class="empty">${icon("users")}<p>No one yet. You need at least ${MIN_PLAYERS} players, and you can count yourself.</p></div>`
    }

    ${segment("lang", "Words in", [["en", "English"], ["it", "Italiano"]])}
    ${segment("level", "Difficulty", [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"], ["mix", "Mix"]], LEVEL_NOTES[opts.sees][opts.level])}
    ${segment("sees", "The impostor gets", [["word", "A close word"], ["hint", "Only a hint"]], SEES_NOTES[opts.sees])}

    <div class="odd">
      <h2 class="label">Hidden at the table</h2>
      <ul>
        ${stepper("imps", "Impostors", opts.sees === "word" ? "Get a close word" : "Get a hint")}
        ${stepper("blanks", "Blanks", "Get an empty card")}
      </ul>
      ${n >= MIN_PLAYERS ? `<p class="helper">The other ${n - opts.imps - opts.blanks} are regulars and share the same word.</p>` : ""}
    </div>

    <div class="actions sticky-actions">
      <button class="btn btn-primary btn-block" data-action="start" ${missing ? "disabled" : ""}>Deal the cards ${icon("cards")}</button>
      ${missing ? `<p class="helper center">Add ${missing} more ${missing === 1 ? "player" : "players"} to start.</p>` : ""}
    </div>`;
}

/* ----- Passing the phone and looking at a card ----- */

const holder = () => (game.phase.endsWith("peek") ? game.round.peek : game.players[game.round.seen].id);

function renderPass() {
  const r = game.round;
  const name = nameOf(holder());
  const first = game.phase === "pass" && r.seen === 0;
  return `
    <div class="pass">
      ${place("Pass the phone to", name)}
      <p class="pass-note">${first && r.again ? "New words for everyone. " : ""}Everyone else, look away.</p>
    </div>
    <div class="actions">
      <button class="btn btn-ink btn-block" data-action="show-card">I'm ${esc(name)}, show my card</button>
    </div>`;
}

function renderWord() {
  const id = holder();
  const r = game.round;
  const role = roleOf(id);
  const { sees, imps, lang } = game.opts;
  const dealing = game.phase === "word";
  let card;
  let text;
  if (role === "blank") {
    card = place("Your card is empty", null);
    text = "<h1>You're the Blank</h1> You have no word. Listen, bluff, and work out what they're all talking about.";
  } else if (role === "impostor" && sees === "hint") {
    card = place("Your hint", r.hint, { tag: "p", lang });
    text = "<h1>You're the impostor</h1> The others share a word, and this is a hint about it. Blend in, and don't say the hint.";
  } else {
    card = place("Your word", role === "impostor" ? r.other : r.word, { lang });
    text =
      sees === "word" && imps
        ? "Someone at this table has a different word. It could be you."
        : "You're a regular. Someone at this table doesn't have a word.";
  }
  const last = dealing && r.seen === game.players.length - 1;
  return `
    ${card}
    <div class="word-note">${text}</div>
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="hide-card">${!dealing ? "Hide it" : last ? "Hide it, everyone's ready" : "Hide it and pass on"} ${icon(last || !dealing ? "check" : "arrow-right")}</button>
      ${dealing && !lacksWord(id) ? `<button class="btn btn-text" data-action="redeal">I don't know this word</button>` : ""}
    </div>`;
}

/* ----- Clues ----- */

function oddLeft() {
  const count = (role) => inGame().filter((id) => roleOf(id) === role).length;
  const i = count("impostor");
  const b = count("blank");
  return [i && plural(i, "impostor", "impostors"), b && plural(b, "Blank", "Blanks")].filter(Boolean).join(" and ");
}

function renderClues() {
  const r = game.round;
  const ids = order();
  return `
    <p class="kicker">${r.votes ? "Next clues" : "Phone on the table"}</p>
    <h1>${esc(nameOf(ids[0]))} starts</h1>
    <p class="hint">Go around once. Everyone gives one short clue about their word, without saying it.</p>
    <ol class="order">${ids.map((id, i) => `<li><span class="seat">${i + 1}</span>${esc(nameOf(id))}</li>`).join("")}</ol>
    <p class="note">${icon("mask-happy")}<span>Still hidden: ${oddLeft()}.</span></p>
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="to-vote">Time to vote ${icon("hand-pointing")}</button>
      <button class="btn btn-text" data-action="forgot">I forgot my word</button>
    </div>`;
}

const nameButtons = (ids, action, chosen) =>
  `<ul class="name-list">${ids
    .map((id) => `<li><button type="button" data-action="${action}" data-id="${id}" ${chosen === undefined ? "" : `aria-pressed="${chosen === id}"`}>${esc(nameOf(id))}</button></li>`)
    .join("")}</ul>`;

function renderForgot() {
  return `
    <h1>Who forgot?</h1>
    <p class="hint">You can look at your own card again.</p>
    ${nameButtons(inGame(), "peek")}
    <div class="actions"><button class="btn btn-ghost btn-block" data-action="to-clues">Never mind</button></div>`;
}

/* ----- Vote ----- */

function renderVote() {
  const s = game.round.suspect;
  return `
    <h1>Who's out?</h1>
    <p class="hint">Talk it over. Then count <b>3, 2, 1</b> and everyone points. Tap the player with the most fingers.</p>
    ${nameButtons(order(), "suspect", s)}
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="out" ${s ? "" : "disabled"}>${s ? `Turn ${esc(nameOf(s))}'s card` : "Turn their card"} ${icon("eye")}</button>
      <button class="btn btn-text" data-action="tie">It's a tie, nobody goes</button>
    </div>`;
}

const ROLE = { regular: "A regular", impostor: "The impostor", blank: "The Blank" };
function roleName(id) {
  const role = roleOf(id);
  const many = Object.values(game.round.roles).filter((x) => x === role).length > 1;
  return many ? { regular: "A regular", impostor: "An impostor", blank: "A Blank" }[role] : ROLE[role];
}

function renderOut() {
  const id = game.round.suspect;
  const name = esc(nameOf(id));
  const caught = roleOf(id) !== "regular";
  const guess = lacksWord(id);
  const text = !caught
    ? `Wrong one. ${name} had the same word as most of you.`
    : guess
      ? `Caught! But ${name} gets one try at the word.`
      : `Caught! ${name} had a different word all along.`;
  return `
    ${place(`${name} was`, roleName(id), { cls: caught ? "is-odd" : "" })}
    <p class="big-note">${text}</p>
    <p class="helper">${name} is out now: no more clues or votes${guess ? "" : ", and don't say your word yet"}.</p>
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="${guess ? "to-guess" : "go-on"}">${guess ? "Guess the word" : "Go on"} ${icon("arrow-right")}</button>
    </div>`;
}

/* ----- Last guess ----- */

function renderGuess() {
  const name = esc(nameOf(game.round.suspect));
  return `
    <h1>One guess, ${name}</h1>
    <p class="hint">What was everyone talking about? Get it right and you win the round. Nobody helps!</p>
    <form class="stack" data-form="guess" novalidate>
      <div class="field">
        <label class="label" for="guess">The word is</label>
        <input class="input input-lg" id="guess" name="guess" maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="guess-err">
        <p class="field-error" id="guess-err" role="alert"></p>
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="submit">That's my guess ${icon("check")}</button>
        <button class="btn btn-text" type="button" data-action="no-guess">No idea, skip</button>
      </div>
    </form>`;
}

function renderMissed() {
  const r = game.round;
  return `
    ${place(`${esc(nameOf(r.suspect))} guessed`, r.guess)}
    <p class="big-note">That's not it.</p>
    <p class="helper">Same thing in another language, or another name for it? The table can let it count.</p>
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="go-on">Go on ${icon("arrow-right")}</button>
      <button class="btn btn-text" data-action="count-it">It's the same thing, count it</button>
    </div>`;
}

/* ----- Result ----- */

function renderResult() {
  const r = game.round;
  const { sees, imps, lang } = game.opts;
  const winners = Object.keys(r.deltas).map(nameOf);
  const head = r.result === "table" ? "The regulars win" : `${listNames(winners)} ${winners.length > 1 ? "win" : "wins"}`;
  const why = {
    table: "Everyone odd is caught.",
    odd: "Only one regular is left, and nobody saw it coming.",
    guess: "Caught, but guessed the word.",
  }[r.result];
  const ranked = [...game.players].sort((a, b) => b.score - a.score);
  const top = ranked[0].score;
  return `
    <div class="winner">
      <span class="winner-icon">${icon(r.result === "table" ? "users" : r.result === "guess" ? "lightbulb" : "mask-happy")}</span>
      <h1>${esc(head)}</h1>
      <p>${why}</p>
    </div>
    <div class="cards-shown">
      ${place("The word", r.word, { tag: "p", lang })}
      ${imps ? place(sees === "word" ? "The impostor's word" : "The hint", sees === "word" ? r.other : r.hint, { tag: "p", cls: "is-odd", lang }) : ""}
    </div>
    <h2>Scores</h2>
    <ol class="scoreboard">${ranked
      .map(
        (p) => `<li class="${p.score === top && top > 0 ? "is-lead" : ""}">
          <span><span class="sname">${esc(p.name)}</span><span class="srole">${roleName(p.id)}${isIn(p.id) ? "" : ", voted out"}</span></span>
          ${r.deltas[p.id] ? `<span class="delta">+${r.deltas[p.id]}</span>` : "<span></span>"}
          <span class="pts">${p.score}</span>
        </li>`
      )
      .join("")}</ol>
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="next-round">Next round ${icon("cards")}</button>
      <button class="btn btn-ghost btn-block" data-action="change">Change players or difficulty</button>
    </div>`;
}

/* ---------- Confirm dialog ---------- */

const dialog = document.getElementById("confirm");
function confirmBox({ title, body, ok, cancel = "Cancel" }) {
  return new Promise((resolve) => {
    if (typeof dialog.showModal !== "function") return resolve(window.confirm(`${title}\n\n${body}`));
    dialog.querySelector("[data-title]").textContent = title;
    dialog.querySelector("[data-body]").textContent = body;
    dialog.querySelector("[data-ok]").textContent = ok;
    dialog.querySelector("[data-cancel]").textContent = cancel;
    dialog.returnValue = "";
    dialog.showModal();
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
  });
}

/* ---------- Actions ---------- */

function go(phase) {
  game.phase = phase;
  save();
  render();
}

function setup(keep) {
  ui.error = "";
  ui.keep = keep;
  view = "setup";
  render();
}

const actions = {
  "go-intro": () => {
    view = "intro";
    render();
  },
  "go-setup": () => setup(false),
  change: () => setup(true),
  resume: () => {
    // Never resume straight onto a secret card: hand the phone over first.
    view = "game";
    go({ word: "pass", peek: "pass-peek" }[game.phase] ?? game.phase);
  },
  remove: (el) => {
    ui.names.splice(Number(el.dataset.i), 1);
    ui.error = "";
    store.set(KEY_NAMES, ui.names);
    render({ focus: "#pname" });
  },
  step: (el) => {
    const { key } = el.dataset;
    const other = key === "imps" ? "blanks" : "imps";
    opts.own = true;
    opts[key] += Number(el.dataset.by);
    // In a small game there's only room for one: adding a Blank takes the impostor's place.
    if (opts.imps + opts.blanks > maxOdd(ui.names.length)) opts[other]--;
    store.set(KEY_OPTS, opts);
    render({ focus: `[data-key="${key}"][data-by="${el.dataset.by}"]:not([disabled]), [data-key="${key}"]:not([disabled])` });
  },
  start: async () => {
    if (ui.names.length < MIN_PLAYERS) return;
    const scores = ui.keep && game ? Object.fromEntries(game.players.map((p) => [p.name, p.score])) : {};
    if (!ui.keep && game && game.phase !== "result") {
      const ok = await confirmBox({ title: "Start a new game?", body: "The round you haven't finished will be lost.", ok: "Start new game" });
      if (!ok) return;
    }
    store.set(KEY_OPTS, opts);
    const roundNo = ui.keep && game ? game.roundNo + 1 : 0;
    newGame(ui.names, scores);
    game.roundNo = roundNo;
    save();
    view = "game";
    render();
  },
  "show-card": () => go(game.phase === "pass" ? "word" : "peek"),
  "hide-card": () => {
    if (game.phase === "peek") return go("clues");
    game.round.seen++;
    go(game.round.seen >= game.players.length ? "clues" : "pass");
  },
  redeal: async () => {
    const ok = await confirmBox({ title: "Deal new words?", body: "Everyone gets a new card and maybe a new role. The phone goes around again.", ok: "Deal new words" });
    if (!ok) return;
    deal(true);
    render();
  },
  "to-clues": () => go("clues"),
  forgot: () => go("forgot"),
  peek: (el) => {
    game.round.peek = el.dataset.id;
    go("pass-peek");
  },
  "to-vote": () => {
    game.round.suspect = null;
    go("vote");
  },
  suspect: (el) => {
    game.round.suspect = el.dataset.id;
    save();
    render({ focus: `[data-id="${el.dataset.id}"]` });
  },
  tie: () => {
    game.round.votes++;
    nextStarter();
    go("clues");
  },
  out: () => {
    if (!game.round.suspect) return;
    voteOut(game.round.suspect);
    save();
    render();
  },
  "to-guess": () => {
    go("guess");
    document.getElementById("guess").focus();
  },
  "count-it": () => {
    finish("guess");
    save();
    render();
  },
  "go-on": () => {
    settle();
    save();
    render();
  },
  "next-round": () => {
    game.roundNo++;
    deal();
    render();
  },
  leave: async () => {
    if (game.phase !== "result") {
      const ok = await confirmBox({ title: "Leave the game?", body: "It's saved on this phone, so you can pick it up later.", ok: "Leave", cancel: "Keep playing" });
      if (!ok) return;
    }
    view = "intro";
    render();
  },
};
actions["no-guess"] = actions["go-on"];

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el || el.disabled) return;
  e.preventDefault();
  actions[el.dataset.action]?.(el);
});

root.addEventListener("change", (e) => {
  if (!e.target.matches("[data-opt]")) return;
  opts[e.target.name] = e.target.value;
  store.set(KEY_OPTS, opts);
  render({ focus: `input[name="${e.target.name}"][value="${e.target.value}"]` });
});

root.addEventListener("submit", (e) => {
  e.preventDefault();
  const value = (e.target.querySelector("input")?.value ?? "").replace(/\s+/g, " ").trim();

  if (e.target.dataset.form === "add") {
    if (!value) ui.error = "Type a name first.";
    else if (ui.names.some((n) => n.toLowerCase() === value.toLowerCase())) ui.error = `There's already a ${value}. Add an initial to tell them apart.`;
    else {
      ui.names.push(value);
      ui.error = "";
      store.set(KEY_NAMES, ui.names);
    }
    render({ focus: "#pname" });
    if (ui.error) document.getElementById("pname").value = value;
    return;
  }

  if (!value) {
    document.getElementById("guess-err").textContent = "Type a word first.";
    return;
  }
  game.round.guess = value;
  if (sameWord(value, game.round.word)) {
    finish("guess");
    save();
    render();
  } else go("missed");
});

/* ---------- Boot ---------- */

render();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("../../sw.js").catch(() => {});
  });
}
})();
