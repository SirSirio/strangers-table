(() => {
const { icon } = window.STIcons;
const { DATA_VERSION, DECADES, SETS, SONGS } = window.MB_DATA;
const FESTIVE = window.MB_FESTIVE;
const VIDEOS = window.MB_VIDEOS || {}; // "title|artist": YouTube video id

const KEY_HOST = "st.mb.host.v1";
const KEY_CARD = "st.mb.card.v1";
const KEY_SHARED = "st.mb.shared.v1"; // set once a song was shared to a music app: the helper line can go
const KEY_MADE = "st.mb.made.v1"; // codes of the last games made here, so a second game is never the same one

const ALPHA = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0, 1, I or O: easy to read out loud
// How many songs one game uses, and how many prizes it has. Both are part of the game code.
// Only add at the end: a code stores the place in this list. 60 songs is retired (too long), but old codes still open.
const LENGTHS = [30, 45, 60, 20];
const LENGTHS_OFFERED = [3, 0, 1];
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
   6 characters = 30 bits: decades (4), card size (1), song list version (3), song sets (2:
   international, Italian), game length (2), prizes (2), split (6), part (1), seed (9).
   Split and part decide which songs are played: a game 2 has the same split as its game 1 and the other part.
   Everything a phone needs to rebuild any card is inside the code, so it works offline.
   Codes of 5 characters (made before 24 December 2026) have an 11-bit seed and no split. They still open. */

const CODE_LEN = 6;
const OLD_CODE_LEN = 5;
const SPLITS = 64;
const SEEDS = 512;
// Mixes the bits (and back), so game 1 and 2 get codes that look different, and a typo is nearly always refused
// instead of opening another game. Multiplying by an odd number is undone by multiplying with its inverse.
const MIX = 0x2545f491;
const UNMIX = (() => {
  let x = MIX;
  for (let i = 0; i < 5; i++) x = Math.imul(x, 2 - Math.imul(MIX, x));
  return x;
})();
const LOW30 = 0x3fffffff;
const mixBy = (n, k) => {
  const x = Math.imul(n, k) & LOW30;
  return Math.imul(x ^ (x >>> 15), k) & LOW30;
};

function encodeCode({ mask, size, ver, sets, len, prizes, split, part, seed }) {
  const low = (prizes << 12) | (len << 10) | (sets << 8) | (ver << 5) | ((size === 4 ? 1 : 0) << 4) | mask;
  let n = mixBy((low << 16) | (split << 10) | (part << 9) | seed, MIX);
  let s = "";
  for (let i = 0; i < CODE_LEN; i++) {
    s = ALPHA[n % 32] + s;
    n = Math.floor(n / 32);
  }
  return s;
}

function decodeCode(input) {
  const s = String(input || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!s) return { error: "Type the 6-character code the host is showing." };
  if (s.length === 4) return { error: "That's a code from an older version of the game. Ask the host for a new 6-character code." };
  if (s.length !== CODE_LEN && s.length !== OLD_CODE_LEN) return { error: "Game codes have 6 characters." };
  let n = 0;
  for (const ch of s) {
    const k = ALPHA.indexOf(ch);
    if (k < 0) return { error: "That's not a game code. Codes never use 0, 1, I or O." };
    n = n * 32 + k;
  }
  let low, seed, split, part;
  if (s.length === OLD_CODE_LEN) {
    low = n % 16384;
    seed = Math.floor(n / 16384);
  } else {
    n = mixBy(n, UNMIX);
    low = n >>> 16;
    split = (n >> 10) & 63;
    part = (n >> 9) & 1;
    seed = n & 511;
  }
  const mask = low & 15;
  const size = (low >> 4) & 1 ? 4 : 5;
  const ver = (low >> 5) & 7;
  const sets = (low >> 8) & 3;
  const len = (low >> 10) & 3;
  const prizes = (low >> 12) & 3;
  if (!mask || !ver || !sets || LENGTHS[len] < songsNeeded(size)) return { error: "That's not a game code. Check it with the host." };
  if (ver !== DATA_VERSION) {
    // Different song lists would mean different cards, so never guess.
    return { error: "That code doesn't match this version of the game. Check it with the host. If it's right, both of you reload this page with internet, and the host starts a new game." };
  }
  return { code: s, mask, size, ver, sets, len, prizes, split, part, seed };
}

const decadesOf = (mask) => DECADES.filter((d) => mask & (1 << d.id));
const decadeLabel = (mask) => listWords(decadesOf(mask).map((d) => d.label));
const setLabel = (sets) => SETS.filter((t) => sets & t.bit).map((t) => t.label).join(" + ");
const mixLabel = (g) => `${setLabel(g.sets)}, ${decadeLabel(g.mask)}`;
const inSets = (s, sets) => sets & SETS[s.set].bit;
const poolFor = (g) => SONGS.filter((s) => g.mask & (1 << s.decade) && inSets(s, g.sets));
const songsNeeded = (size) => (size === 5 ? 24 : 16);
const cellCount = (size) => size * size;

// The songs one game plays: a fixed pick (see LENGTHS) from the chosen mix, in a fixed order.
// Every phone gets the same pick and order from the code, so a reopened game plays the same songs.
function deckFor(g) {
  const rand = seeded(hashStr(`${g.code}:deck`));
  return g.split === undefined ? shuffle(poolFor(g), rand).slice(0, LENGTHS[g.len]) : shuffle(songsFor(g), rand);
}

// Which songs a game plays. The split puts all songs in one order; game 1 takes them from the front and
// game 2 from the back. So they only share songs when the mix is too small for both, whatever their settings.
function songsFor(g) {
  const all = shuffle(SONGS, seeded(hashStr(`split:${g.split}`)));
  if (g.part) all.reverse();
  const pool = new Set(poolFor(g));
  return all.filter((s) => pool.has(s)).slice(0, LENGTHS[g.len]);
}

function sharedSongs(a, b) {
  const first = new Set(songsFor(a));
  return songsFor(b).filter((s) => first.has(s)).length;
}

// Card cells: song ids, with null for the free space in the middle of a 5x5 card.
function buildCard(g, cardNo, deck = deckFor(g)) {
  const rand = seeded(hashStr(`${g.code}:${cardNo}`));
  const need = cellCount(g.size) - (g.size === 5 ? 1 : 0);
  const songs = shuffle(deck, rand).slice(0, need).map((s) => s.id);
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

// How long a game takes at a minute per song, in minutes: about 15 seconds to change songs, a few
// minutes to check winners, and the full card comes after about 94% of the songs. From simulated games.
const round5 = (n) => Math.round(n / 5) * 5;
const gameMinutes = (songs) => round5(songs * 0.94 * 1.25 + 3);
const firstLineMinutes = (songs) => round5(songs * 0.42 * 1.25);

/* ---------- Games without ties ----------
   The code fixes the song order and every card, so the winners are known before the game starts.
   A new game tries many codes and keeps one where no two of its printed cards (1 to n) get a prize on the same song. */

// For each prize: after how many songs each of the cards 1 to n gets it.
function prizeTimes(g, n) {
  const deck = deckFor(g);
  const at = new Map(deck.map((s, i) => [s.id, i + 1]));
  const lines = linesFor(g.size);
  const cards = [...Array(n)].map((_, i) => {
    const cells = buildCard(g, i + 1, deck);
    return lines.map((line) => Math.max(...line.map((k) => at.get(cells[k]) || 0))).sort((a, b) => a - b);
  });
  return prizesFor(g).map((p) => cards.map((ends) => ends[(p.lines || g.size) - 1]));
}

// How many prizes would be shared if cards 1 to n play.
const tieCount = (times, n) =>
  times.filter((t) => {
    const played = t.slice(0, n);
    const first = Math.min(...played);
    return played.filter((x) => x === first).length > 1;
  }).length;

const tieFree = (g, n) => tieCount(prizeTimes(g, n), n) === 0;

const SEEDS_TRIED = 400;
const SEEDS_MAX = 2048;

// No ties comes first. Then: still none if up to 3 of the last cards stay unused, and with more than
// 5 cards, prizes for different cards. The app never says that last part: players should hope for a second prize.
const SPREAD_FROM = 6;
function pickGame(settings, n, first) {
  let best = null;
  const made = new Set(store.get(KEY_MADE, []));
  const any = (k) => Math.floor(Math.random() * k);
  // A game 2 keeps the split of its game 1. Any other game can use every split.
  const tries = first
    ? shuffle([...Array(SEEDS).keys()]).map((seed) => ({ split: first.split, part: 1, seed }))
    : [...Array(SEEDS_MAX)].map(() => ({ split: any(SPLITS), part: 0, seed: any(SEEDS) }));
  for (let i = 0; i < tries.length; i++) {
    if (i >= SEEDS_TRIED && best?.ties === 0) break;
    const code = encodeCode({ ...settings, ver: DATA_VERSION, ...tries[i] });
    if (made.has(code)) continue;
    const times = prizeTimes(decodeCode(code), n);
    const ties = tieCount(times, n);
    let extra = n < SPREAD_FROM ? 0 : times.length - new Set(times.map((t) => t.indexOf(Math.min(...t)))).size;
    for (let less = 1; less <= 3 && n - less >= 2; less++) extra += 2 * tieCount(times, n - less);
    if (!best || ties < best.ties || (ties === best.ties && extra < best.extra)) best = { code, ties, extra };
  }
  store.set(KEY_MADE, [best.code, ...made].slice(0, 30));
  return decodeCode(best.code);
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

/* ---------- Playing a song in a music app ----------
   Metrolist and similar apps play a shared link at once, but a tapped link opens in the browser.
   They only understand links to one video, not searches: a song without a video id has no share button.
   The saved playlist uses these two functions too, so they can't use anything else from this file. */

function musicUrl(title, artist, video) {
  return `https://music.youtube.com/${video ? `watch?v=${video}` : `search?q=${encodeURIComponent(`${title} ${artist}`)}`}`;
}

async function shareLink(url) {
  try {
    // Only the link: Android puts a title or text in front of it, and then the app can't read it.
    await navigator.share({ url });
    return true;
  } catch (err) {
    // Closing the list or tapping twice isn't a problem. Anything else: open the link instead.
    if (!err || (err.name !== "AbortError" && err.name !== "InvalidStateError")) {
      const tab = window.open(url, "_blank");
      if (tab) tab.opener = null;
      else location.href = url;
    }
    return false;
  }
}

const videoOf = (s) => VIDEOS[`${s.title}|${s.artist}`] || "";
const songUrl = (s) => musicUrl(s.title, s.artist, videoOf(s));

const joinUrl = (code) => `${location.href.split("#")[0].split("?")[0]}#${code}`;

/* ---------- State ---------- */

let host = store.get(KEY_HOST, null);
let card = store.get(KEY_CARD, null);
if (host && decodeCode(host.code).error) host = null;
if (host?.other && decodeCode(host.other.code).error) host.other = null;
if (card && decodeCode(card.code).error) card = null;

let view = "intro"; // intro | setup | reopen | share | call | check | end | print | join | card
const ui = {
  mask: 15,
  sets: 1,
  size: 5,
  wantSize: 5, // comes back when leaving the 20-song game, which only fits the small card
  len: 0,
  prizes: 2,
  cards: 10,
  cardsError: "",
  second: false, // setting up a game 2 for the game being hosted
  joinCode: "",
  joinError: "",
  reopenCode: "",
  reopenError: "",
  checkNo: "",
  checkResult: null,
  printCount: 10,
  printStyle: store.get("st.mb.pstyle.v1", "color") === "mono" ? "mono" : "color",
  printPalette: store.get("st.mb.palette.v1", "navy"),
  printDesign: store.get("st.mb.design.v1", "jumper"),
  shareNote: "",
  cardWins: 0,
};

const saveHost = () => store.set(KEY_HOST, host);
const saveCard = () => store.set(KEY_CARD, card);
const hostGame = () => ({ ...decodeCode(host.code) });
const called = () => host.order.slice(0, host.pos);
const current = () => (host.pos ? SONGS[host.order[host.pos - 1]] : null);

// Host a game: a new one, or the one behind an existing code, e.g. with printed cards.
// Two games made for one evening are kept together: "other" is the one not on screen, with its own progress.
function newHost(g, { cards = 0, other = null } = {}) {
  host = {
    code: g.code,
    cards, // how many printed cards the game was made for; 0 if it was opened from a code
    order: deckFor(g).map((s) => s.id),
    pos: 0,
    prize: 0,
    winners: [],
    done: false,
    other: withoutOther(other),
  };
  saveHost();
}

function withoutOther(h) {
  if (!h) return null;
  const { other, ...rest } = h;
  return rest;
}

function switchGame() {
  host = { ...host.other, other: withoutOther(host) };
  saveHost();
}

const isPair = (a, b) => a.split !== undefined && a.split === b.split && a.part !== b.part;
// 1 or 2 when two games belong together, else 0.
const gameNo = () => (hostGame().part ? 2 : host.other ? 1 : 0);
const otherWaiting = () => Boolean(host?.other && !host.other.done);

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
      return ui.second ? back("go-share") + title("Game 2") : back("go-intro") + title("Host a game");
    case "join":
      return back("go-intro") + title("Join a game");
    case "reopen":
      return back("go-intro") + title("Host printed cards");
    case "share":
      return back(host.pos ? "go-call" : "go-intro") + title(gameNo() ? `Game ${gameNo()} of 2` : `Game ${esc(host.code)}`);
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
        <div><strong>Host a game</strong><p>Pick the songs and decades. You get a 6-letter code for the table.</p></div></li>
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
          : otherWaiting()
            ? `<button class="btn btn-primary btn-block" data-action="switch-game">Host game ${gameNo() === 1 ? 2 : 1} ${icon("arrow-right")}</button>`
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
        <input class="input code-input" id="reopen-code" name="code" maxlength="6" autocomplete="off" autocorrect="off"
          autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="K7QXM4"
          value="${esc(ui.reopenCode)}" aria-describedby="reopen-err" ${ui.reopenError ? 'aria-invalid="true"' : ""}>
        <p class="field-error" id="reopen-err" role="alert">${esc(ui.reopenError)}</p>
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="submit">Host this game ${icon("arrow-right")}</button>
      </div>
    </form>`;
}

/* ----- Host setup ----- */

const repeatNote = (n) =>
  n ? `${plural(n, "song")} from game 1 will come back: this mix is too small for two games. Add songs or decades, or pick a shorter game.` : "No songs from game 1.";

function renderSetup() {
  const count = poolFor({ mask: ui.mask, sets: ui.sets }).length;
  const need = songsNeeded(ui.size);
  const songs = Math.min(LENGTHS[ui.len], count) || LENGTHS[ui.len];
  let note = "";
  if (!ui.sets) note = "Pick at least one kind of song.";
  else if (!ui.mask) note = "Pick at least one decade.";
  else if (count < need) note = `Only ${count} songs: a ${ui.size} × ${ui.size} card needs ${need}. Pick more decades${ui.size === 5 && count >= songsNeeded(4) ? " or a 4 × 4 card" : ""}.`;
  const repeats = ui.second && !note ? sharedSongs(hostGame(), { ...hostGame(), part: 1, mask: ui.mask, sets: ui.sets, len: ui.len }) : 0;
  return `
    ${
      ui.second
        ? `<h1>Set up game 2</h1>
    <p class="hint">Same choices as game 1. Change what you like: it gets its own code and its own cards.</p>`
        : `<h1>Set up the music</h1>
    <p class="hint">You're the DJ. Players join on their own phones with the code you get next, or on printed cards.</p>`
    }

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
      <legend class="label">How long?</legend>
      <div class="seg-row seg-tall">
        ${LENGTHS_OFFERED.map((i) => {
          const n = Math.min(LENGTHS[i], count) || LENGTHS[i];
          return `<label class="seg-opt"><input type="radio" name="len" value="${i}" ${ui.len === i ? "checked" : ""} data-action="len">
            <span>${n} songs<small>${gameMinutes(n)} min</small></span></label>`;
        }).join("")}
      </div>
      <p class="helper">With 1 minute per song, plus time to change songs and check winners. The first line comes after about ${firstLineMinutes(songs)} minutes.</p>
      ${ui.second && !note ? `<p class="repeat-note ${repeats ? "is-some" : ""}" role="status">${icon(repeats ? "lightbulb" : "check-circle")}<span>${esc(repeatNote(repeats))}</span></p>` : ""}
    </fieldset>

    <fieldset class="seg">
      <legend class="label">Card size</legend>
      <div class="seg-row">
        ${[5, 4]
          .map((k) => {
            const off = LENGTHS[ui.len] < songsNeeded(k);
            return `<label class="seg-opt ${off ? "is-off" : ""}"><input type="radio" name="size" value="${k}" ${ui.size === k ? "checked" : ""} ${off ? "disabled" : ""} data-action="size">
              <span>${k} × ${k}</span></label>`;
          })
          .join("")}
      </div>
      <p class="helper">${
        ui.size === 5
          ? "24 songs and a free space in the middle. The classic."
          : LENGTHS[ui.len] < songsNeeded(5)
            ? `16 songs. A ${LENGTHS[ui.len]}-song game is too short for the big card.`
            : "16 songs. Bigger squares, but longer waits between your songs."
      }</p>
    </fieldset>

    <div class="field">
      <label class="label" for="cards-n">How many cards will you print?</label>
      <input class="input input-lg" id="cards-n" type="number" inputmode="numeric" min="1" max="${PRINT_MAX}" value="${esc(ui.cards)}" aria-describedby="cards-help cards-err" ${ui.cardsError ? 'aria-invalid="true"' : ""}>
      <p class="field-error" id="cards-err" role="alert">${esc(ui.cardsError)}</p>
      <p class="helper" id="cards-help">One for each player. The game is picked so two of these cards never win a prize on the same song. Cards on phones are random, so they can still tie.</p>
    </div>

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
      <button class="btn btn-primary btn-block" data-action="create" ${note ? "disabled" : ""}>${ui.second ? "Get game 2" : "Get a game code"} ${icon("arrow-right")}</button>
    </div>`;
}

/* ----- Share the code ----- */

function tieNote(g, n) {
  if (tieFree(g, n)) return `No ties between printed cards 1 to ${n}`;
  return host.cards === n
    ? `Cards 1 to ${n} can tie: this mix has too few songs to avoid it`
    : `Cards 1 to ${n} can tie. To avoid it, host a new game for ${n} cards`;
}

function renderShare() {
  const g = hostGame();
  const repeats = host.other ? sharedSongs(g, decodeCode(host.other.code)) : 0;
  return `
    <div class="share">
      <p class="pass-kicker">Everyone, open strangers table, pick Music Bingo, tap Join and type</p>
      <h1 class="code" aria-label="Game code ${esc(host.code.split("").join(" "))}">${esc(host.code)}</h1>
      <ul class="share-meta">
        <li>${icon("music-notes")} ${esc(mixLabel(g))}</li>
        <li>${icon("ticket")} ${g.size} × ${g.size} cards, ${host.order.length} songs, about ${gameMinutes(host.order.length)} minutes</li>
        <li>${icon("trophy")} ${esc(prizeSteps(g))}</li>
        ${host.cards > 1 ? `<li>${icon("check-circle")} ${esc(tieNote(g, host.cards))}</li>` : ""}
        ${host.other ? `<li>${icon("vinyl-record")} ${repeats ? `${plural(repeats, "song")} also in` : "No songs from"} game ${gameNo() === 1 ? 2 : 1}</li>` : ""}
      </ul>
      <p class="share-note">Each phone gets its own card with a number. Write down a winner's number when they shout Bingo, you check it here. "Save playlist" downloads the game as a file that works offline. It shows one song at a time, so you can play too.</p>
    </div>
    <div class="actions">
      <button class="btn btn-ink btn-block" data-action="go-call">${host.pos ? "Back to the music" : "Start the music"} ${icon("arrow-right")}</button>
      <div class="split">
        <button class="btn btn-ghost-dark" data-action="share-link">${icon("share-network")} Share link</button>
        <button class="btn btn-ghost-dark" data-action="go-print">${icon("printer")} Print cards</button>
      </div>
      <button class="btn btn-ghost-dark btn-block" data-action="save-playlist">${icon("music-notes")} Save playlist</button>
      ${
        host.other
          ? `<button class="btn btn-ghost-dark btn-block" data-action="switch-game">${icon("vinyl-record")} Go to game ${gameNo() === 1 ? 2 : 1}, code ${esc(host.other.code)}</button>
             ${g.part && !host.pos ? `<button class="btn btn-text btn-block share-redo" data-action="redo-second">Change game 2</button>` : ""}`
          : g.part === 0
            ? `<button class="btn btn-ghost-dark btn-block" data-action="make-second">${icon("plus")} Make game 2, with other songs</button>`
            : ""
      }
      <p class="share-status" role="status">${esc(ui.shareNote)}</p>
    </div>`;
}

/* ----- Calling the songs ----- */

function renderCall() {
  const song = current();
  const canShare = song && videoOf(song) && navigator.share;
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
        ${canShare ? `<button class="btn btn-ink btn-block" type="button" data-action="play-song" data-id="${song.id}">${icon("share-network")} Play in my music app</button>` : ""}
        <a class="btn btn-ghost btn-sm" href="${esc(songUrl(song))}" target="_blank" rel="noopener">${icon("youtube-logo")} YouTube Music</a>
        <button class="btn btn-ghost btn-sm" type="button" data-action="copy" data-id="${song.id}">${icon("copy")} <span>Copy</span></button>
        ${canShare && !store.get(KEY_SHARED, false) ? `<p class="play-hint">Choose Metrolist or another music app in the list.</p>` : ""}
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
      ${otherWaiting() ? `<button class="btn btn-primary btn-block" data-action="switch-game">Go to game ${gameNo() === 1 ? 2 : 1} ${icon("arrow-right")}</button>` : ""}
      <button class="btn ${otherWaiting() ? "btn-ghost" : "btn-primary"} btn-block" data-action="go-setup">Host another game ${otherWaiting() ? "" : icon("arrow-right")}</button>
      <button class="btn btn-ghost btn-block" data-action="go-intro">Done</button>
    </div>`;
}

/* ----- Printed cards ----- */

// The festive designs live in festive.js; "classic" is the plain one with a choice of colours.
const PRINT_DESIGNS = [
  ...FESTIVE.DESIGNS,
  { id: "classic", label: "Classic", per: 2, dots: ["#16264a", "#f2c14e"], hint: "Plain and clean, for any time of year. Two cards per A4 sheet." },
];
const PRINT_STYLES = [
  { id: "color", label: "Colour", hint: "For a colour printer." },
  { id: "mono", label: "Black & white", hint: "Crisp black on white. Prints sharp on any printer." },
];
// Classic colours: one each, on white squares.
const PALETTES = [
  { id: "navy", label: "Navy", dots: ["#16264a", "#f2c14e"] },
  { id: "ink", label: "Ink & yellow", dots: ["#16181b", "#ffc928"] },
  { id: "forest", label: "Forest", dots: ["#1e5b45", "#f2c14e"] },
  { id: "coral", label: "Coral", dots: ["#ff5a36", "#16181b"] },
  { id: "tint", label: "Soft coral", dots: ["#ff5a36", "#ffe7de"] },
  { id: "chess", label: "Cream", dots: ["#2a2d33", "#f4ead7"] },
];
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.4 1.3 6.4L12 17l-5.6 3.2 1.3-6.4-4.8-4.4 6.4-.7z" fill="currentColor"/></svg>`;
const SCISSORS = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6 20 18M8.6 16.4 20 6"/></svg>`;

const howToWin = (g) => [
  "Hear a song on your card? Cross it out.",
  `Prizes, in order: ${esc(prizeSteps(g))}.`,
  "A line is a full row. Got it? Shout <b>Bingo!</b>",
];

function renderPrint() {
  const g = hostGame();
  const n = ui.printCount;
  const design = printDesign();
  const style = PRINT_STYLES.find((s) => s.id === ui.printStyle) || PRINT_STYLES[0];
  const seg = (name, items, current, action) =>
    `<div class="seg-row">${items
      .map(
        (s) => `<label class="seg-opt"><input type="radio" name="${name}" value="${s.id}" ${s.id === current ? "checked" : ""} data-action="${action}">
          <span>${s.label}</span></label>`
      )
      .join("")}</div>`;
  const chips = (name, items, current, action) =>
    `<div class="chip-row">${items
      .map(
        (it) => `<label class="chip-toggle"><input type="radio" name="${name}" value="${it.id}" data-action="${action}" ${it.id === current ? "checked" : ""}>
          <span><span class="pal-swatch" aria-hidden="true">${it.dots.map((c) => `<i style="background:${c}"></i>`).join("")}</span>${it.label}</span></label>`
      )
      .join("")}</div>`;
  return `
    <h1>Print cards</h1>
    <p class="hint">For players without a phone. Printed cards are numbered from 1, and phone cards from 1000, so they never clash.</p>

    <form class="stack" data-form="print" novalidate>
      <fieldset class="speakers">
        <legend class="label">Design</legend>
        ${chips("pdesign", PRINT_DESIGNS, design.id, "print-design")}
        <p class="helper">${design.hint}</p>
      </fieldset>
      <fieldset class="seg">
        <legend class="label">Look</legend>
        ${seg("pstyle", PRINT_STYLES, style.id, "print-style")}
        <p class="helper">${style.hint}</p>
      </fieldset>
      ${
        style.id === "color" && design.id === "classic"
          ? `<fieldset class="speakers">
        <legend class="label">Colours</legend>
        ${chips("palette", PALETTES, palette(), "print-palette")}
      </fieldset>`
          : ""
      }
      <div class="pc-preview" aria-hidden="true"><div class="pc-scale">${renderAnyCard(g, 1, sampleCells(g))}</div></div>
      <p class="helper">The preview shows sample songs, so it doesn't spoil your game.</p>
      <div class="field">
        <label class="label" for="print-n">How many cards?</label>
        <input class="input input-lg" id="print-n" name="n" type="number" inputmode="numeric" min="1" max="${PRINT_MAX}" value="${n}">
        <p class="helper" id="print-ties">${n > 1 ? `${esc(tieNote(g, n))}. Hand them out from number 1.` : ""}</p>
        <p class="helper">Print at 100% size, or pick "Save as PDF" to print later.</p>
        <p class="helper">Every card shows game code <b>${esc(g.code)}</b>. On the night, open "Host a game you printed" and type it, on any phone.</p>
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="submit">${icon("printer")} Print ${n === 1 ? "1 card" : `${n} cards`}</button>
      </div>
    </form>`;
}

const palette = () => (PALETTES.some((p) => p.id === ui.printPalette) ? ui.printPalette : PALETTES[0].id);
const printDesign = () => PRINT_DESIGNS.find((d) => d.id === ui.printDesign) || PRINT_DESIGNS[0];
const renderAnyCard = (g, no, cells) =>
  printDesign().id === "classic" ? renderPrintCard(g, no, ui.printStyle, cells) : renderFestiveCard(g, no, ui.printStyle, printDesign().id, cells);

// A card from another game with the same settings, for the preview.
function sampleCells(g) {
  const split = ((g.split ?? g.seed) + 1) % SPLITS;
  return buildCard(decodeCode(encodeCode({ ...g, split, part: 0, seed: 0 })), 1);
}

// Printed next to the code, so the cards of two games don't get mixed up.
const gameLabel = () => (gameNo() ? `Game ${gameNo()}` : "Game");

const tile = (s, cls = "", style = "") =>
  `<div class="pc-c ${cls}" ${style ? `style="${style}"` : ""}><span class="pc-t">${words(tileTitle(s.title))}</span><span class="pc-a">${esc(s.artist)}</span></div>`;

function renderPrintCard(g, no, style, cells = buildCard(g, no)) {
  const k = g.size;
  const pal = style === "color" ? palette() : "";
  return `<section class="pc pc-${style} ${pal ? `pal-${pal}` : ""} g${k}">
    <aside class="pc-side">
      <p class="pc-brand"><span>Music</span><span>Bingo</span></p>
      <div class="pc-no"><small>Card</small><b>${no}</b></div>
      <dl class="pc-meta">
        <div><dt>${gameLabel()}</dt><dd>${esc(g.code)}</dd></div>
        <div><dt>Songs</dt><dd>${esc(setLabel(g.sets))}<br>${esc(decadeLabel(g.mask))}</dd></div>
      </dl>
      <span class="pc-fill" aria-hidden="true"></span>
      <ol class="pc-how">${howToWin(g).map((h) => `<li>${h}</li>`).join("")}</ol>
      <span class="pc-disc" aria-hidden="true"><i></i></span>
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

// A festive card: artwork from festive.js, with the songs and texts placed on top. Units are millimetres.
function renderFestiveCard(g, no, style, id, cells = buildCard(g, no)) {
  const art = FESTIVE.draw(id, { k: g.size, mono: style === "mono" });
  const mm = (v) => `${v.toFixed(2)}mm`;
  const songs = cells
    .map((songId, i) => {
      const b = art.boxes[i];
      const pos = `left:${mm(b.x)};top:${mm(b.y)};width:${mm(b.w)};height:${mm(b.h)}`;
      return songId === null
        ? `<div class="pc-c pc-free" style="${pos}"><span class="pc-star">${STAR}</span><b>Free</b></div>`
        : tile(SONGS[songId], "", pos);
    })
    .join("");
  return `<section class="fx fx-${id} fx-${style} g${g.size}" style="width:${art.w}mm;height:${art.h}mm">
    <svg class="fx-art" viewBox="0 0 ${art.w} ${art.h}" aria-hidden="true">${art.svg}</svg>
    <p class="fx-brand">Music Bingo</p>
    <p class="fx-tag">Buone feste</p>
    <div class="fx-no"><small>Card</small><b>${no}</b></div>
    <p class="fx-code"><small>${gameLabel()}</small> <b>${esc(g.code)}</b></p>
    ${songs}
    <ol class="pc-how fx-how">${howToWin(g).map((x) => `<li>${x}</li>`).join("")}</ol>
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
    // Too tall? Shrink the title a little first, then the artist, then the title again.
    const over = () => c.scrollHeight > c.clientHeight + 0.5;
    let as = parseFloat(getComputedStyle(a).fontSize);
    const minArtist = Math.min(as, 8);
    const shrinkTitle = (to) => {
      while (over() && size > to) {
        size = Math.max(to, size - 0.4);
        t.style.fontSize = `${size}px`;
      }
    };
    shrinkTitle(Math.max(min, size * 0.86));
    while (over() && as > minArtist) {
      as = Math.max(minArtist, as - 0.4);
      a.style.fontSize = `${as}px`;
    }
    shrinkTitle(min);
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
  const inner = root.querySelector(".pc-scale");
  if (!inner) return;
  // Measure at full size: scaled down, every word seems to fit.
  inner.style.transform = "none";
  fitPrint(root);
  scalePreview();
}

async function printCards(n) {
  const g = hostGame();
  const sheets = [];
  if (printDesign().per === 1) {
    for (let no = 1; no <= n; no++) sheets.push(`<div class="psheet">${renderAnyCard(g, no)}</div>`);
  } else {
    for (let no = 1; no <= n; no += 2) {
      sheets.push(`<div class="psheet">
      ${renderAnyCard(g, no)}
      <div class="pcut">${SCISSORS}</div>
      ${no + 1 <= n ? renderAnyCard(g, no + 1) : ""}
    </div>`);
    }
  }
  printRoot.innerHTML = sheets.join("");
  // Measure only once the card fonts are in, or the squares get sized for a stand-in font.
  if (document.fonts) {
    void printRoot.offsetHeight;
    await Promise.all(["750 12px Bricolage", "800 12px Bricolage", "500 12px Figtree", "600 12px Figtree", "12px Berkshire"].map((f) => document.fonts.load(f).catch(() => {})));
    await document.fonts.ready;
  }
  fitPrint(printRoot);
  window.print();
}

/* ----- Saved playlist: one offline HTML file that runs the whole game -----
   It shows one song at a time, so whoever hosts can play too. The song data is encoded,
   so a file preview or a quick look at the source doesn't give the songs away. */

function playlistHtml() {
  const g = hostGame();
  const deck = deckFor(g);
  const at = new Map(deck.map((s, i) => [s.id, i]));
  const data = {
    code: g.code,
    label: gameLabel(),
    size: g.size,
    mix: mixLabel(g),
    prizes: prizesFor(g).map((p) => ({ lines: p.lines, label: p.label, short: p.short })),
    deck: deck.map((s) => [s.title, s.artist, s.year, videoOf(s)]),
    order: host.order.map((id) => at.get(id)),
    start: { pos: host.pos, prize: host.prize, winners: host.winners },
  };
  const packed = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  const fns = [hashStr, seeded, shuffle, musicUrl, shareLink].map((f) => f.toString()).join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Music Bingo, ${gameLabel().toLowerCase()} ${esc(g.code)}</title>
<style>
:root{color-scheme:light;--ink:#231815;--muted:#6b5c55;--line:#e2d5c1;--card:#fffaf0;--red:#a81d2b;--green:#1f5a41;--gold:#f0c56a}
*{box-sizing:border-box}
body{margin:0;background:#f6ecdb;color:var(--ink);font:17px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:560px;margin:0 auto;padding:18px 16px 56px}
header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-weight:700}
.steps{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 14px;padding:0;list-style:none}
.steps li{padding:4px 12px;border-radius:99px;box-shadow:inset 0 0 0 1.5px var(--line);font-size:14px;font-weight:650}
.steps .past{text-decoration:line-through;opacity:.55}
.steps .now{background:var(--green);color:#fff;box-shadow:none}
.song{background:var(--red);color:#fff6e6;border-radius:22px;padding:24px 22px;min-height:208px;display:flex;flex-direction:column;justify-content:center}
.song small{font-weight:700;color:var(--gold);font-size:15px}
.song h1{font-size:clamp(30px,9vw,44px);line-height:1.05;letter-spacing:-.02em;margin:8px 0;overflow-wrap:break-word}
.song p{margin:0;font-size:19px}
button,.btn{font:700 17px system-ui,-apple-system,"Segoe UI",sans-serif;border:0;border-radius:99px;min-height:50px;padding:0 20px;cursor:pointer;color:var(--ink);background:#eadcc4;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
button:active,.btn:active{transform:translateY(1px)}
:focus-visible{outline:3px solid var(--green);outline-offset:2px}
.two{display:grid;grid-template-columns:1.25fr 1fr;gap:8px;margin-top:10px}
.two>*{padding:0 8px}
.big{width:100%;min-height:62px;font-size:20px;margin-top:10px;background:var(--green);color:#fff}
.play{width:100%;margin-top:10px;background:var(--ink);color:#fff}
.hint{text-align:center;text-wrap:balance;margin:8px 0 0}
.quiet{background:none;color:var(--muted);text-decoration:underline;min-height:44px;font-size:15px;font-weight:600}
.box{background:var(--card);border-radius:20px;padding:18px;margin-top:18px}
h2{font-size:19px;margin:0 0 10px}
form{display:flex;gap:8px}
input{flex:1;min-width:0;min-height:50px;padding:0 14px;border:1.5px solid var(--line);border-radius:14px;font-size:19px;background:#fff;color:var(--ink)}
.verdict{font-weight:750;font-size:19px;margin:16px 0 4px}
.verdict.win{color:var(--green)}
.note{color:var(--muted);font-size:14.5px;margin:4px 0 10px}
.grid{display:grid;gap:4px}
.cell{aspect-ratio:1;display:grid;place-items:center;padding:3px;border-radius:8px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--line);font-size:clamp(9.5px,2.7vw,13px);line-height:1.12;text-align:center;overflow:hidden;overflow-wrap:anywhere;color:var(--muted)}
.cell.on{background:#f3d999;color:var(--ink);box-shadow:none}
.cell.row{background:var(--green);color:#fff;box-shadow:none}
details summary{cursor:pointer;font-weight:700;font-size:19px}
ol{margin:12px 0 0;padding:0;list-style:none}
ol li{padding:9px 0;border-top:1px solid var(--line)}
ol span{color:var(--muted);font-size:15px}
</style>
</head>
<body>
<main>
  <header><span>Music Bingo</span><span id="code"></span></header>
  <ul class="steps" id="steps"></ul>
  <section class="song" id="song" aria-live="polite"></section>
  <div id="links"></div>
  <button class="big" id="next"></button>
  <button class="quiet" id="back">Go back one song</button>
  <section class="box">
    <h2>Someone shouted Bingo?</h2>
    <form id="check"><input id="no" inputmode="numeric" maxlength="4" placeholder="Card number" aria-label="Card number"><button>Check</button></form>
    <div id="result" role="status"></div>
  </section>
  <details class="box"><summary>Played so far (<span id="count"></span>)</summary><ol id="played"></ol></details>
  <section class="box" id="winbox" hidden><h2>Winners</h2><ol id="winners"></ol></section>
</main>
<script>
const D = JSON.parse(decodeURIComponent(escape(atob("${packed}"))));
${fns}
const KEY = "mb.dj." + D.code;
let S = D.start;
try { S = JSON.parse(localStorage.getItem(KEY)) || S; } catch {}
const $ = (id) => document.getElementById(id);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const song = (n) => D.deck[D.order[n]];
const shared = () => { try { return localStorage.getItem("mb.dj.shared"); } catch {} };

function draw() {
  $("code").textContent = D.label + " " + D.code;
  $("steps").innerHTML = D.prizes.map((p, i) => '<li class="' + (i < S.prize ? "past" : i === S.prize ? "now" : "") + '">' + esc(p.label) + "</li>").join("");
  const s = S.pos ? song(S.pos - 1) : null;
  const over = S.prize >= D.prizes.length;
  $("song").innerHTML = s
    ? "<small>Song " + S.pos + " of " + D.order.length + "</small><h1>" + esc(s[0]) + "</h1><p>" + esc(s[1]) + ", " + s[2] + "</p>"
    : "<small>" + D.order.length + " songs ready</small><h1>Ready when you are</h1><p>You see one song at a time, so you can play too.</p>";
  const canShare = s && s[3] && navigator.share;
  $("links").innerHTML = s
    ? (canShare ? '<button type="button" class="play" id="play">Play in my music app</button>' : "") +
      '<div class="two"><a class="btn" target="_blank" rel="noopener" href="' + esc(musicUrl(s[0], s[1], s[3])) + '">YouTube Music</a><button type="button" id="copy">Copy song</button></div>' +
      (canShare && !shared() ? '<p class="note hint">Choose Metrolist or another music app in the list.</p>' : "")
    : "";
  $("next").textContent = over ? "That's the game!" : S.pos >= D.order.length ? "That was the last song" : S.pos ? "Next song" : "Show the first song";
  $("next").disabled = over || S.pos >= D.order.length;
  $("next").style.opacity = $("next").disabled ? 0.5 : 1;
  $("back").hidden = !S.pos;
  $("back").style.display = S.pos ? "" : "none";
  $("count").textContent = S.pos;
  $("played").innerHTML = D.order.slice(0, S.pos).map((i, n) => "<li><b>" + (n + 1) + ". " + esc(D.deck[i][0]) + "</b><br><span>" + esc(D.deck[i][1]) + "</span></li>").reverse().join("");
  $("winbox").hidden = !S.winners.length;
  $("winners").innerHTML = S.winners.map((w) => "<li><b>" + esc(D.prizes[w.prize].label) + ": card " + w.card + "</b><br><span>after song " + w.at + "</span></li>").join("");
}

function buildCard(no) {
  const ids = shuffle(D.deck.map((_, i) => i), seeded(hashStr(D.code + ":" + no))).slice(0, D.size === 5 ? 24 : 16);
  if (D.size === 5) ids.splice(12, 0, null);
  return ids;
}

function check(no) {
  const heard = new Set(D.order.slice(0, S.pos));
  const cells = buildCard(no);
  const on = (k) => cells[k] === null || heard.has(cells[k]);
  const rows = [...Array(D.size)].map((_, r) => [...Array(D.size)].map((_, c) => r * D.size + c));
  const done = rows.filter((r) => r.every(on));
  const prize = D.prizes[Math.min(S.prize, D.prizes.length - 1)];
  const full = done.length === D.size;
  const win = S.prize < D.prizes.length && (prize.lines ? done.length >= prize.lines : full);
  const inRow = new Set(done.flat());
  $("result").innerHTML = '<p class="verdict ' + (win ? "win" : "") + '">' + (win ? "Bingo! Card " + no + " has " + prize.short + "." : "Not yet. Card " + no + " doesn't have " + prize.short + ".") + "</p>" +
    '<p class="note">Yellow: played. Green: a full row.</p><div class="grid" style="grid-template-columns:repeat(' + D.size + ',minmax(0,1fr))">' +
    cells.map((id, k) => '<div class="cell ' + (inRow.has(k) ? "row" : on(k) ? "on" : "") + '">' + (id === null ? "Free" : on(k) ? esc(D.deck[id][0]) : "?") + "</div>").join("") + "</div>" +
    (win ? '<button class="big" id="win" data-no="' + no + '">Card ' + no + " wins " + prize.short + "</button>" : "");
}

document.addEventListener("click", async (e) => {
  const id = e.target.id;
  if (id === "next") { S.pos++; save(); $("result").innerHTML = ""; draw(); scrollTo(0, 0); }
  if (id === "back" && S.pos) { S.pos--; save(); $("result").innerHTML = ""; draw(); }
  if (id === "win") { S.winners.push({ prize: S.prize, card: Number(e.target.dataset.no), at: S.pos }); S.prize++; save(); $("result").innerHTML = ""; $("no").value = ""; draw(); scrollTo(0, 0); }
  if (id === "play") {
    const s = song(S.pos - 1);
    if (await shareLink(musicUrl(s[0], s[1], s[3]))) try { localStorage.setItem("mb.dj.shared", "1"); } catch {}
  }
  if (id === "copy") {
    const s = song(S.pos - 1), text = s[0] + " - " + s[1];
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select();
      try { ok = document.execCommand("copy"); } catch {} t.remove();
    }
    e.target.textContent = ok ? "Copied" : "Can't copy";
    setTimeout(() => { e.target.textContent = "Copy song"; }, 1500);
  }
});
$("check").addEventListener("submit", (e) => {
  e.preventDefault();
  const no = Number($("no").value);
  if (Number.isInteger(no) && no >= 1 && no <= 9999) check(no);
  else $("result").innerHTML = '<p class="verdict">Card numbers go from 1 to 9999.</p>';
});
draw();
</script>
</body>
</html>`;
}

function savePlaylist() {
  const blob = new Blob([playlistHtml()], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `music-bingo-${gameNo() ? `game-${gameNo()}-` : ""}${host.code}.html`;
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
        <input class="input code-input" id="join-code" name="code" maxlength="6" autocomplete="off" autocorrect="off"
          autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="K7QXM4"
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

function setSize(size) {
  ui.size = size;
  if (size === 4 && PRIZE_COUNTS[ui.prizes] === 5) ui.prizes = 2;
}

function setupSecond(g, cards = host.cards) {
  Object.assign(ui, { second: true, mask: g.mask, sets: g.sets, len: LENGTHS_OFFERED.includes(g.len) ? g.len : 1, wantSize: g.size, prizes: g.prizes, cards: cards || ui.cards, cardsError: "" });
  setSize(g.size);
  go("setup");
}

const actions = {
  "go-intro": () => go("intro"),
  "go-setup": () => {
    ui.second = false;
    go("setup");
  },
  // Game 2 starts from the choices of game 1.
  "make-second": () => setupSecond(hostGame()),
  "redo-second": () => {
    const g = hostGame();
    const cards = host.cards;
    switchGame();
    setupSecond(g, cards);
  },
  "switch-game": () => {
    switchGame();
    ui.shareNote = "";
    if (host.cards) ui.printCount = host.cards;
    go("share");
  },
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
  "play-song": async (el) => {
    if (await shareLink(songUrl(SONGS[Number(el.dataset.id)]))) store.set(KEY_SHARED, true);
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
  "print-design": (el) => {
    ui.printDesign = el.value;
    store.set("st.mb.design.v1", printDesign().id);
    render({ focus: `input[name="pdesign"][value="${printDesign().id}"]`, keepScroll: true });
  },
  "print-palette": (el) => {
    ui.printPalette = el.value;
    store.set("st.mb.palette.v1", palette());
    render({ focus: `input[name="palette"][value="${palette()}"]`, keepScroll: true });
  },
  len: (el) => {
    ui.len = Number(el.value);
    setSize(LENGTHS[ui.len] < songsNeeded(ui.wantSize) ? 4 : ui.wantSize);
    render({ focus: `input[name="len"][value="${ui.len}"]`, keepScroll: true });
  },
  prizes: (el) => {
    ui.prizes = Number(el.value);
    render({ focus: `input[name="prizes"][value="${ui.prizes}"]`, keepScroll: true });
  },
  size: (el) => {
    ui.wantSize = Number(el.value);
    setSize(ui.wantSize);
    render({ focus: `input[name="size"][value="${ui.size}"]`, keepScroll: true });
  },
  create: async () => {
    if (!ui.mask || !ui.sets || poolFor({ mask: ui.mask, sets: ui.sets }).length < songsNeeded(ui.size)) return;
    const cards = Number(ui.cards);
    const okCards = Number.isInteger(cards) && cards >= 1 && cards <= PRINT_MAX;
    ui.cardsError = okCards ? "" : `Type a number from 1 to ${PRINT_MAX}.`;
    if (!okCards) return render({ focus: "#cards-n" });
    if (!ui.second && host && !host.done && host.pos > 0) {
      const ok = await confirmBox({
        title: "Start a new game?",
        body: `Game ${host.code} is still going. To come back to it later, use "Host a game you printed" with code ${host.code}.`,
        ok: "Start new game",
      });
      if (!ok) return;
    }
    const settings = { mask: ui.mask, sets: ui.sets, size: ui.size, len: ui.len, prizes: ui.prizes };
    const first = ui.second ? hostGame() : null;
    newHost(pickGame(settings, cards, first), { cards, other: first && host });
    ui.second = false;
    ui.printCount = cards;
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
      body: `"${song.title}" stays the next song. Tap "Next song" to play it again.`,
      ok: "Undo",
    });
    if (!ok) return;
    // The order stays the same: every card's win, and a game without ties, depends on it.
    host.pos--;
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
    if (btn && n >= 1 && n <= PRINT_MAX) {
      btn.innerHTML = `${icon("printer")} Print ${n === 1 ? "1 card" : `${n} cards`}`;
      root.querySelector("#print-ties").textContent = n > 1 ? `${tieNote(hostGame(), n)}. Hand them out from number 1.` : "";
    }
  }
  if (e.target.id === "cards-n") ui.cards = e.target.value;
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
    if (host?.other?.code === g.code && !host.other.done) switchGame();
    if (host && host.code === g.code && !host.done) {
      go(host.pos ? "call" : "share");
      return;
    }
    // Game 1 and 2 of the same evening stay together, so nothing gets lost.
    const other = !host ? null : host.code === g.code ? host.other : isPair(hostGame(), g) ? host : host.other && isPair(decodeCode(host.other.code), g) ? host.other : null;
    if (!other && host && !host.done && host.pos > 0) {
      const ok = await confirmBox({
        title: `Switch to game ${g.code}?`,
        body: `Game ${host.code} is still going. You can come back to it later with its code.`,
        ok: "Switch game",
      });
      if (!ok) return;
    }
    newHost(g, { other });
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

// A shared link (…/music-bingo/#K7QXM4) opens straight on the join screen.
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
