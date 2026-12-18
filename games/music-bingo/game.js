(() => {
const { icon } = window.STIcons;
const { DATA_VERSION, DECADES, SETS, SONGS } = window.MB_DATA;

const KEY_HOST = "st.mb.host.v1";
const KEY_CARD = "st.mb.card.v1";

const ALPHA = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0, 1, I or O: easy to read out loud
// How many songs one game uses, and how many prizes it has. Both are part of the game code.
const LENGTHS = [30, 45, 60];
const PRIZE_COUNTS = [2, 3, 4, 5];
const PRINT_MAX = 60;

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

function shuffle(arr, rand = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Small seeded random generator, so every phone builds the same card from the same code.
function hashStr(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function listWords(words) {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/* ---------- Game codes ----------
   5 characters = 25 bits: decades (4), card size (1), song list version (3), song sets (2:
   international, Italian), game length (2), prizes (2), seed (11).
   Everything a phone needs to rebuild any card is inside the code, so it works offline. */

const CODE_LEN = 5;

function encodeCode({ mask, size, ver, sets, len, prizes, seed }) {
  let n = seed * 16384 + ((prizes << 12) | (len << 10) | (sets << 8) | (ver << 5) | ((size === 4 ? 1 : 0) << 4) | mask);
  let s = "";
  for (let i = 0; i < CODE_LEN; i++) {
    s = ALPHA[n % 32] + s;
    n = Math.floor(n / 32);
  }
  return s;
}

function decodeCode(input) {
  const s = String(input || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!s) return { error: "Type the 5-character code the host is showing." };
  if (s.length === 4) return { error: "That's a code from an older version of the game. Ask the host for the new 5-character code." };
  if (s.length !== CODE_LEN) return { error: "Game codes have exactly 5 characters." };
  let n = 0;
  for (const ch of s) {
    const k = ALPHA.indexOf(ch);
    if (k < 0) return { error: "That's not a game code. Codes never use 0, 1, I or O." };
    n = n * 32 + k;
  }
  const low = n % 16384;
  const seed = Math.floor(n / 16384);
  const mask = low & 15;
  const size = (low >> 4) & 1 ? 4 : 5;
  const ver = (low >> 5) & 7;
  const sets = (low >> 8) & 3;
  const len = (low >> 10) & 3;
  const prizes = (low >> 12) & 3;
  if (!mask || !ver || !sets || len >= LENGTHS.length) return { error: "That's not a game code. Check it with the host." };
  if (ver !== DATA_VERSION) {
    // Different song lists would mean different cards, so never guess.
    return { error: "That code doesn't match this version of the game. Check it with the host. If it's right, both of you reload this page with internet, and the host starts a new game." };
  }
  return { code: s, mask, size, ver, sets, len, prizes, seed };
}

const decadesOf = (mask) => DECADES.filter((d) => mask & (1 << d.id));
const decadeLabel = (mask) => listWords(decadesOf(mask).map((d) => d.label));
const setLabel = (sets) => SETS.filter((t) => sets & t.bit).map((t) => t.label).join(" + ");
const mixLabel = (g) => `${setLabel(g.sets)}, ${decadeLabel(g.mask)}`;
const inSets = (s, sets) => sets & SETS[s.set].bit;
const poolFor = (g) => SONGS.filter((s) => g.mask & (1 << s.decade) && inSets(s, g.sets));
const songsNeeded = (size) => (size === 5 ? 24 : 16);
const cellCount = (size) => size * size;

// The songs one game plays: a fixed pick of 30, 45 or 60 from the chosen mix, in a fixed order.
// Every phone gets the same pick and order from the code, so a reopened game plays the same songs.
function deckFor(g) {
  const rand = seeded(hashStr(`${g.code}:deck`));
  return shuffle(poolFor(g), rand).slice(0, LENGTHS[g.len]);
}

// Card cells: song ids, with null for the free space in the middle of a 5x5 card.
function buildCard(g, cardNo) {
  const rand = seeded(hashStr(`${g.code}:${cardNo}`));
  const need = cellCount(g.size) - (g.size === 5 ? 1 : 0);
  const songs = shuffle(deckFor(g), rand).slice(0, need).map((s) => s.id);
  if (g.size === 5) songs.splice(12, 0, null);
  return songs;
}

// A line is a full row. Rows are easy to check on paper, and on the pandoro cards they're its tiers.
function linesFor(size) {
  return [...Array(size)].map((_, r) => [...Array(size)].map((_, c) => r * size + c));
}

// The prizes of a game, in order: 1 line, 2 lines, ... and always the full card last.
// A 4x4 card has 4 rows, so it tops out at 3 lines before the full card.
function prizesFor(g) {
  const lineRounds = Math.min(PRIZE_COUNTS[g.prizes] - 1, g.size - 1);
  const list = [...Array(lineRounds)].map((_, i) => ({
    lines: i + 1,
    label: i ? `${i + 1} lines` : "1 line",
    short: i ? `${i + 1} lines` : "a line",
  }));
  list.push({ lines: 0, label: "Full card", short: "a full card" });
  return list;
}

const prizeSteps = (g) => prizesFor(g).map((p) => p.label.toLowerCase()).join(" → ");

// Has this card reached the prize? Lines can come from any rows.
const reaches = (p, prize) => (prize.lines ? p.done.length >= prize.lines || p.full : p.full);

// How far a card is from each prize, given which cells count as marked.
function progress(size, isMarked) {
  const lines = linesFor(size);
  const done = lines.filter((line) => line.every(isMarked));
  const left = lines.map((line) => line.filter((i) => !isMarked(i)).length).sort((a, b) => a - b);
  const total = cellCount(size);
  let marked = 0;
  for (let i = 0; i < total; i++) if (isMarked(i)) marked++;
  return { done, left, full: marked === total, fullLeft: total - marked };
}

// Songs still missing for a prize: the n emptiest-to-fill rows, or the whole card.
const missingFor = (p, prize) => (prize.lines ? p.left.slice(0, prize.lines).reduce((a, b) => a + b, 0) : p.fullLeft);

// Bingo squares are small: shrink titles with long words so they never break mid-word.
function fit(title) {
  const width = (word) => [...word].reduce((n, ch) => n + (/[MW]/.test(ch) ? 1.5 : /[A-Z]/.test(ch) ? 1.15 : 1), 0);
  const longest = Math.max(...title.split(/[\s-]+/).map(width));
  if (longest >= 12) return "fit-xxs";
  if (longest >= 8.5 || title.length > 28) return "fit-xs";
  if (longest >= 6.5 || title.length > 18) return "fit-sm";
  return "";
}

// On the small squares, "Sweet Dreams (Are Made of This)" becomes "Sweet Dreams".
const tileTitle = (title) => (title.length > 26 ? title.replace(/^(.+?)\s*\(.*\)$/, "$1") : title);

// Each word in its own span, so fitTitles() can measure the widest one.
// A hyphenated word ("Roma-Bangkok") may break after the hyphen.
const words = (title) =>
  esc(title)
    .split(" ")
    .map((w) => w.split(/(?<=-)(?=.)/).map((part) => `<span class="w">${part}</span>`).join(""))
    .join(" ");

const songUrl = {
  spotify: (s) => `https://open.spotify.com/search/${encodeURIComponent(`${s.title} ${s.artist}`)}`,
  youtube: (s) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${s.title} ${s.artist}`)}`,
};

const joinUrl = (code) => `${location.href.split("#")[0].split("?")[0]}#${code}`;

/* ---------- State ---------- */

let host = store.get(KEY_HOST, null);
let card = store.get(KEY_CARD, null);
if (host && decodeCode(host.code).error) host = null;
if (card && decodeCode(card.code).error) card = null;

let view = "intro"; // intro | setup | reopen | share | call | check | end | print | join | card
const ui = {
  mask: 15,
  sets: 1,
  size: 5,
  len: 1,
  prizes: 2,
  joinCode: "",
  joinError: "",
  reopenCode: "",
  reopenError: "",
  checkNo: "",
  checkResult: null,
  printCount: 10,
  printStyle: store.get("st.mb.pstyle.v1", "color") === "mono" ? "mono" : "color",
  printPalette: store.get("st.mb.palette.v1", "navy"),
  printLayout: store.get("st.mb.playout.v1", "a5"),
  shareNote: "",
  cardWins: 0,
};

const saveHost = () => store.set(KEY_HOST, host);
const saveCard = () => store.set(KEY_CARD, card);
const hostGame = () => ({ ...decodeCode(host.code) });
const called = () => host.order.slice(0, host.pos);
const current = () => (host.pos ? SONGS[host.order[host.pos - 1]] : null);

// A new game, or (with a seed) the game behind an existing code, e.g. one with printed cards.
function newHost({ mask, sets, size, len, prizes, seed = Math.floor(Math.random() * 2048) }) {
  const code = encodeCode({ mask, size, ver: DATA_VERSION, sets, len, prizes, seed });
  const g = decodeCode(code);
  host = {
    code,
    order: deckFor(g).map((s) => s.id),
    pos: 0,
    prize: 0,
    winners: [],
    done: false,
  };
  saveHost();
}

function joinGame(g) {
  // Phone cards are 1000 to 9999; printed cards use 1 to 60, so they never clash.
  const old = card && card.code === g.code ? card.no : 0;
  let no;
  do no = 1000 + Math.floor(Math.random() * 9000);
  while (no === old);
  card = { code: g.code, no, marks: [] };
  ui.cardWins = 0;
  saveCard();
}

/* ---------- Screen kept awake while the game runs ---------- */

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
const awakeViews = ["call", "check", "card", "share"];
document.addEventListener("visibilitychange", () => keepAwake(awakeViews.includes(view)));

/* ---------- Rendering ---------- */

const root = document.getElementById("app");
const bar = document.getElementById("bar");
const printRoot = document.getElementById("print");

function render({ focus, keepScroll } = {}) {
  document.body.dataset.tone = view === "share" ? "accent" : "default";
  bar.innerHTML = renderBar();
  root.innerHTML = `<div class="screen" data-screen="${view}">${renderScreen()}</div>`;
  keepAwake(awakeViews.includes(view));

  const target = (focus && root.querySelector(focus)) || root.querySelector("h1");
  if (target) {
    if (target.tagName === "H1") target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: Boolean(focus || keepScroll) });
  }
  if (!focus && !keepScroll) window.scrollTo(0, 0);
  fitTitles();
  printPreview();
}

// Shrink a square's title until its longest word fits, so words never break in the middle.
// If even the smallest size is too wide, let the word wrap as a last resort.
const MIN_TITLE_PX = 7;
function fitTitles() {
  for (const t of root.querySelectorAll(".c-title")) {
    const parts = t.querySelectorAll(".w");
    if (!parts.length) continue;
    t.style.fontSize = "";
    t.classList.remove("can-break");
    const cell = t.parentElement;
    const cs = getComputedStyle(cell);
    const room = cell.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    let widest = 0;
    parts.forEach((w) => (widest = Math.max(widest, w.getBoundingClientRect().width)));
    let size = parseFloat(getComputedStyle(t).fontSize);
    if (widest > room) {
      const fit = (size * room) / widest - 0.2;
      if (fit < MIN_TITLE_PX) t.classList.add("can-break");
      size = Math.max(MIN_TITLE_PX, fit);
      t.style.fontSize = `${size}px`;
    }
    // Long titles on small squares: shrink until every line shows.
    while (t.scrollHeight > t.clientHeight + 1 && size > MIN_TITLE_PX) {
      size = Math.max(MIN_TITLE_PX, size - 0.5);
      t.style.fontSize = `${size}px`;
    }
  }
}

let fitTimer;
window.addEventListener("resize", () => {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(() => {
    fitTitles();
    printPreview();
  }, 120);
});
if (document.fonts) document.fonts.ready.then(() => {
  fitTitles();
  printPreview();
});

function renderBar() {
  const home = `<a class="icon-btn" href="../../index.html" aria-label="All games">${icon("house")}</a>`;
  const back = (to, label = "Back") => `<button class="icon-btn" data-action="${to}" aria-label="${label}">${icon("arrow-left")}</button>`;
  const leave = (label) => `<button class="icon-btn" data-action="go-intro" aria-label="${label}">${icon("x")}</button>`;
  const title = (t) => `<span class="bar-title">${t}</span><span class="bar-spacer"></span>`;
  switch (view) {
    case "intro":
      return home + title("Music Bingo");
    case "setup":
      return back("go-intro") + title("Host a game");
    case "join":
      return back("go-intro") + title("Join a game");
    case "reopen":
      return back("go-intro") + title("Host printed cards");
    case "share":
      return back(host.pos ? "go-call" : "go-intro") + title(`Game ${esc(host.code)}`);
    case "print":
      return back("go-share") + title("Print cards");
    case "check":
      return back("go-call") + title("Check a card");
    case "call":
      return leave("Leave game") + title(host.pos ? `Song ${host.pos} of ${host.order.length}` : `${host.order.length} songs ready`);
    case "end":
      return leave("Close") + title("Game over");
    case "card":
      return leave("Leave card") + title(`Card ${card.no}`);
  }
  return "";
}

function renderScreen() {
  switch (view) {
    case "intro":
      return renderIntro();
    case "setup":
      return renderSetup();
    case "reopen":
      return renderReopen();
    case "share":
      return renderShare();
    case "call":
      return renderCall();
    case "check":
      return renderCheck();
    case "end":
      return renderEnd();
    case "print":
      return renderPrint();
    case "join":
      return renderJoin();
    case "card":
      return renderCard();
  }
  return "";
}

/* ----- Intro ----- */

function renderIntro() {
  const hosting = host && !host.done;
  return `
    <h1 class="title">Music Bingo</h1>
    <p class="lede">One phone plays DJ. Everyone else gets a card full of hits from the 80s to the 2010s, international, Italian or both. Hear it, find it, mark it.</p>

    <ol class="steps">
      <li><span class="step-icon">${icon("vinyl-record")}</span>
        <div><strong>Host a game</strong><p>Pick the songs and decades. You get a 5-letter code for the table.</p></div></li>
      <li><span class="step-icon">${icon("ticket")}</span>
        <div><strong>Grab a card</strong><p>Everyone opens this page and types the code, or plays on a printed card.</p></div></li>
      <li><span class="step-icon">${icon("speaker-high")}</span>
        <div><strong>Play the songs</strong><p>On a speaker, or just sing them. Mark the ones you hear.</p></div></li>
      <li><span class="step-icon">${icon("confetti")}</span>
        <div><strong>Shout Bingo</strong><p>First full line wins, then first full card. The host checks your card number.</p></div></li>
    </ol>

    <div class="actions">
      ${
        hosting
          ? `<button class="btn btn-primary btn-block" data-action="go-call">Back to hosting ${icon("arrow-right")}</button>
             <p class="resume-note">Game ${esc(host.code)}, ${plural(host.pos, "song")} played</p>`
          : ""
      }
      ${
        card
          ? `<button class="btn ${hosting ? "btn-ghost" : "btn-primary"} btn-block" data-action="go-card">Back to card ${card.no} ${icon("arrow-right")}</button>
             <p class="resume-note">Game ${esc(card.code)}</p>`
          : ""
      }
      <button class="btn ${hosting || card ? "btn-ghost" : "btn-primary"} btn-block" data-action="go-join">${icon("ticket")} Join with a code</button>
      <button class="btn btn-ghost btn-block" data-action="go-setup">${icon("vinyl-record")} ${hosting ? "Host a new game" : "Host a game"}</button>
      <button class="btn btn-text btn-block" data-action="go-reopen">${icon("printer")} Host a game you printed</button>
    </div>`;
}

/* ----- Reopen a game from its code (printed cards made earlier, or another phone) ----- */

function renderReopen() {
  return `
    <h1>Host a game you printed</h1>
    <p class="hint">Type the game code printed on the cards. You'll host that same game, on this phone or any other, and every printed card still counts.</p>
    <form class="stack" data-form="reopen" novalidate>
      <div class="field">
        <label class="label" for="reopen-code">Game code</label>
        <input class="input code-input" id="reopen-code" name="code" maxlength="5" autocomplete="off" autocorrect="off"
          autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="K7QXM"
          value="${esc(ui.reopenCode)}" aria-describedby="reopen-err" ${ui.reopenError ? 'aria-invalid="true"' : ""}>
        <p class="field-error" id="reopen-err" role="alert">${esc(ui.reopenError)}</p>
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="submit">Host this game ${icon("arrow-right")}</button>
      </div>
    </form>`;
}

/* ----- Host setup ----- */

function renderSetup() {
  const count = poolFor({ mask: ui.mask, sets: ui.sets }).length;
  const need = songsNeeded(ui.size);
  let note = "";
  if (!ui.sets) note = "Pick at least one kind of song.";
  else if (!ui.mask) note = "Pick at least one decade.";
  else if (count < need) note = `Only ${count} songs: a ${ui.size} × ${ui.size} card needs ${need}. Pick more decades${ui.size === 5 && count >= songsNeeded(4) ? " or a 4 × 4 card" : ""}.`;
  return `
    <h1>Set up the music</h1>
    <p class="hint">You're the DJ. Players join on their own phones with the code you get next, or on printed cards.</p>

    <fieldset class="speakers">
      <legend class="label">Which songs?</legend>
      <div class="chip-row">
        ${SETS.map((t) => {
          const n = SONGS.filter((s) => s.set === t.id).length;
          return `<label class="chip-toggle"><input type="checkbox" name="set" value="${t.bit}" data-action="set" ${ui.sets & t.bit ? "checked" : ""}>
            <span>${icon(t.id ? "flag" : "globe")} ${t.label} <small>${n}</small></span></label>`;
        }).join("")}
      </div>
    </fieldset>

    <fieldset class="speakers">
      <legend class="label">Which decades?</legend>
      <div class="chip-row">
        ${DECADES.map((d) => {
          const n = SONGS.filter((s) => s.decade === d.id && (!ui.sets || inSets(s, ui.sets))).length;
          return `<label class="chip-toggle"><input type="checkbox" name="decade" value="${d.id}" data-action="decade" ${ui.mask & (1 << d.id) ? "checked" : ""}>
            <span>${d.label} <small>${n}</small></span></label>`;
        }).join("")}
      </div>
      <p class="field-error" role="alert">${esc(note)}</p>
      ${!note ? `<p class="helper">${count} songs in the mix.${count < need * 2 ? " A small mix, so games go fast." : ""}</p>` : ""}
    </fieldset>

    <fieldset class="seg">
      <legend class="label">Card size</legend>
      <div class="seg-row">
        ${[5, 4]
          .map(
            (k) => `<label class="seg-opt"><input type="radio" name="size" value="${k}" ${ui.size === k ? "checked" : ""} data-action="size">
              <span>${k} × ${k}</span></label>`
          )
          .join("")}
      </div>
      <p class="helper">${ui.size === 5 ? "24 songs and a free space in the middle. The classic." : "16 songs. Quicker games, good for small groups."}</p>
    </fieldset>

    <fieldset class="seg">
      <legend class="label">How long?</legend>
      <div class="seg-row">
        ${LENGTHS.map(
          (n, i) => `<label class="seg-opt"><input type="radio" name="len" value="${i}" ${ui.len === i ? "checked" : ""} data-action="len">
            <span>${Math.min(n, count) || n} songs</span></label>`
        ).join("")}
      </div>
      <p class="helper">About ${Math.min(LENGTHS[ui.len], count) || LENGTHS[ui.len]} minutes if you play a minute of each song. The full card comes near the end.</p>
    </fieldset>

    <fieldset class="seg">
      <legend class="label">How many prizes?</legend>
      <div class="seg-row">
        ${PRIZE_COUNTS.map((n, i) => {
          const off = ui.size === 4 && n === 5;
          return `<label class="seg-opt ${off ? "is-off" : ""}"><input type="radio" name="prizes" value="${i}" ${ui.prizes === i ? "checked" : ""} ${off ? "disabled" : ""} data-action="prizes">
            <span>${n}</span></label>`;
        }).join("")}
      </div>
      <p class="helper">Winners, in order: ${esc(prizeSteps({ size: ui.size, prizes: ui.prizes }))}. A line is a full row.</p>
    </fieldset>

    <div class="actions sticky-actions">
      <button class="btn btn-primary btn-block" data-action="create" ${note ? "disabled" : ""}>Get a game code ${icon("arrow-right")}</button>
    </div>`;
}

/* ----- Share the code ----- */

function renderShare() {
  const g = hostGame();
  return `
    <div class="share">
      <p class="pass-kicker">Everyone, open strangers table, pick Music Bingo, tap Join and type</p>
      <h1 class="code" aria-label="Game code ${esc(host.code.split("").join(" "))}">${esc(host.code)}</h1>
      <ul class="share-meta">
        <li>${icon("music-notes")} ${esc(mixLabel(g))}</li>
        <li>${icon("ticket")} ${g.size} × ${g.size} cards, ${host.order.length} songs</li>
        <li>${icon("trophy")} ${esc(prizeSteps(g))}</li>
      </ul>
      <p class="share-note">Each phone gets its own card with a number. Write down a winner's number when they shout Bingo, you check it here. "Save playlist" downloads this game's songs, in order, as a file that works offline.</p>
    </div>
    <div class="actions">
      <button class="btn btn-ink btn-block" data-action="go-call">${host.pos ? "Back to the music" : "Start the music"} ${icon("arrow-right")}</button>
      <div class="split">
        <button class="btn btn-ghost-dark" data-action="share-link">${icon("share-network")} Share link</button>
        <button class="btn btn-ghost-dark" data-action="go-print">${icon("printer")} Print cards</button>
      </div>
      <button class="btn btn-ghost-dark btn-block" data-action="save-playlist">${icon("music-notes")} Save playlist</button>
      <p class="share-status" role="status">${esc(ui.shareNote)}</p>
    </div>`;
}

/* ----- Calling the songs ----- */

function renderCall() {
  const song = current();
  const prize = prizesFor(hostGame())[host.prize];
  const left = host.order.length - host.pos;
  const played = called()
    .slice()
    .reverse()
    .map((id) => SONGS[id]);

  const now = song
    ? `<article class="now" aria-labelledby="now-title">
        <p class="now-num">Song ${host.pos}</p>
        <h1 id="now-title" class="now-title">${esc(song.title)}</h1>
        <p class="now-artist">${esc(song.artist)}</p>
        <p class="now-year">${song.year}</p>
      </article>
      <div class="play-links">
        <a class="btn btn-ghost btn-sm" href="${songUrl.spotify(song)}" target="_blank" rel="noopener">${icon("spotify-logo")} Spotify</a>
        <a class="btn btn-ghost btn-sm" href="${songUrl.youtube(song)}" target="_blank" rel="noopener">${icon("youtube-logo")} YouTube</a>
        <button class="btn btn-ghost btn-sm" type="button" data-action="copy" data-id="${song.id}">${icon("copy")} <span>Copy</span></button>
      </div>`
    : `<article class="now now-empty">
        <span class="now-icon">${icon("vinyl-record")}</span>
        <h1 class="now-title">Ready when you are</h1>
        <p class="now-artist">Tap the button and play the song out loud. Don't say the title!</p>
      </article>`;

  return `
    <div class="call-head">
      <span class="prize-pill">${icon("trophy")} Playing for ${prize.short}</span>
      <button class="btn btn-text btn-sm" data-action="go-share">Code ${esc(host.code)}</button>
    </div>
    <p class="prize-steps">${prizesFor(hostGame())
      .map((pz, i) => `<span class="${i < host.prize ? "is-done" : i === host.prize ? "is-now" : ""}">${esc(pz.label)}</span>`)
      .join("")}</p>

    ${now}

    <p class="tip">${icon("lightbulb")}<span>No speaker or Wi-Fi? Hum it or sing it with "la la la" instead of the words.</span></p>

    <div class="actions">
      ${
        left
          ? `<button class="btn btn-primary btn-block btn-lg" data-action="next">${icon("play")} ${song ? "Next song" : "Play the first song"}</button>`
          : `<p class="helper center">That's every song in this game.</p>`
      }
      ${host.pos ? `<button class="btn btn-ink btn-block" data-action="go-check">${icon("magnifying-glass")} Someone shouted Bingo</button>` : ""}
      <div class="split">
        ${host.pos ? `<button class="btn btn-text" data-action="undo">${icon("arrow-u-up-left")} Undo last song</button>` : ""}
        <button class="btn btn-text" data-action="end-game">End game</button>
      </div>
      <button class="btn btn-ghost btn-block" data-action="save-playlist">${icon("music-notes")} Save playlist</button>
    </div>

    ${
      played.length
        ? `<details class="played">
            <summary>Played so far <span>${played.length}</span></summary>
            <ol class="played-list" reversed>
              ${played
                .map(
                  (s) => `<li><div class="prow"><div><b>${esc(s.title)}</b> <span>${esc(s.artist)}, ${s.year}</span></div>
                    <button class="icon-btn copy-btn" type="button" data-action="copy" data-id="${s.id}" aria-label="Copy ${esc(s.title)} by ${esc(s.artist)}">${icon("copy")}</button></div></li>`
                )
                .join("")}
            </ol>
          </details>`
        : ""
    }`;
}

/* ----- Checking a card ----- */

function checkCard(no) {
  const g = hostGame();
  const cells = buildCard(g, no);
  const heard = new Set(called());
  const isMarked = (i) => cells[i] === null || heard.has(cells[i]);
  const p = progress(g.size, isMarked);
  const prize = prizesFor(g)[host.prize];
  return { no, cells, size: g.size, heard, p, prize, win: reaches(p, prize) };
}

function renderMiniCard(res) {
  const winning = new Set(res.p.done.flat());
  return `<div class="grid mini g${res.size}" role="list">
    ${res.cells
      .map((id, i) => {
        if (id === null) return `<div class="cell is-free is-on" role="listitem"><span class="c-title">Free</span></div>`;
        const s = SONGS[id];
        const on = res.heard.has(id);
        return `<div class="cell ${on ? "is-on" : ""} ${winning.has(i) && res.prize.lines ? "is-win" : ""} ${fit(tileTitle(s.title))}" role="listitem">
          <span class="c-title">${words(tileTitle(s.title))}</span>
          <span class="sr-only">${on ? ", played" : ", not played yet"}</span>
        </div>`;
      })
      .join("")}
  </div>`;
}

function renderCheck() {
  const prize = prizesFor(hostGame())[host.prize];
  const r = ui.checkResult;
  let result = "";
  if (r) {
    const missing = missingFor(r.p, prize);
    result = `
      <div class="verdict ${r.win ? "is-win" : "is-miss"}" role="status">
        <span class="verdict-icon">${icon(r.win ? "check-circle" : "x")}</span>
        <div>
          <strong>${r.win ? `Bingo! Card ${r.no} has ${prize.short}.` : `Not yet. Card ${r.no} is ${plural(missing, "song")} away.`}</strong>
          <p>${
            r.win
              ? "Every song on it has been played."
              : "Only songs you've played count. Maybe they marked one too early."
          }</p>
        </div>
      </div>
      ${renderMiniCard(r)}
      <p class="helper center">Highlighted songs have been played.</p>
      <div class="actions">
        ${
          r.win
            ? `<button class="btn btn-primary btn-block" data-action="confirm-win">${icon("trophy")} Card ${r.no} wins ${prize.short}</button>`
            : ""
        }
        <button class="btn ${r.win ? "btn-ghost" : "btn-ink"} btn-block" data-action="go-call">Back to the music</button>
      </div>`;
  }
  return `
    <h1>Who shouted?</h1>
    <p class="hint">Ask for their card number. It's at the top of their phone or printed card. Playing for ${prize.short}.</p>

    <form class="add-form" data-form="check" novalidate>
      <label class="label" for="check-no">Card number</label>
      <div class="add-row">
        <input class="input input-lg" id="check-no" name="no" inputmode="numeric" pattern="[0-9]*" maxlength="4"
          autocomplete="off" enterkeyhint="go" placeholder="e.g. 4817" value="${esc(ui.checkNo)}" aria-describedby="check-err">
        <button class="btn btn-ink add-btn" type="submit">Check</button>
      </div>
      <p class="field-error" id="check-err" role="alert"></p>
    </form>
    ${result}`;
}

/* ----- End ----- */

function renderEnd() {
  const list = prizesFor(hostGame());
  const top = host.winners.find((w) => !list[w.prize].lines);
  return `
    <div class="winner">
      <span class="winner-icon">${icon("confetti")}</span>
      <p class="kicker">${top ? "Full card" : "That's the game"}</p>
      <h1>${top ? `Card ${top.card} wins!` : "Thanks for playing"}</h1>
      <p class="winner-pts">${plural(host.pos, "song")} played.</p>
    </div>
    ${
      host.winners.length
        ? `<div class="learned">
            <h2>Winners</h2>
            <ul class="winners">
              ${host.winners
                .map((w) => `<li><span>${esc(list[w.prize].label)}</span><b>Card ${w.card}</b><small>after song ${w.at}</small></li>`)
                .join("")}
            </ul>
          </div>`
        : ""
    }
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="go-setup">Host another game ${icon("arrow-right")}</button>
      <button class="btn btn-ghost btn-block" data-action="go-intro">Done</button>
    </div>`;
}

/* ----- Printed cards ----- */

// Two layouts: two landscape A5 cards per A4 sheet (cut or fold), or one card per A4 shaped like a pandoro.
const PRINT_LAYOUTS = [
  { id: "a5", label: "2 per page", hint: "Two cards on each A4 sheet: cut or fold along the dotted line." },
  { id: "pandoro", label: "Pandoro", hint: "One big card per A4 sheet, the songs stacked like a pandoro, with sugar falling like snow." },
];
const PRINT_STYLES = [
  { id: "color", label: "Colour", hint: "For a colour printer." },
  { id: "mono", label: "Black & white", hint: "Crisp black on white. Prints sharp on any printer." },
];
// One colour each, on white squares. "Pandoro" is the holiday one.
const PALETTES = [
  { id: "navy", label: "Navy", dots: ["#16264a", "#f2c14e"] },
  { id: "ink", label: "Ink & yellow", dots: ["#16181b", "#ffc928"] },
  { id: "forest", label: "Forest", dots: ["#1e5b45", "#f2c14e"] },
  { id: "coral", label: "Coral", dots: ["#ff5a36", "#16181b"] },
  { id: "tint", label: "Soft coral", dots: ["#ff5a36", "#ffe7de"] },
  { id: "chess", label: "Cream", dots: ["#2a2d33", "#f4ead7"] },
  { id: "pandoro", label: "Pandoro", dots: ["#14234a", "#f0b84e", "#fff"] },
];
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.4 1.3 6.4L12 17l-5.6 3.2 1.3-6.4-4.8-4.4 6.4-.7z" fill="currentColor"/></svg>`;
const SCISSORS = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6 20 18M8.6 16.4 20 6"/></svg>`;

// Falling sugar: dots at fixed spots, the same on every card.
function snow(color, count, seed, maxMm = 0.55) {
  const rand = seeded(seed);
  return [...Array(count)]
    .map(() => {
      const r = (0.2 + rand() * maxMm).toFixed(2);
      return `radial-gradient(circle at ${(rand() * 100).toFixed(1)}% ${(rand() * 100).toFixed(1)}%, ${color} 0 ${r}mm, transparent ${(+r + 0.12).toFixed(2)}mm)`;
    })
    .join(",");
}

// A small pandoro: golden ridges with a cap of icing sugar.
function pandoroArt() {
  const n = 8, by = 112, ty = 26, bx0 = 6, bx1 = 94, tx0 = 33, tx1 = 67;
  const fills = ["#d4912c", "#f0b84e", "#e3a33c", "#f7cc6a", "#eab048", "#f7cc6a", "#e3a33c", "#c98426"];
  const X = (a, b, i) => a + ((b - a) * i) / n;
  let ridges = "";
  for (let i = 0; i < n; i++) {
    const b0 = X(bx0, bx1, i), b1 = X(bx0, bx1, i + 1), t0 = X(tx0, tx1, i), t1 = X(tx0, tx1, i + 1);
    const c = (b, t) => `${(t + (b - t) * 0.28).toFixed(1)} 66`;
    ridges += `<path d="M${b0.toFixed(1)} ${by} Q${c(b0, t0)} ${t0.toFixed(1)} ${ty} L${t1.toFixed(1)} ${ty} Q${c(b1, t1)} ${b1.toFixed(1)} ${by} L${((b0 + b1) / 2).toFixed(1)} ${by + 4} Z" fill="${fills[i]}"/>`;
  }
  return `<svg class="pandoro" viewBox="0 0 100 122" aria-hidden="true">
    <ellipse cx="50" cy="116" rx="49" ry="4.5" fill="#fff"/>${ridges}
    <path d="M27 34 C28 22 40 18 50 18 C60 18 72 22 73 34 C70 41 67 33 65 40 C63 47 60 38 58 43 C56 50 52 40 50 45 C48 51 45 39 43 44 C41 49 38 37 36 42 C33 46 28 41 27 34 Z" fill="#fff"/>
  </svg>`;
}

const howToWin = (g) => [
  "Hear a song on your card? Cross it out.",
  `Prizes, in order: ${esc(prizeSteps(g))}.`,
  "A line is a full row. Got it? Shout <b>Bingo!</b>",
];

function renderPrint() {
  const g = hostGame();
  const n = ui.printCount;
  const layout = PRINT_LAYOUTS.find((l) => l.id === ui.printLayout) || PRINT_LAYOUTS[0];
  const style = PRINT_STYLES.find((s) => s.id === ui.printStyle) || PRINT_STYLES[0];
  const seg = (name, items, current, action) =>
    `<div class="seg-row">${items
      .map(
        (s) => `<label class="seg-opt"><input type="radio" name="${name}" value="${s.id}" ${s.id === current ? "checked" : ""} data-action="${action}">
          <span>${s.label}</span></label>`
      )
      .join("")}</div>`;
  return `
    <h1>Print cards</h1>
    <p class="hint">For players without a phone. Printed cards are numbered from 1, and phone cards from 1000, so they never clash.</p>

    <form class="stack" data-form="print" novalidate>
      <fieldset class="seg">
        <legend class="label">Layout</legend>
        ${seg("playout", PRINT_LAYOUTS, layout.id, "print-layout")}
        <p class="helper">${layout.hint}</p>
      </fieldset>
      <fieldset class="seg">
        <legend class="label">Look</legend>
        ${seg("pstyle", PRINT_STYLES, style.id, "print-style")}
        <p class="helper">${style.hint}</p>
      </fieldset>
      ${
        style.id === "color" && layout.id === "a5"
          ? `<fieldset class="speakers">
        <legend class="label">Colours</legend>
        <div class="chip-row">
          ${PALETTES.map(
            (pl) => `<label class="chip-toggle"><input type="radio" name="palette" value="${pl.id}" data-action="print-palette" ${pl.id === palette() ? "checked" : ""}>
              <span><span class="pal-swatch" aria-hidden="true">${pl.dots.map((c) => `<i style="background:${c}"></i>`).join("")}</span>${pl.label}</span></label>`
          ).join("")}
        </div>
      </fieldset>`
          : ""
      }
      <div class="pc-preview" aria-hidden="true"><div class="pc-scale">${renderAnyCard(g, 1)}</div></div>
      <div class="field">
        <label class="label" for="print-n">How many cards?</label>
        <input class="input input-lg" id="print-n" name="n" type="number" inputmode="numeric" min="1" max="${PRINT_MAX}" value="${n}">
        <p class="helper">Print at 100% size, or pick "Save as PDF" to print later.</p>
        <p class="helper">Every card shows game code <b>${esc(g.code)}</b>. On the night, open "Host a game you printed" and type it, on any phone.</p>
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="submit">${icon("printer")} Print ${n === 1 ? "1 card" : `${n} cards`}</button>
      </div>
    </form>`;
}

const palette = () => (PALETTES.some((p) => p.id === ui.printPalette) ? ui.printPalette : PALETTES[0].id);
const printLayout = () => (ui.printLayout === "pandoro" ? "pandoro" : "a5");
const renderAnyCard = (g, no) => (printLayout() === "pandoro" ? renderPandoroCard(g, no, ui.printStyle) : renderPrintCard(g, no, ui.printStyle));

const tile = (s, cls = "", style = "") =>
  `<div class="pc-c ${cls}" ${style ? `style="${style}"` : ""}><span class="pc-t">${words(tileTitle(s.title))}</span><span class="pc-a">${esc(s.artist)}</span></div>`;

function renderPrintCard(g, no, style) {
  const cells = buildCard(g, no);
  const k = g.size;
  const pal = style === "color" ? palette() : "";
  const holiday = pal === "pandoro";
  const side = holiday
    ? `<p class="pc-tag">Capodanno 2027</p>
      <p class="pc-brand"><span>Music</span><span>Bingo</span></p>
      <div class="hd-row"><div class="pc-no"><small>Card</small><b>${no}</b></div><div class="hd-code"><small>Game</small><b>${esc(g.code)}</b></div></div>
      <div class="hd-scene" style="background-image:${snow("#fff", 38, 5, 0.6)}">${pandoroArt()}</div>`
    : `<p class="pc-brand"><span>Music</span><span>Bingo</span></p>
      <div class="pc-no"><small>Card</small><b>${no}</b></div>
      <dl class="pc-meta">
        <div><dt>Game</dt><dd>${esc(g.code)}</dd></div>
        <div><dt>Songs</dt><dd>${esc(setLabel(g.sets))}<br>${esc(decadeLabel(g.mask))}</dd></div>
      </dl>
      <span class="pc-fill" aria-hidden="true"></span>`;
  return `<section class="pc pc-${style} ${pal ? `pal-${pal}` : ""} g${k}" ${holiday ? `style="background-image:${snow("#d5dcea", 70, 11, 0.5)}"` : ""}>
    <aside class="pc-side">
      ${side}
      <ol class="pc-how">${howToWin(g).map((h) => `<li>${h}</li>`).join("")}</ol>
      ${holiday ? "" : `<span class="pc-disc" aria-hidden="true"><i></i></span>`}
    </aside>
    <div class="pc-grid">
      ${cells
        .map((id, i) => {
          if (id === null) return `<div class="pc-c pc-free"><span class="pc-star">${STAR}</span><b>Free</b></div>`;
          const tone = ((i % k) + Math.floor(i / k)) % k;
          return tile(SONGS[id], `t${tone} ${((i % k) + Math.floor(i / k)) % 2 ? "ch" : ""}`);
        })
        .join("")}
    </div>
  </section>`;
}

// One card per A4, the grid drawn as a round pandoro: each row is a tier that curves around the cake,
// each column a golden ridge. Units are millimetres on the 210 × 297 page.
// Any point on the cake is (u, v): u from -1 (left edge) to 1 (right edge), v from 0 (top) to 1 (bottom).
const PD = { cx: 105, top: 74, height: 166, topHalf: 54, botHalf: 94, sag: 6 };
const pdHalf = (v) => PD.topHalf + (PD.botHalf - PD.topHalf) * Math.sin((v * Math.PI) / 2) ** 0.9;
const pdPoint = (u, v) => [PD.cx + u * pdHalf(v), PD.top + v * PD.height + PD.sag * (1 - u * u)];

function renderPandoroCard(g, no, style) {
  const cells = buildCard(g, no);
  const k = g.size;
  const mono = style === "mono";
  const f = (n) => n.toFixed(2);
  const pt = (u, v) => pdPoint(u, v).map(f).join(" ");
  const U = (c) => -1 + (2 * c) / k;
  const steps = 10;
  const along = (u0, u1, v) => [...Array(steps + 1)].map((_, s) => pt(u0 + ((u1 - u0) * s) / steps, v));
  const down = (u, v0, v1) => [...Array(steps + 1)].map((_, s) => pt(u, v0 + ((v1 - v0) * s) / steps));
  const gold = ["#f6cf73", "#ecb94f"];
  const lineCol = mono ? "#000" : "#c98a2c";

  let shapes = "";
  let tiles = "";
  for (let r = 0; r < k; r++) {
    const v0 = r / k;
    const v1 = (r + 1) / k;
    for (let c = 0; c < k; c++) {
      const i = r * k + c;
      const free = cells[i] === null;
      const fill = mono ? (free ? "#000" : "#fff") : free ? "#fff" : gold[c % 2];
      const ring = [...along(U(c), U(c + 1), v0), ...down(U(c + 1), v0, v1), ...along(U(c + 1), U(c), v1), ...down(U(c), v1, v0)];
      shapes += `<path d="M${ring.join(" L")} Z" fill="${fill}"/>`;
      // Text box: centred on the tile, as wide as the tile at its middle, a little inset.
      const vm = (v0 + v1) / 2;
      const [xl] = pdPoint(U(c), vm);
      const [xr] = pdPoint(U(c + 1), vm);
      const [xm, ym] = pdPoint((U(c) + U(c + 1)) / 2, vm);
      const w = xr - xl - 3;
      const ht = (PD.height / k) * (r === 0 ? 0.74 : 0.9);
      const top = ym - ht / 2 + (r === 0 ? 3 : 0);
      const pos = `left:${f(xm - w / 2)}mm;top:${f(top)}mm;width:${f(w)}mm;height:${f(ht)}mm`;
      tiles += free
        ? `<div class="pc-c pc-free pd-c" style="${pos}"><span class="pc-star">${STAR}</span><b>Free</b></div>`
        : tile(SONGS[cells[i]], `pd-c pd-r${r}`, pos);
    }
  }

  // Lines: ridges top to bottom, tiers around the cake.
  let lines = "";
  for (let c = 1; c < k; c++) lines += `<path d="M${down(U(c), 0, 1).join(" L")}" fill="none"/>`;
  for (let r = 1; r < k; r++) lines += `<path d="M${along(-1, 1, r / k).join(" L")}" fill="none"/>`;
  const outline = [...along(-1, 1, 0), ...down(1, 0, 1), ...along(1, -1, 1), ...down(-1, 1, 0)];

  // Round feet under each ridge.
  let feet = "";
  for (let c = 0; c < k; c++) {
    const [x0, y0] = pdPoint(U(c), 1);
    const [x1, y1] = pdPoint(U(c + 1), 1);
    feet += `<path d="M${f(x0)} ${f(y0)} C${f(x0 + 2)} ${f(y0 + 9)} ${f(x1 - 2)} ${f(y1 + 9)} ${f(x1)} ${f(y1)} Z" fill="${mono ? "#fff" : gold[c % 2]}" stroke="${lineCol}" stroke-width="0.35"/>`;
  }

  // Icing sugar: a round dome on top with soft drips over the first tier.
  const [lx, ly] = pdPoint(-1.06, 0);
  const [rx, ry] = pdPoint(1.06, 0);
  const drips = [...Array(41)].map((_, s) => {
    const u = 1.06 - (2.12 * s) / 40;
    const [x, y] = pdPoint(u, 0);
    return `${f(x)} ${f(y + 1.5 + 5 * Math.abs(Math.sin(u * Math.PI * 2.5)))}`;
  });
  const sugar = `<path d="M${f(lx)} ${f(ly)} C${f(lx + 4)} ${f(ly - 24)} ${f(rx - 4)} ${f(ry - 24)} ${f(rx)} ${f(ry)} L${drips.join(" L")} Z"
    fill="#fff" stroke="${mono ? "#000" : "#e3d6bd"}" stroke-width="0.45" stroke-linejoin="round"/>`;

  // Soft shading at the sides, so the cake looks round.
  const shade = mono
    ? ""
    : `<defs><linearGradient id="pd-shade" x1="0" x2="1"><stop offset="0" stop-color="#8a5a10" stop-opacity=".28"/><stop offset=".22" stop-color="#8a5a10" stop-opacity="0"/>
        <stop offset=".72" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#8a5a10" stop-opacity=".3"/></linearGradient></defs>
      <path d="M${outline.join(" L")} Z" fill="url(#pd-shade)"/>`;
  const [, baseY] = pdPoint(0, 1);

  return `<section class="pd pd-${style} g${k}" style="background-image:${snow(mono ? "#b9b9b9" : "#cdd6e6", 110, 23, 0.6)}">
    <svg class="pd-art" viewBox="0 0 210 297" aria-hidden="true">
      <ellipse cx="105" cy="${f(baseY + 3)}" rx="101" ry="9" fill="#fff" stroke="${mono ? "#000" : "#d9dde6"}" stroke-width="0.45"/>
      ${feet}${shapes}${shade}
      <g stroke="${lineCol}" stroke-width="${mono ? 0.35 : 0.3}" fill="none">${lines}<path d="M${outline.join(" L")} Z"/></g>
      ${sugar}
    </svg>
    <header class="pd-head">
      <div><p class="pd-tag">Capodanno 2027</p><p class="pd-brand">Music Bingo</p></div>
      <div class="pd-no"><small>Card</small><b>${no}</b></div>
    </header>
    ${tiles}
    <footer class="pd-foot">
      <ol class="pc-how">${howToWin(g).map((x) => `<li>${x}</li>`).join("")}</ol>
      <dl class="pd-meta"><div><dt>Game</dt><dd>${esc(g.code)}</dd></div><div><dt>Songs</dt><dd>${esc(setLabel(g.sets))}, ${esc(decadeLabel(g.mask))}</dd></div></dl>
    </footer>
  </section>`;
}

// Same idea as fitTitles(), for printed squares: shrink the title until its widest word fits
// and title plus artist fit in the square. Sizes are in CSS px (1pt = 1.333px).
function fitPrint(scope) {
  for (const c of scope.querySelectorAll(".pc-c:not(.pc-free)")) {
    const t = c.querySelector(".pc-t");
    const a = c.querySelector(".pc-a");
    t.style.fontSize = a.style.fontSize = "";
    t.classList.remove("can-break");
    const cs = getComputedStyle(c);
    const room = c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    let size = parseFloat(getComputedStyle(t).fontSize);
    const min = size * 0.6;
    let widest = 0;
    t.querySelectorAll(".w").forEach((w) => (widest = Math.max(widest, w.getBoundingClientRect().width)));
    if (widest > room) {
      const fit = (size * room) / widest - 0.3;
      if (fit < min) t.classList.add("can-break");
      size = Math.max(min, fit);
      t.style.fontSize = `${size}px`;
    }
    const over = () => c.scrollHeight > c.clientHeight + 0.5;
    while (over() && size > min) {
      size = Math.max(min, size - 0.4);
      t.style.fontSize = `${size}px`;
    }
    let as = parseFloat(getComputedStyle(a).fontSize);
    while (over() && as > 7) {
      as -= 0.4;
      a.style.fontSize = `${as}px`;
    }
  }
}

// The preview is the real card at full size, scaled down to the screen.
function scalePreview() {
  const box = root.querySelector(".pc-preview");
  if (!box) return;
  const inner = box.querySelector(".pc-scale");
  const k = box.clientWidth / inner.offsetWidth;
  inner.style.transform = `scale(${k})`;
  box.style.height = `${inner.offsetHeight * k}px`;
}

function printPreview() {
  if (!root.querySelector(".pc-preview")) return;
  scalePreview();
  fitPrint(root);
}

async function printCards(n) {
  const g = hostGame();
  const style = ui.printStyle;
  const sheets = [];
  if (printLayout() === "pandoro") {
    for (let no = 1; no <= n; no++) sheets.push(`<div class="psheet">${renderPandoroCard(g, no, style)}</div>`);
  } else {
    for (let no = 1; no <= n; no += 2) {
      sheets.push(`<div class="psheet">
      ${renderPrintCard(g, no, style)}
      <div class="pcut">${SCISSORS}</div>
      ${no + 1 <= n ? renderPrintCard(g, no + 1, style) : `<section class="pc pc-empty"></section>`}
    </div>`);
    }
  }
  printRoot.innerHTML = sheets.join("");
  // Measure only once the card fonts are in, or the squares get sized for a stand-in font.
  if (document.fonts) {
    void printRoot.offsetHeight;
    await Promise.all(["750 12px Bricolage", "800 12px Bricolage", "500 12px Figtree", "600 12px Figtree"].map((f) => document.fonts.load(f).catch(() => {})));
    await document.fonts.ready;
  }
  fitPrint(printRoot);
  window.print();
}

/* ----- Saved playlist: one offline HTML file with the game's songs, ticks and a card checker ----- */

function playlistHtml() {
  const g = hostGame();
  const deck = deckFor(g);
  const at = new Map(deck.map((s, i) => [s.id, i]));
  const data = {
    code: g.code,
    size: g.size,
    mix: mixLabel(g),
    prizes: prizesFor(g).map((p) => ({ lines: p.lines, label: p.label })),
    deck: deck.map((s) => [s.title, s.artist, s.year]),
    order: host.order.map((id) => at.get(id)),
    played: host.pos,
  };
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const fns = [hashStr, seeded, shuffle].map((f) => f.toString()).join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Music Bingo playlist, game ${esc(g.code)}</title>
<style>
:root{color-scheme:light;--ink:#16181b;--muted:#5f646d;--line:#d6d8d2;--bg:#f1f2ef;--card:#fbfbf9;--accent:#ff5a36}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 16px 64px}
h1{font-size:30px;line-height:1.1;margin:0 0 6px;letter-spacing:-.02em}
h2{font-size:20px;margin:28px 0 10px}
.meta{color:var(--muted);margin:0}
.steps{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 0;padding:0;list-style:none}
.steps li{padding:3px 10px;border-radius:99px;box-shadow:inset 0 0 0 1.5px var(--line);font-size:14px;font-weight:600}
.box{background:var(--card);border-radius:18px;padding:16px;box-shadow:0 1px 0 rgb(0 0 0/.04),0 10px 26px -18px rgb(0 0 0/.3)}
ol.songs{list-style:none;margin:0;padding:0}
.songs li{display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid var(--line)}
.songs li:last-child{border-bottom:0}
.songs input{width:24px;height:24px;flex:none;accent-color:var(--ink)}
.n{width:28px;flex:none;color:var(--muted);font-size:14px;text-align:right}
.what{flex:1;min-width:0}
.what b{display:block}
.what span{color:var(--muted);font-size:14px}
li.done .what b{text-decoration:line-through;color:var(--muted)}
.acts{display:flex;gap:4px;flex:none}
.acts a,.acts button{border:0;border-radius:99px;padding:6px 10px;background:#e6e7e2;color:var(--ink);font:600 13px system-ui,sans-serif;text-decoration:none;cursor:pointer}
.acts button.ok{background:#2f9e62;color:#fff}
form{display:flex;gap:8px}
input[type=number]{flex:1;min-width:0;padding:10px 12px;border:1.5px solid var(--line);border-radius:12px;font-size:18px}
form button{border:0;border-radius:12px;padding:0 18px;background:var(--ink);color:#fff;font-weight:700;font-size:16px;cursor:pointer}
.verdict{margin:14px 0 10px;font-weight:700;font-size:18px}
.grid{display:grid;gap:4px}
.cell{aspect-ratio:1;display:grid;place-items:center;padding:4px;border-radius:8px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--line);font-size:12px;line-height:1.15;text-align:center;overflow:hidden}
.cell.on{background:var(--ink);color:#fff;box-shadow:none}
.cell.row{background:var(--accent);color:var(--ink)}
.note{color:var(--muted);font-size:14px}
button.reset{margin-top:12px;border:0;background:none;color:var(--muted);text-decoration:underline;cursor:pointer;font-size:14px}
</style>
</head>
<body>
<main>
  <h1>Music Bingo, game <span id="code"></span></h1>
  <p class="meta" id="mix"></p>
  <ul class="steps" id="steps"></ul>
  <p class="note">This file works offline. Tick each song when you play it: your ticks are saved in this browser. Cards are checked against the ticked songs.</p>

  <h2>Check a card</h2>
  <div class="box">
    <form id="check"><input type="number" id="no" min="1" max="9999" placeholder="Card number" aria-label="Card number"><button>Check</button></form>
    <div id="result"></div>
  </div>

  <h2>Songs, in order</h2>
  <div class="box"><ol class="songs" id="songs"></ol><button class="reset" id="reset">Untick all</button></div>
</main>
<script>
const D = ${json};
${fns}
const KEY = "mb.playlist." + D.code;
let played = new Set();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(s)) played = new Set(s); else D.order.slice(0, D.played).forEach((i) => played.add(i)); } catch { D.order.slice(0, D.played).forEach((i) => played.add(i)); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...played])); } catch {} };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const q = (s) => encodeURIComponent(s[0] + " " + s[1]);
document.getElementById("code").textContent = D.code;
document.getElementById("mix").textContent = D.mix + ". " + D.size + " × " + D.size + " cards. A line is a full row.";
document.getElementById("steps").innerHTML = D.prizes.map((p) => "<li>" + esc(p.label) + "</li>").join("");

function drawSongs() {
  document.getElementById("songs").innerHTML = D.order.map((i, n) => {
    const s = D.deck[i];
    return '<li class="' + (played.has(i) ? "done" : "") + '"><span class="n">' + (n + 1) + '</span><input type="checkbox" data-i="' + i + '" ' + (played.has(i) ? "checked" : "") + ' aria-label="Played: ' + esc(s[0]) + '">' +
      '<div class="what"><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + ", " + s[2] + '</span></div>' +
      '<div class="acts"><button type="button" data-copy="' + i + '">Copy</button><a href="https://music.youtube.com/search?q=' + q(s) + '" target="_blank" rel="noopener">YouTube</a></div></li>';
  }).join("");
}

function buildCard(no) {
  const rand = seeded(hashStr(D.code + ":" + no));
  const need = D.size * D.size - (D.size === 5 ? 1 : 0);
  const ids = shuffle(D.deck.map((_, i) => i), rand).slice(0, need);
  if (D.size === 5) ids.splice(12, 0, null);
  return ids;
}

function check(no) {
  const cells = buildCard(no);
  const on = (k) => cells[k] === null || played.has(cells[k]);
  const rows = [...Array(D.size)].map((_, r) => [...Array(D.size)].map((_, c) => r * D.size + c));
  const done = rows.filter((row) => row.every(on));
  const full = cells.every((_, k) => on(k));
  const reached = D.prizes.filter((p) => (p.lines ? done.length >= p.lines || full : full)).map((p) => p.label);
  const inRow = new Set(done.flat());
  const missing = cells.filter((_, k) => !on(k)).length;
  document.getElementById("result").innerHTML =
    '<p class="verdict">Card ' + no + ": " + (reached.length ? "has " + reached.join(", ").toLowerCase() : "no prize yet") + (full ? "" : " (" + missing + " songs to full card)") + ".</p>" +
    '<div class="grid" style="grid-template-columns:repeat(' + D.size + ',1fr)">' + cells.map((id, k) =>
      '<div class="cell ' + (inRow.has(k) ? "row" : on(k) ? "on" : "") + '">' + (id === null ? "Free" : esc(D.deck[id][0])) + "</div>").join("") + "</div>" +
    '<p class="note">Dark: played. Orange: a full row.</p>';
}

document.getElementById("songs").addEventListener("change", (e) => {
  const i = Number(e.target.dataset.i);
  if (e.target.checked) played.add(i); else played.delete(i);
  save();
  e.target.closest("li").classList.toggle("done", e.target.checked);
  const no = Number(document.getElementById("no").value);
  if (no) check(no);
});
document.getElementById("songs").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-copy]");
  if (!b) return;
  const s = D.deck[Number(b.dataset.copy)];
  const text = s[0] + " - " + s[1];
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select();
    try { ok = document.execCommand("copy"); } catch {} t.remove();
  }
  b.textContent = ok ? "Copied" : "Can't copy"; b.classList.toggle("ok", ok);
  setTimeout(() => { b.textContent = "Copy"; b.classList.remove("ok"); }, 1500);
});
document.getElementById("check").addEventListener("submit", (e) => {
  e.preventDefault();
  const no = Math.round(Number(document.getElementById("no").value));
  if (no >= 1 && no <= 9999) check(no);
});
document.getElementById("reset").addEventListener("click", () => {
  if (!played.size) return;
  played = new Set(); save(); drawSongs();
});
drawSongs();
</script>
</body>
</html>`;
}

function savePlaylist() {
  const blob = new Blob([playlistHtml()], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `music-bingo-${host.code}.html`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ----- Join ----- */

function renderJoin() {
  return `
    <h1>Join a game</h1>
    <p class="hint">Type the code on the host's phone. You'll get your own card.</p>
    <form class="stack" data-form="join" novalidate>
      <div class="field">
        <label class="label" for="join-code">Game code</label>
        <input class="input code-input" id="join-code" name="code" maxlength="5" autocomplete="off" autocorrect="off"
          autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="K7QXM"
          value="${esc(ui.joinCode)}" aria-describedby="join-err" ${ui.joinError ? 'aria-invalid="true"' : ""}>
        <p class="field-error" id="join-err" role="alert">${esc(ui.joinError)}</p>
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="submit">Get my card ${icon("arrow-right")}</button>
      </div>
    </form>`;
}

/* ----- Player card ----- */

function renderCard() {
  const g = decodeCode(card.code);
  const cells = buildCard(g, card.no);
  const marks = new Set(card.marks);
  const isMarked = (i) => cells[i] === null || marks.has(i);
  const p = progress(g.size, isMarked);
  const winning = new Set(p.done.flat());

  let banner = `<p class="card-hint">Tap a song when you hear it.${g.size === 5 ? " The middle one is free." : ""}<br>Prizes: ${esc(prizeSteps(g))}. A line is a full row.</p>`;
  if (p.full) {
    banner = `<div class="bingo" role="status"><strong>Full card! Shout BINGO!</strong><p>Tell the host: card ${card.no}.</p></div>`;
  } else if (p.done.length) {
    banner = `<div class="bingo" role="status"><strong>${p.done.length > 1 ? `${p.done.length} lines!` : "That's a line!"} Shout BINGO if that's the prize now.</strong><p>Tell the host: card ${card.no}.</p></div>`;
  }

  return `
    <h1 class="sr-only">Your bingo card, number ${card.no}</h1>
    <div class="card-head">
      <div class="card-no"><small>Card</small><b>${card.no}</b></div>
      <div class="card-meta"><span>Game ${esc(card.code)}</span><span>${esc(mixLabel(g))}</span></div>
    </div>

    <div class="grid g${g.size} ${p.full ? "is-full" : ""}">
      ${cells
        .map((id, i) => {
          if (id === null) {
            return `<div class="cell is-free is-on"><span class="c-title">${icon("music-notes")}Free</span></div>`;
          }
          const s = SONGS[id];
          const on = marks.has(i);
          return `<button class="cell ${on ? "is-on" : ""} ${winning.has(i) ? "is-win" : ""} ${fit(tileTitle(s.title))}" type="button"
            data-action="mark" data-i="${i}" aria-pressed="${on}">
            <span class="c-title">${words(tileTitle(s.title))}</span><span class="c-artist">${esc(s.artist)}</span>
          </button>`;
        })
        .join("")}
    </div>

    <div aria-live="polite">${banner}</div>

    <div class="actions">
      <div class="split">
        ${card.marks.length ? `<button class="btn btn-text" data-action="clear-marks">Clear my marks</button>` : ""}
        <button class="btn btn-text" data-action="swap-card">Get a different card</button>
      </div>
    </div>`;
}

/* ---------- Clipboard (with a fallback for older phones and non-https pages) ---------- */

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {}
  ta.remove();
  return ok;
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

const go = (v, opts) => {
  view = v;
  render(opts);
};

const actions = {
  "go-intro": () => go("intro"),
  "go-setup": () => go("setup"),
  "save-playlist": () => savePlaylist(),
  "go-reopen": () => {
    ui.reopenError = "";
    go("reopen", { focus: "#reopen-code" });
  },
  "go-join": () => {
    ui.joinError = "";
    go("join", { focus: "#join-code" });
  },
  "go-card": () => go("card"),
  "go-share": () => {
    ui.shareNote = "";
    go("share");
  },
  "go-call": () => go(host.done ? "end" : "call"),
  "go-check": () => {
    ui.checkNo = "";
    ui.checkResult = null;
    go("check", { focus: "#check-no" });
  },
  "go-print": () => go("print"),
  decade: (el) => {
    const bit = 1 << Number(el.value);
    ui.mask = el.checked ? ui.mask | bit : ui.mask & ~bit;
    render({ focus: `input[name="decade"][value="${el.value}"]` });
  },
  set: (el) => {
    const bit = Number(el.value);
    ui.sets = el.checked ? ui.sets | bit : ui.sets & ~bit;
    render({ focus: `input[name="set"][value="${el.value}"]` });
  },
  copy: async (el) => {
    const s = SONGS[Number(el.dataset.id)];
    const ok = await copyText(`${s.title} - ${s.artist}`);
    const label = el.querySelector("span");
    const before = el.innerHTML;
    el.innerHTML = label ? `${icon(ok ? "check" : "x")} <span>${ok ? "Copied" : "Can't copy"}</span>` : icon(ok ? "check" : "x");
    el.classList.toggle("is-copied", ok);
    clearTimeout(el._t);
    el._t = setTimeout(() => {
      el.innerHTML = before;
      el.classList.remove("is-copied");
    }, 1600);
  },
  "print-style": (el) => {
    ui.printStyle = el.value === "mono" ? "mono" : "color";
    store.set("st.mb.pstyle.v1", ui.printStyle);
    render({ focus: `input[name="pstyle"][value="${ui.printStyle}"]`, keepScroll: true });
  },
  "print-layout": (el) => {
    ui.printLayout = el.value === "pandoro" ? "pandoro" : "a5";
    store.set("st.mb.playout.v1", ui.printLayout);
    render({ focus: `input[name="playout"][value="${ui.printLayout}"]`, keepScroll: true });
  },
  "print-palette": (el) => {
    ui.printPalette = el.value;
    store.set("st.mb.palette.v1", palette());
    render({ focus: `input[name="palette"][value="${palette()}"]`, keepScroll: true });
  },
  len: (el) => {
    ui.len = Number(el.value);
    render({ focus: `input[name="len"][value="${ui.len}"]`, keepScroll: true });
  },
  prizes: (el) => {
    ui.prizes = Number(el.value);
    render({ focus: `input[name="prizes"][value="${ui.prizes}"]`, keepScroll: true });
  },
  size: (el) => {
    ui.size = Number(el.value);
    if (ui.size === 4 && PRIZE_COUNTS[ui.prizes] === 5) ui.prizes = 2;
    render({ focus: `input[name="size"][value="${ui.size}"]` });
  },
  create: async () => {
    if (!ui.mask || !ui.sets || poolFor({ mask: ui.mask, sets: ui.sets }).length < songsNeeded(ui.size)) return;
    if (host && !host.done && host.pos > 0) {
      const ok = await confirmBox({
        title: "Start a new game?",
        body: `Game ${host.code} is still going. To come back to it later, use "Host a game you printed" with code ${host.code}.`,
        ok: "Start new game",
      });
      if (!ok) return;
    }
    newHost({ mask: ui.mask, sets: ui.sets, size: ui.size, len: ui.len, prizes: ui.prizes });
    ui.shareNote = "";
    go("share");
  },
  "share-link": async () => {
    const url = joinUrl(host.code);
    const text = `Join my Music Bingo game. Code: ${host.code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Music Bingo", text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      ui.shareNote = "Link copied. Paste it in your group chat.";
    } catch (err) {
      if (err && err.name === "AbortError") return;
      ui.shareNote = `Couldn't share. Players can type the code: ${host.code}`;
    }
    render({ focus: '[data-action="share-link"]' });
  },
  next: () => {
    if (host.pos >= host.order.length) return;
    host.pos++;
    saveHost();
    if (navigator.vibrate) navigator.vibrate(20);
    render();
  },
  undo: async () => {
    const song = current();
    const ok = await confirmBox({
      title: "Undo the last song?",
      body: `"${song.title}" goes back in the pile and can come up again later.`,
      ok: "Undo",
    });
    if (!ok) return;
    // Put it back at a random spot in the songs still to come.
    const id = host.order.splice(host.pos - 1, 1)[0];
    host.pos--;
    const rest = host.order.length - host.pos;
    host.order.splice(host.pos + 1 + Math.floor(Math.random() * rest), 0, id);
    saveHost();
    render();
  },
  "confirm-win": () => {
    const r = ui.checkResult;
    host.winners.push({ prize: host.prize, card: r.no, at: host.pos });
    host.prize++;
    if (host.prize >= prizesFor(hostGame()).length) host.done = true;
    saveHost();
    if (navigator.vibrate) navigator.vibrate([30, 60, 30]);
    go(host.done ? "end" : "call");
  },
  "end-game": async () => {
    const ok = await confirmBox({
      title: "End the game?",
      body: "You'll see the winners so far. Players' cards stop counting.",
      ok: "End game",
      cancel: "Keep playing",
    });
    if (!ok) return;
    host.done = true;
    saveHost();
    go("end");
  },
  mark: (el) => {
    const i = Number(el.dataset.i);
    const at = card.marks.indexOf(i);
    if (at >= 0) card.marks.splice(at, 1);
    else card.marks.push(i);
    saveCard();

    const g = decodeCode(card.code);
    const cells = buildCard(g, card.no);
    const marks = new Set(card.marks);
    const p = progress(g.size, (k) => cells[k] === null || marks.has(k));
    const wins = p.full ? 99 : p.done.length;
    if (wins > ui.cardWins && navigator.vibrate) navigator.vibrate([40, 50, 40]);
    ui.cardWins = wins;
    render({ focus: `[data-action="mark"][data-i="${i}"]`, keepScroll: true });
  },
  "swap-card": async () => {
    const ok = await confirmBox({
      title: "Get a different card?",
      body: `You'll get new songs and a new number. Card ${card.no} and its marks are gone. Handy if someone has the same number as you.`,
      ok: "New card",
    });
    if (!ok) return;
    joinGame(decodeCode(card.code));
    render();
  },
  "clear-marks": async () => {
    const ok = await confirmBox({
      title: "Clear your marks?",
      body: "Every song you've ticked on this card is unmarked. Use it if you joined a new round with the same code.",
      ok: "Clear marks",
    });
    if (!ok) return;
    card.marks = [];
    ui.cardWins = 0;
    saveCard();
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
  const el = e.target;
  if (el.matches("input[data-action]")) actions[el.dataset.action]?.(el);
});

root.addEventListener("input", (e) => {
  if (e.target.id === "print-n") {
    const n = Math.round(Number(e.target.value));
    const btn = e.target.form?.querySelector('button[type="submit"]');
    if (btn && n >= 1 && n <= PRINT_MAX) btn.innerHTML = `${icon("printer")} Print ${n === 1 ? "1 card" : `${n} cards`}`;
  }
  if (e.target.id === "reopen-code") {
    const el = e.target;
    const clean = el.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LEN);
    if (clean !== el.value) el.value = clean;
    ui.reopenCode = clean;
  }
  if (e.target.id === "join-code") {
    const el = e.target;
    const clean = el.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LEN);
    if (clean !== el.value) el.value = clean;
    ui.joinCode = clean;
  }
});

/* ---------- Forms ---------- */

root.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const type = form.dataset.form;

  if (type === "join") {
    const g = decodeCode(form.code.value);
    ui.joinCode = form.code.value;
    if (g.error) {
      ui.joinError = g.error;
      render({ focus: "#join-code" });
      return;
    }
    if (card && card.code === g.code) {
      ui.joinError = "";
      go("card");
      return;
    }
    if (card && card.marks.length) {
      const ok = await confirmBox({
        title: "Swap to a new card?",
        body: `You're holding card ${card.no} for game ${card.code}. Joining game ${g.code} replaces it.`,
        ok: "Join new game",
      });
      if (!ok) return;
    }
    ui.joinError = "";
    joinGame(g);
    go("card");
    return;
  }

  if (type === "reopen") {
    const g = decodeCode(form.code.value);
    ui.reopenCode = form.code.value;
    if (g.error) {
      ui.reopenError = g.error;
      render({ focus: "#reopen-code" });
      return;
    }
    ui.reopenError = "";
    if (host && host.code === g.code && !host.done) {
      go(host.pos ? "call" : "share");
      return;
    }
    if (host && !host.done && host.pos > 0) {
      const ok = await confirmBox({
        title: `Switch to game ${g.code}?`,
        body: `Game ${host.code} is still going. You can come back to it later with its code.`,
        ok: "Switch game",
      });
      if (!ok) return;
    }
    newHost(g);
    ui.shareNote = "";
    go("share");
    return;
  }

  if (type === "check") {
    const raw = form.no.value.trim();
    const no = Number(raw);
    ui.checkNo = raw;
    if (!raw || !Number.isInteger(no) || no < 1 || no > 9999) {
      const err = document.getElementById("check-err");
      err.textContent = "Card numbers go from 1 to 9999.";
      form.no.setAttribute("aria-invalid", "true");
      form.no.focus();
      return;
    }
    ui.checkResult = checkCard(no);
    render({ focus: ".verdict", keepScroll: true });
    root.querySelector(".verdict")?.setAttribute("tabindex", "-1");
    root.querySelector(".verdict")?.focus();
    return;
  }

  if (type === "print") {
    const n = Math.round(Number(form.n.value));
    ui.printCount = Math.min(PRINT_MAX, Math.max(1, Number.isFinite(n) ? n : 10));
    form.n.value = ui.printCount;
    printCards(ui.printCount);
  }
});

/* ---------- Boot ---------- */

// A shared link (…/music-bingo/#K7QX) opens straight on the join screen.
function fromHash() {
  const code = decodeURIComponent(location.hash.slice(1));
  if (!code) return false;
  history.replaceState(null, "", location.pathname + location.search);
  if (card && card.code === code.toUpperCase()) {
    view = "card";
  } else {
    ui.joinCode = code.toUpperCase().slice(0, CODE_LEN);
    ui.joinError = "";
    view = "join";
  }
  return true;
}

if (fromHash()) render({ focus: view === "join" ? "#join-code" : undefined });
else render();
window.addEventListener("hashchange", () => fromHash() && render());

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("../../sw.js").catch(() => {});
  });
}
})();
