(() => {
const { icon } = window.STIcons;
const { PROMPTS, DECK, DECOYS } = window.FT_DATA;

const KEY_GAME = "st.ft.game.v1";
const KEY_PLAYERS = "st.ft.players.v1";
const KEY_WORDS = "st.ft.words.v1";

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 12;
const MAX_MEANING = 70;
const MIN_OPTIONS = 4;

/* ---------- Storage (never throws: private mode or full storage just means no saving) ---------- */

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
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {}
  },
};

/* ---------- Helpers ---------- */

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

// Make every meaning look the same: one space, capital first letter, no final full stop.
function tidy(text) {
  const s = String(text).replace(/\s+/g, " ").trim().replace(/[.!。]+$/u, "").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function comparable(text) {
  return tidy(text)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tooSimilar(a, b) {
  const ka = comparable(a);
  const kb = comparable(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const wa = new Set(ka.split(" "));
  const wb = new Set(kb.split(" "));
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared / new Set([...wa, ...wb]).size >= 0.75;
}

function listNames(names) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/* ---------- State ---------- */

let game = store.get(KEY_GAME, null);
let view = "intro"; // intro | setup | game | words
const ui = {
  names: store.get(KEY_PLAYERS, []),
  perPlayer: 1,
  setupError: "",
  promptIdx: Math.floor(Math.random() * PROMPTS.length),
};

const save = () => store.set(KEY_GAME, game);
const player = (id) => game.players.find((p) => p.id === id);
const nameOf = (id) => player(id)?.name ?? "";
const totalRounds = () => game.players.length * game.perPlayer;
const giverFor = (n) => game.players[n % game.players.length];

function voters() {
  const r = game.round;
  return game.players
    .map((p) => p.id)
    .filter((id) => id !== r.giverId && !r.coLiars.includes(id) && !r.away.includes(id));
}

function newGame(names, perPlayer) {
  game = {
    v: 1,
    players: names.map((name) => ({ id: uid(), name, score: 0 })),
    perPlayer,
    roundNo: 0,
    usedDeck: [],
    history: [],
    phase: "pass-giver",
    round: null,
  };
  startRound();
}

function startRound() {
  const giver = giverFor(game.roundNo);
  const order = [];
  const gi = game.players.indexOf(giver);
  for (let k = 1; k < game.players.length; k++) {
    order.push(game.players[(gi + k) % game.players.length].id);
  }
  game.round = {
    giverId: giver.id,
    word: "",
    lang: "",
    meaning: "",
    fromDeck: false,
    coLiars: [],
    away: [],
    writers: order,
    writerIdx: 0,
    fakes: {},
    options: [],
    votes: {},
    deltas: {},
    scored: false,
  };
  game.phase = "pass-giver";
  save();
}

function buildOptions() {
  const r = game.round;
  const options = [{ id: "real", text: tidy(r.meaning), authors: [], real: true, decoy: false }];
  for (const [authorId, text] of Object.entries(r.fakes)) {
    const same = options.find((o) => !o.real && comparable(o.text) === comparable(text));
    if (same) same.authors.push(authorId);
    else options.push({ id: uid(), text: tidy(text), authors: [authorId], real: false, decoy: false });
  }
  const pool = shuffle(DECOYS).filter((d) => !options.some((o) => tooSimilar(o.text, d)));
  while (options.length < MIN_OPTIONS && pool.length) {
    options.push({ id: uid(), text: pool.pop(), authors: [], real: false, decoy: true });
  }
  r.options = shuffle(options);
}

function scoreRound() {
  const r = game.round;
  if (r.scored) return;
  const deltas = {};
  const add = (id, n) => (deltas[id] = (deltas[id] || 0) + n);
  const vs = voters();
  let found = 0;
  for (const voterId of vs) {
    const opt = r.options.find((o) => o.id === r.votes[voterId]);
    if (!opt) continue;
    if (opt.real) {
      found++;
      add(voterId, 2);
    } else {
      opt.authors.forEach((a) => add(a, 1));
    }
  }
  if (found > 0 && found < vs.length) add(r.giverId, 3);
  for (const [id, n] of Object.entries(deltas)) {
    const p = player(id);
    if (p) p.score += n;
  }
  r.deltas = deltas;
  r.scored = true;

  const entry = { word: r.word, lang: r.lang, meaning: tidy(r.meaning), from: r.fromDeck ? "the deck" : nameOf(r.giverId) };
  game.history.push(entry);
  if (!r.fromDeck) {
    const words = store.get(KEY_WORDS, []);
    const dup = words.some((w) => comparable(w.word) === comparable(entry.word) && comparable(w.meaning) === comparable(entry.meaning));
    if (!dup) store.set(KEY_WORDS, [{ ...entry, at: Date.now() }, ...words].slice(0, 300));
  }
  if (navigator.vibrate) navigator.vibrate(40);
}

/* ---------- Screen keeping awake while the phone is passed around ---------- */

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

function render({ focus } = {}) {
  const tone = view === "game" && game.phase.startsWith("pass-") ? "accent" : "default";
  document.body.dataset.tone = tone;
  bar.innerHTML = renderBar();
  root.innerHTML = `<div class="screen" data-screen="${view === "game" ? game.phase : view}">${renderScreen()}</div>`;
  keepAwake(view === "game");

  const target = (focus && root.querySelector(focus)) || root.querySelector("h1");
  if (target) {
    if (target.tagName === "H1") target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: Boolean(focus) });
  }
  if (!focus) window.scrollTo(0, 0);
  updateCounters();
}

function renderBar() {
  if (view === "intro") {
    return `<a class="icon-btn" href="../../index.html" aria-label="All games">${icon("house")}</a>
      <span class="bar-title">Fake Translation</span><span class="bar-spacer"></span>`;
  }
  if (view === "setup" || view === "words") {
    return `<button class="icon-btn" data-action="go-intro" aria-label="Back">${icon("arrow-left")}</button>
      <span class="bar-title">${view === "setup" ? "New game" : "Your words"}</span><span class="bar-spacer"></span>`;
  }
  const done = game.phase === "end";
  return `<button class="icon-btn" data-action="leave" aria-label="Leave game">${icon("x")}</button>
    <span class="bar-title">${done ? "Game over" : `Word ${Math.min(game.roundNo + 1, totalRounds())} of ${totalRounds()}`}</span>
    <span class="bar-spacer"></span>`;
}

function renderScreen() {
  if (view === "intro") return renderIntro();
  if (view === "setup") return renderSetup();
  if (view === "words") return renderWords();
  switch (game.phase) {
    case "pass-giver":
      return renderPass(game.round.giverId, `Everyone else, look away while ${esc(nameOf(game.round.giverId))} picks a word.`);
    case "word":
      return renderWord();
    case "pass-writer":
      return renderPass(game.round.writers[game.round.writerIdx], "Everyone else, look away. Time to write a fake meaning.", true);
    case "write":
      return renderWrite();
    case "pass-reader":
      return renderPass(game.round.giverId, `All the meanings are in. ${esc(nameOf(game.round.giverId))} reads them out loud.`);
    case "read":
      return renderRead();
    case "vote":
      return renderVote();
    case "reveal":
      return renderReveal();
    case "scores":
      return renderScores();
    case "end":
      return renderEnd();
  }
  return "";
}

/* ----- Intro ----- */

function renderIntro() {
  const resumable = game && game.phase !== "end";
  const wordCount = store.get(KEY_WORDS, []).length;
  return `
    <h1 class="title">Fake Translation</h1>
    <p class="lede">Someone shares a real word from their language. Everyone else invents a meaning. Can you find the real one?</p>

    <ol class="steps">
      <li><span class="step-icon">${icon("globe-hemisphere-east")}</span>
        <div><strong>Give a word</strong><p>Take turns sharing a real word and what it means.</p></div></li>
      <li><span class="step-icon">${icon("lock-simple")}</span>
        <div><strong>Fake a meaning</strong><p>Everyone else secretly writes a believable fake.</p></div></li>
      <li><span class="step-icon">${icon("hand-pointing")}</span>
        <div><strong>Find the real one</strong><p>Hear them all, then everyone points at their pick.</p></div></li>
    </ol>

    <div class="points">
      <h2>Points</h2>
      <ul>
        <li><b>+2</b><span>for picking the real meaning</span></li>
        <li><b>+1</b><span>for each player your fake fools</span></li>
        <li><b>+3</b><span>to the word giver if some, but not all, find it</span></li>
      </ul>
    </div>

    <div class="actions">
      ${
        resumable
          ? `<button class="btn btn-primary btn-block" data-action="resume">Resume game ${icon("arrow-right")}</button>
             <p class="resume-note">${esc(listNames(game.players.map((p) => p.name)))}, word ${game.roundNo + 1} of ${totalRounds()}</p>
             <button class="btn btn-ghost btn-block" data-action="go-setup">New game</button>`
          : `<button class="btn btn-primary btn-block" data-action="go-setup">Set up the table ${icon("arrow-right")}</button>`
      }
      ${wordCount ? `<button class="btn btn-text" data-action="go-words">${icon("book-open-text")} Words you've collected (${wordCount})</button>` : ""}
    </div>`;
}

/* ----- Setup ----- */

function renderSetup() {
  const n = ui.names.length;
  const missing = Math.max(0, MIN_PLAYERS - n);
  const minutes = Math.round(n * ui.perPlayer * 3.5);
  return `
    <h1>Who's playing?</h1>
    <p class="hint">Add everyone in the order you're sitting. The phone goes around the table in this order.</p>

    <form class="add-form" data-form="add-player" novalidate>
      <label class="label" for="pname">Player name</label>
      <div class="add-row">
        <input class="input" id="pname" name="name" maxlength="16" autocomplete="off" autocapitalize="words"
          enterkeyhint="done" placeholder="e.g. Aiko" ${n >= MAX_PLAYERS ? "disabled" : ""}
          aria-describedby="pname-err" ${ui.setupError ? 'aria-invalid="true"' : ""}>
        <button class="btn btn-ink add-btn" type="submit" ${n >= MAX_PLAYERS ? "disabled" : ""}>${icon("plus")} Add</button>
      </div>
      <p class="field-error" id="pname-err" role="alert">${esc(ui.setupError)}</p>
    </form>

    ${
      n
        ? `<ol class="player-list">${ui.names
            .map(
              (name, i) => `<li><span class="seat">${i + 1}</span><span class="pname">${esc(name)}</span>
                <button class="icon-btn" type="button" data-action="remove-player" data-i="${i}" aria-label="Remove ${esc(name)}">${icon("x")}</button></li>`
            )
            .join("")}</ol>`
        : `<div class="empty">${icon("users")}<p>No one yet. You need at least ${MIN_PLAYERS} players, and you can count yourself.</p></div>`
    }

    <fieldset class="seg">
      <legend class="label">Words per player</legend>
      <div class="seg-row">
        ${[1, 2]
          .map(
            (k) => `<label class="seg-opt"><input type="radio" name="per" value="${k}" ${ui.perPlayer === k ? "checked" : ""} data-action="per">
              <span>${k === 1 ? "One each" : "Two each"}</span></label>`
          )
          .join("")}
      </div>
      ${n >= MIN_PLAYERS ? `<p class="helper">${n * ui.perPlayer} words, about ${minutes} minutes.</p>` : ""}
    </fieldset>

    <div class="actions sticky-actions">
      <button class="btn btn-primary btn-block" data-action="start" ${missing ? "disabled" : ""}>Start the game ${icon("arrow-right")}</button>
      ${missing ? `<p class="helper center">Add ${missing} more ${missing === 1 ? "player" : "players"} to start.</p>` : ""}
    </div>`;
}

/* ----- Pass screen ----- */

function renderPass(id, note, canSkip = false) {
  const name = esc(nameOf(id));
  return `
    <div class="pass">
      <span class="pass-icon">${icon("device-mobile")}</span>
      <p class="pass-kicker">Pass the phone to</p>
      <h1 class="pass-name">${name}</h1>
      <p class="pass-note">${note}</p>
    </div>
    <div class="actions">
      <button class="btn btn-ink btn-block" data-action="claim">I'm ${name} ${icon("arrow-right")}</button>
      ${canSkip ? `<button class="btn btn-text" data-action="skip-writer">${name} isn't here, skip</button>` : ""}
    </div>`;
}

/* ----- Word giver ----- */

function renderWord() {
  const r = game.round;
  const others = game.players.filter((p) => p.id !== r.giverId);
  return `
    <h1>Your word, ${esc(nameOf(r.giverId))}</h1>
    <p class="hint">A real word from your language. Keep this screen to yourself.</p>

    <form class="stack" data-form="word" novalidate>
      <div class="field">
        <label class="label" for="w-word">The word</label>
        <input class="input input-lg" id="w-word" name="word" maxlength="40" autocomplete="off" autocapitalize="off"
          autocorrect="off" spellcheck="false" value="${esc(r.word)}" aria-describedby="w-word-err">
        <p class="field-error" id="w-word-err" role="alert"></p>
      </div>
      <div class="field">
        <label class="label" for="w-lang">Language <span class="opt">optional</span></label>
        <input class="input" id="w-lang" name="lang" maxlength="24" autocomplete="off" placeholder="e.g. Thai" value="${esc(r.lang)}">
      </div>
      <div class="field">
        <label class="label" for="w-meaning">What it really means</label>
        <textarea class="input" id="w-meaning" name="meaning" rows="2" maxlength="${MAX_MEANING}"
          aria-describedby="w-meaning-help w-meaning-err">${esc(r.meaning)}</textarea>
        <div class="field-foot">
          <p class="helper" id="w-meaning-help">Short and plain, like a dictionary, so it blends in.</p>
          <span class="count" data-count-for="w-meaning"></span>
        </div>
        <p class="field-error" id="w-meaning-err" role="alert"></p>
      </div>

      <div class="ideas">
        <button class="chip-btn" type="button" data-action="idea">${icon("lightbulb")} Need an idea?</button>
        <button class="chip-btn" type="button" data-action="deck">${icon("book-open-text")} Use a word from our deck</button>
      </div>
      <p class="idea-text" id="idea-text" aria-live="polite" hidden></p>

      ${
        others.length > 1
          ? `<fieldset class="speakers">
              <legend class="label">Does anyone else here speak it?</legend>
              <div class="chip-row">
                ${others
                  .map(
                    (p) => `<label class="chip-toggle"><input type="checkbox" name="colair" value="${p.id}" ${r.coLiars.includes(p.id) ? "checked" : ""}>
                      <span>${esc(p.name)}</span></label>`
                  )
                  .join("")}
              </div>
              <p class="helper">They'll still write a fake, but sit out the vote.</p>
            </fieldset>`
          : ""
      }

      <p class="field-error" id="w-form-err" role="alert"></p>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="submit">Lock it in ${icon("lock-simple")}</button>
      </div>
    </form>`;
}

/* ----- Fake writer ----- */

function renderWrite() {
  const r = game.round;
  const me = r.writers[r.writerIdx];
  const knows = r.coLiars.includes(me);
  return `
    <p class="kicker">${esc(nameOf(r.giverId))}'s word</p>
    <h1 class="big-word">${esc(r.word)}</h1>
    ${r.lang ? `<p class="lang-tag">${esc(r.lang)}</p>` : ""}

    <form class="stack" data-form="fake" novalidate>
      <div class="field">
        <label class="label" for="f-text">Your fake meaning</label>
        <textarea class="input" id="f-text" name="fake" rows="3" maxlength="${MAX_MEANING}"
          placeholder="Make it sound like a dictionary" aria-describedby="f-help f-err"></textarea>
        <div class="field-foot">
          <p class="helper" id="f-help">Short and plain fools the most people.</p>
          <span class="count" data-count-for="f-text"></span>
        </div>
        <p class="field-error" id="f-err" role="alert"></p>
      </div>
      ${
        knows
          ? `<p class="note">${icon("eye")} You know this word, so you'll sit out the vote. Your fake can still score.</p>`
          : `<button class="btn btn-text" type="button" data-action="know-it">I already know this word</button>`
      }
      <div class="actions">
        <button class="btn btn-primary btn-block" type="submit">Hide it and pass on ${icon("arrow-right")}</button>
      </div>
    </form>`;
}

/* ----- Reading out ----- */

function renderRead() {
  const r = game.round;
  return `
    <p class="kicker">${esc(nameOf(r.giverId))}, read these out loud</p>
    <h1 class="big-word">${esc(r.word)}</h1>
    <p class="hint">Say the word first. Then read every meaning in the same voice, even the real one.</p>
    <ol class="options">
      ${r.options.map((o, i) => `<li class="option"><span class="num">${i + 1}</span><p class="opt-text">${esc(o.text)}</p></li>`).join("")}
    </ol>
    <div class="callout">${icon("hand-pointing")}<p>Done reading? Count <b>3, 2, 1</b> and everyone points at a number or holds up fingers.</p></div>
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="to-vote">Everyone's picked ${icon("arrow-right")}</button>
    </div>`;
}

/* ----- Recording votes ----- */

function renderVote() {
  const r = game.round;
  const vs = voters();
  const recorded = vs.filter((id) => r.votes[id]).length;
  return `
    <h1>Who picked what?</h1>
    <p class="hint">${esc(nameOf(r.giverId))}, tap the number each person chose. Nobody can pick their own fake.</p>
    <ul class="votes">
      ${vs
        .map((id) => {
          const name = esc(nameOf(id));
          return `<li class="vote-row">
            <span class="vote-name" id="vn-${id}">${name}</span>
            <div class="vote-chips" role="radiogroup" aria-labelledby="vn-${id}">
              ${r.options
                .map((o, i) => {
                  const own = o.authors.includes(id);
                  const on = r.votes[id] === o.id;
                  return `<button type="button" class="vchip" role="radio" aria-checked="${on}" data-action="vote"
                    data-voter="${id}" data-opt="${o.id}" ${own ? 'disabled aria-label="' + (i + 1) + ', their own fake"' : `aria-label="Meaning ${i + 1}"`}>${i + 1}</button>`;
                })
                .join("")}
            </div>
          </li>`;
        })
        .join("")}
    </ul>
    <p class="helper center" aria-live="polite">${recorded} of ${vs.length} picks recorded</p>
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="reveal" ${recorded < vs.length ? "disabled" : ""}>Reveal the real meaning ${icon("eye")}</button>
    </div>`;
}

/* ----- Reveal ----- */

function renderReveal() {
  const r = game.round;
  const giver = esc(nameOf(r.giverId));
  const deltas = Object.entries(r.deltas).sort((a, b) => b[1] - a[1]);
  return `
    <p class="kicker">The real meaning of</p>
    <h1 class="big-word">${esc(r.word)}</h1>
    <ol class="options reveal-list">
      ${r.options
        .map((o, i) => {
          const pickers = Object.entries(r.votes)
            .filter(([, opt]) => opt === o.id)
            .map(([id]) => esc(nameOf(id)));
          const meta = o.real
            ? `The real one, from ${giver}`
            : o.decoy
              ? "Decoy added by the app"
              : `Fake by ${esc(listNames(o.authors.map(nameOf)))}`;
          return `<li class="option ${o.real ? "is-real" : ""}" style="--i:${i}">
            <span class="num">${o.real ? icon("check") : i + 1}</span>
            <div>
              <p class="opt-text">${esc(o.text)}</p>
              <p class="opt-meta">${meta}</p>
              ${pickers.length ? `<p class="opt-picks">${o.real ? "Found it" : "Fooled"}: ${listNames(pickers)}</p>` : ""}
            </div>
          </li>`;
        })
        .join("")}
    </ol>

    ${
      r.fromDeck
        ? `<div class="story">${icon("chats-circle")}<div><strong>Has anyone heard this word before?</strong><p>It came from the deck. Does your language have one like it?</p></div></div>`
        : `<div class="story">${icon("chats-circle")}<div><strong>${giver}, when would you actually say it?</strong><p>Tell the table. Best part of the round.</p></div></div>`
    }

    <div class="round-points">
      <h2>This round</h2>
      ${
        deltas.length
          ? `<ul class="delta-list">${deltas.map(([id, n]) => `<li><b>+${n}</b> ${esc(nameOf(id))}</li>`).join("")}</ul>`
          : `<p class="helper">No points this round.</p>`
      }
    </div>

    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="to-scores">See the scores ${icon("arrow-right")}</button>
    </div>`;
}

/* ----- Scores ----- */

function scoreboard(showDelta) {
  const ranked = [...game.players].sort((a, b) => b.score - a.score);
  const top = ranked[0]?.score ?? 0;
  let rank = 0;
  let prev = null;
  return `<ol class="scoreboard">${ranked
    .map((p, i) => {
      if (p.score !== prev) rank = i + 1;
      prev = p.score;
      const d = showDelta ? game.round?.deltas?.[p.id] : 0;
      return `<li class="${p.score === top && top > 0 ? "is-lead" : ""}">
        <span class="rank">${rank}</span>
        <span class="sname">${esc(p.name)}</span>
        ${d ? `<span class="delta">+${d}</span>` : ""}
        <span class="pts">${p.score}</span>
      </li>`;
    })
    .join("")}</ol>`;
}

function renderScores() {
  const done = game.roundNo + 1;
  const last = done >= totalRounds();
  const next = !last ? esc(giverFor(game.roundNo + 1).name) : "";
  return `
    <h1>Scores</h1>
    <p class="hint">After ${done} of ${totalRounds()} words.</p>
    ${scoreboard(true)}
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="next-round">${last ? `See who won ${icon("trophy")}` : `Next word: ${next} ${icon("arrow-right")}`}</button>
      ${last ? "" : `<button class="btn btn-text" data-action="end-early">End the game here</button>`}
    </div>`;
}

/* ----- End ----- */

function renderEnd() {
  const ranked = [...game.players].sort((a, b) => b.score - a.score);
  const top = ranked[0]?.score ?? 0;
  const winners = ranked.filter((p) => p.score === top).map((p) => p.name);
  const tie = winners.length > 1;
  return `
    <div class="winner">
      <span class="winner-icon">${icon("crown")}</span>
      <p class="kicker">${tie ? "It's a tie" : "The winner"}</p>
      <h1>${esc(listNames(winners))}</h1>
      <p class="winner-pts">${top} ${top === 1 ? "point" : "points"}</p>
    </div>
    ${scoreboard(false)}

    ${
      game.history.length
        ? `<section class="learned" aria-labelledby="learned-title">
            <h2 id="learned-title">Words learned tonight</h2>
            <ul class="word-list">${game.history.map(wordItem).join("")}</ul>
            <p class="helper">Screenshot this and send it to the group.</p>
          </section>`
        : ""
    }

    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="play-again">${icon("arrow-counter-clockwise")} Play again</button>
      <button class="btn btn-ghost btn-block" data-action="new-table">New table</button>
    </div>`;
}

function wordItem(w) {
  return `<li>
    <p class="lw-word">${esc(w.word)}</p>
    <p class="lw-meta">${w.lang ? `${esc(w.lang)}, ` : ""}from ${esc(w.from)}</p>
    <p class="lw-meaning">${esc(w.meaning)}</p>
  </li>`;
}

/* ----- Word collection ----- */

function renderWords() {
  const words = store.get(KEY_WORDS, []);
  return `
    <h1>Your words</h1>
    <p class="hint">Every word played on this phone. They stay here, nothing is uploaded.</p>
    ${
      words.length
        ? `<ul class="word-list">${words.map(wordItem).join("")}</ul>
           <div class="actions"><button class="btn btn-text" data-action="clear-words">${icon("trash")} Clear the collection</button></div>`
        : `<div class="empty">${icon("book-open-text")}<p>No words yet. They show up here after each round.</p></div>`
    }`;
}

/* ---------- Character counters ---------- */

function updateCounters() {
  root.querySelectorAll("[data-count-for]").forEach((el) => {
    const input = document.getElementById(el.dataset.countFor);
    if (!input) return;
    const len = input.value.length;
    el.textContent = `${len}/${MAX_MEANING}`;
    el.classList.toggle("is-near", len >= MAX_MEANING - 10);
  });
}

root.addEventListener("input", (e) => {
  if (e.target.matches("textarea, input")) {
    updateCounters();
    const err = e.target.getAttribute("aria-describedby")?.split(" ").map((id) => document.getElementById(id)).find((n) => n?.classList.contains("field-error"));
    if (err && err.textContent) {
      err.textContent = "";
      e.target.removeAttribute("aria-invalid");
    }
  }
});

function fieldError(inputId, errId, msg) {
  const input = document.getElementById(inputId);
  const err = document.getElementById(errId);
  if (err) err.textContent = msg;
  if (input) {
    input.setAttribute("aria-invalid", "true");
    input.focus();
  }
}

/* ---------- Confirm dialog ---------- */

const dialog = document.getElementById("confirm");
function confirmBox({ title, body, ok, cancel = "Cancel" }) {
  return new Promise((resolve) => {
    if (!dialog || typeof dialog.showModal !== "function") {
      resolve(window.confirm(`${title}\n\n${body}`));
      return;
    }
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

function claim() {
  const map = { "pass-giver": "word", "pass-writer": "write", "pass-reader": "read" };
  game.phase = map[game.phase];
  save();
  render();
}

function nextWriter() {
  const r = game.round;
  r.writerIdx++;
  if (r.writerIdx >= r.writers.length) {
    buildOptions();
    game.phase = "pass-reader";
  } else {
    game.phase = "pass-writer";
  }
  save();
  render();
}

function goToVoteOrReveal() {
  if (voters().length === 0) {
    scoreRound();
    game.phase = "reveal";
  } else {
    game.phase = "vote";
  }
  save();
  render();
}

const actions = {
  "go-intro": () => {
    view = "intro";
    render();
  },
  "go-setup": () => {
    ui.setupError = "";
    view = "setup";
    render();
  },
  "go-words": () => {
    view = "words";
    render();
  },
  resume: () => {
    // Never resume straight onto a secret screen: hand the phone over first.
    const back = { word: "pass-giver", write: "pass-writer", read: "pass-reader" };
    if (back[game.phase]) game.phase = back[game.phase];
    view = "game";
    save();
    render();
  },
  "remove-player": (el) => {
    ui.names.splice(Number(el.dataset.i), 1);
    store.set(KEY_PLAYERS, ui.names);
    render({ focus: "#pname" });
  },
  start: async () => {
    if (ui.names.length < MIN_PLAYERS) return;
    if (game && game.phase !== "end") {
      const ok = await confirmBox({
        title: "Start a new game?",
        body: "The game you haven't finished will be lost.",
        ok: "Start new game",
      });
      if (!ok) return;
    }
    newGame(ui.names, ui.perPlayer);
    view = "game";
    render();
  },
  claim,
  "skip-writer": () => {
    const r = game.round;
    r.away.push(r.writers[r.writerIdx]);
    nextWriter();
  },
  idea: () => {
    ui.promptIdx = (ui.promptIdx + 1) % PROMPTS.length;
    const el = document.getElementById("idea-text");
    el.hidden = false;
    el.textContent = PROMPTS[ui.promptIdx];
  },
  deck: () => {
    let pool = DECK.filter((d) => !game.usedDeck.includes(d.word));
    if (!pool.length) pool = DECK;
    const card = pick(pool);
    const r = game.round;
    r.fromDeck = card.word;
    document.getElementById("w-word").value = card.word;
    document.getElementById("w-lang").value = card.lang;
    document.getElementById("w-meaning").value = card.meaning;
    const el = document.getElementById("idea-text");
    el.hidden = false;
    el.textContent = `From the deck: a real ${card.lang} word. Read it out like you know it.`;
    updateCounters();
  },
  "know-it": () => {
    const r = game.round;
    const me = r.writers[r.writerIdx];
    const draft = document.getElementById("f-text")?.value ?? "";
    if (!r.coLiars.includes(me)) r.coLiars.push(me);
    save();
    render({ focus: "#f-text" });
    document.getElementById("f-text").value = draft;
    updateCounters();
  },
  "to-vote": goToVoteOrReveal,
  vote: (el) => {
    game.round.votes[el.dataset.voter] = el.dataset.opt;
    save();
    render({ focus: `[data-voter="${el.dataset.voter}"][data-opt="${el.dataset.opt}"]` });
  },
  reveal: () => {
    scoreRound();
    game.phase = "reveal";
    save();
    render();
  },
  "to-scores": () => {
    game.phase = "scores";
    save();
    render();
  },
  "next-round": () => {
    game.roundNo++;
    if (game.roundNo >= totalRounds()) {
      game.phase = "end";
      save();
    } else {
      startRound();
    }
    render();
  },
  "end-early": async () => {
    const ok = await confirmBox({
      title: "End the game now?",
      body: "Whoever has the most points right now wins.",
      ok: "End game",
      cancel: "Keep playing",
    });
    if (!ok) return;
    game.phase = "end";
    save();
    render();
  },
  leave: async () => {
    if (game.phase === "end") {
      view = "intro";
      render();
      return;
    }
    const ok = await confirmBox({
      title: "Leave the game?",
      body: "It's saved on this phone, so you can pick it up later.",
      ok: "Leave",
      cancel: "Keep playing",
    });
    if (!ok) return;
    view = "intro";
    render();
  },
  "play-again": () => {
    newGame(
      game.players.map((p) => p.name),
      game.perPlayer
    );
    view = "game";
    render();
  },
  "new-table": () => {
    store.remove(KEY_GAME);
    game = null;
    ui.setupError = "";
    view = "setup";
    render();
  },
  "clear-words": async () => {
    const ok = await confirmBox({
      title: "Clear your words?",
      body: "Every saved word on this phone will be deleted. This can't be undone.",
      ok: "Clear words",
    });
    if (!ok) return;
    store.remove(KEY_WORDS);
    render();
  },
};

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el || el.disabled || el.matches("input")) return;
  const fn = actions[el.dataset.action];
  if (fn) {
    e.preventDefault();
    fn(el);
  }
});

root.addEventListener("change", (e) => {
  if (e.target.matches('[data-action="per"]')) {
    ui.perPlayer = Number(e.target.value);
    render({ focus: `input[name="per"][value="${ui.perPlayer}"]` });
  }
});

/* ---------- Forms ---------- */

const field = (form, name) => form.querySelector(`[name="${name}"]`)?.value ?? "";

root.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  const type = form.dataset.form;

  if (type === "add-player") {
    const name = field(form, "name").replace(/\s+/g, " ").trim();
    if (!name) {
      ui.setupError = "Type a name first.";
    } else if (ui.names.some((n) => n.toLowerCase() === name.toLowerCase())) {
      ui.setupError = `There's already a ${name}. Add an initial to tell them apart.`;
    } else if (ui.names.length >= MAX_PLAYERS) {
      ui.setupError = `${MAX_PLAYERS} players is the limit. Split into two tables?`;
    } else {
      ui.names.push(name);
      ui.setupError = "";
      store.set(KEY_PLAYERS, ui.names);
    }
    render({ focus: "#pname" });
    if (ui.setupError) document.getElementById("pname").value = name;
    return;
  }

  if (type === "word") {
    const r = game.round;
    const word = field(form, "word").replace(/\s+/g, " ").trim();
    const lang = field(form, "lang").replace(/\s+/g, " ").trim();
    const meaning = field(form, "meaning").trim();
    const coLiars = [...form.querySelectorAll('input[name="colair"]:checked')].map((i) => i.value);

    if (!word) return fieldError("w-word", "w-word-err", "Type the word in your language.");
    if (!meaning) return fieldError("w-meaning", "w-meaning-err", "Add what it really means, in a few words.");
    if (game.players.length - 1 - coLiars.length < 1) {
      document.getElementById("w-form-err").textContent = "At least one person has to guess. Untick someone.";
      return;
    }
    if (r.fromDeck && r.fromDeck !== word) r.fromDeck = false;
    if (r.fromDeck) game.usedDeck.push(r.fromDeck);
    Object.assign(r, { word, lang, meaning, coLiars, fromDeck: Boolean(r.fromDeck) });
    game.phase = "pass-writer";
    save();
    render();
    return;
  }

  if (type === "fake") {
    const r = game.round;
    const text = field(form, "fake").trim();
    if (!text) return fieldError("f-text", "f-err", "Write a meaning first. Anything believable works.");
    if (tooSimilar(text, r.meaning)) {
      return fieldError("f-text", "f-err", "That's almost the real meaning! Make one up instead.");
    }
    r.fakes[r.writers[r.writerIdx]] = text;
    nextWriter();
  }
});

/* ---------- Boot ---------- */

render();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("../../sw.js").catch(() => {});
  });
}
})();
