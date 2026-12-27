(() => {
const { icon } = window.STIcons;
const { SONGS, SETS, DECADES, DECADE_ORDER, decadeOf } = window.RW_DATA;

// Printed cards carry this address in their QR code. If the site ever moves, printed cards stop working.
const HOME = "https://sirsirio.github.io/strangers-table/games/rewind/";
const CLIPS = "https://audio-ssl.itunes.apple.com/itunes-assets/";
const KEY = "st.rw.game.v1";
const KEY_NAMES = "st.rw.names.v1";
const KEY_PEOPLE = "st.rw.people.v1";
const TEAMS = ["Red team", "Blue team", "Green team", "Yellow team"];
const MAX_PEOPLE = 24;
const GOALS = [5, 8, 10];
const LIVES = 3;
const MAX_PLAYERS = 8;

/* ---------- Helpers ---------- */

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
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const byId = new Map(SONGS.map((s) => [s.id, s]));

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- State ---------- */

let view = "intro"; // intro | setup | turn | result | end | mystery | how | code | print | cards
let game = store.get(KEY, null);
if (game && (!Array.isArray(game.players) || ![game.song, ...game.players.flatMap((p) => p.line)].every((id) => !id || byId.has(id)))) game = null;

const ui = {
  mode: "race", // race: everyone for themselves | teams | team: all together, one line
  names: store.get(KEY_NAMES, []),
  teams: 2,
  people: store.get(KEY_PEOPLE, []), // [{ name, team }]
  nameError: "",
  sets: 3,
  mask: 511, // decades in a phone game: all of them
  printMask: 15, // decades to print: the first cards were printed from the 80s to the 2010s
  goal: 8,
  slot: null,
  exact: "",
  mystery: "",
  shown: false,
  codeError: "",
  count: 60,
  size: "large",
  sides: "two",
  look: "color",
  step: 0, // the animated rules
  demoSlot: null,
};
ui.teams = Math.max(2, ...ui.people.map((x) => x.team + 1));
const save = () => store.set(KEY, game);

const maskKey = () => (view === "print" ? "printMask" : "mask");
const poolFor = () => SONGS.filter((s) => ui.sets & (1 << s.set) && ui[maskKey()] & (1 << s.decade));
// About how many songs a game goes through.
const needed = () => (ui.mode === "team" ? ui.goal + LIVES + 10 : Math.max(30, sideCount() * (ui.goal + 2)));
// Some decades have three times as many songs. At most 30 of each, a new pick every game, so no decade takes over.
const PER_DECADE = 30;
function gamePool() {
  const all = poolFor();
  const even = DECADES.flatMap((_, d) => shuffle(all.filter((s) => s.decade === d)).slice(0, PER_DECADE));
  return (even.length >= needed() * 1.5 ? even : all).map((s) => s.id);
}
const player = () => game.players[game.turn];
const points = (p) => p.line.length + p.stars;
const sideCount = () => (ui.mode === "teams" ? ui.teams : ui.names.length);
const teamOf = (t) => ui.people.filter((x) => x.team === t).map((x) => x.name);
// Who holds the phone: the names in a team take turns. Empty when the team has no names.
const holder = (p, round = game.round) => (p.members?.length ? p.members[round % p.members.length] : "");
const teamDot = (t) => (t === undefined ? "" : `<span class="team-dot t${t}" aria-hidden="true"></span>`);

/* ---------- Mystery sound: a 30-second clip, never showing what it is ---------- */

const audio = new Audio();
audio.preload = "auto";
let clip = { id: "", state: "idle", retried: false };

const STATUS = {
  idle: "Tap to hear the mystery song",
  loading: "Winding the tape",
  playing: "Listen closely",
  paused: "Paused",
  ended: "Tap to hear it again",
  error: "The clip didn't load. Check your internet and tap to try again.",
};

function setClip(state) {
  clip.state = state;
  document.body.dataset.clip = state;
  const demo = document.querySelector(".hw-play");
  if (demo) {
    const on = state === "playing" || state === "loading";
    demo.querySelector(".hw-play-icon").innerHTML = icon(on ? "pause" : "play");
    demo.querySelector(".hw-play-label").textContent = state === "error" ? "No sound" : on ? "Pause" : "Play";
  }
  const box = document.querySelector(".tape");
  if (!box) return;
  box.dataset.state = state;
  box.querySelector(".tape-status").textContent = STATUS[state];
  const b = box.querySelector(".play-btn");
  b.innerHTML = icon(state === "playing" || state === "loading" ? "pause" : "play");
  b.setAttribute("aria-label", state === "playing" || state === "loading" ? "Pause" : "Play the song");
}

function loadClip(id) {
  audio.pause();
  clip = { id, state: "idle", retried: false };
  audio.src = CLIPS + byId.get(id).clip;
  // The lock screen shows this instead of the song's name.
  if ("mediaSession" in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: "Mystery song", artist: "Rewind" });
  }
}

function stopClip() {
  audio.pause();
  if (clip.state === "playing" || clip.state === "loading") setClip("paused");
}

async function toggleClip(id) {
  if (clip.id !== id) loadClip(id);
  if (clip.state === "playing" || clip.state === "loading") {
    audio.pause();
    setClip("paused");
    return;
  }
  if (clip.state === "error") {
    clip.retried = false;
    audio.src = CLIPS + byId.get(id).clip;
  }
  setClip("loading");
  try {
    await audio.play();
  } catch (err) {
    if (err?.name === "AbortError") return;
    if (err?.name === "NotAllowedError") setClip("idle");
    else clipFailed();
  }
}

// Apple moves clips now and then: ask for the current address once before giving up.
async function clipFailed() {
  const { id } = clip;
  if (clip.retried || clip.fixing) {
    if (!clip.fixing) setClip("error");
    return;
  }
  clip.retried = true;
  clip.fixing = true;
  try {
    for (const country of ["it", "us"]) {
      const res = await fetch(`https://itunes.apple.com/lookup?id=${byId.get(id).track}&country=${country}`);
      const url = (await res.json()).results?.[0]?.previewUrl;
      if (clip.id !== id) return;
      if (url) {
        audio.src = url;
        await audio.play();
        clip.fixing = false;
        return;
      }
    }
    throw new Error("no clip");
  } catch {
    if (clip.id !== id) return;
    clip.fixing = false;
    setClip("error");
  }
}

audio.addEventListener("playing", () => setClip("playing"));
audio.addEventListener("ended", () => setClip("ended"));
audio.addEventListener("error", () => {
  if (clip.state !== "idle") clipFailed();
});

const REEL = `<svg class="reel" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="29" fill="#fffaf0"/><circle cx="30" cy="30" r="20" fill="#16181b"/><g fill="#fffaf0">${[0, 60, 120, 180, 240, 300]
  .map((a) => `<rect x="27.5" y="10" width="5" height="9" rx="1.5" transform="rotate(${a} 30 30)"/>`)
  .join("")}</g></svg>`;

function tape(id, label) {
  if (clip.id !== id) loadClip(id);
  const on = clip.state === "playing" || clip.state === "loading";
  return `<div class="tape" data-state="${clip.state}">
    <div class="tape-label"><b>Rewind</b><span>${esc(label)}</span></div>
    <div class="tape-window">${REEL}
      <button class="play-btn" type="button" data-action="play" data-id="${id}" aria-label="${on ? "Pause" : "Play the song"}">${icon(on ? "pause" : "play")}</button>${REEL}</div>
    <p class="tape-status" role="status">${STATUS[clip.state]}</p>
  </div>`;
}

/* ---------- Game rules ---------- */

// A song fits a gap if it isn't older than the one before or newer than the one after. Same year is fine.
function fits(line, slot, year) {
  const before = line[slot - 1] && byId.get(line[slot - 1]).year;
  const after = line[slot] && byId.get(line[slot]).year;
  return (!before || before <= year) && (!after || year <= after);
}

function addSorted(line, id) {
  const y = byId.get(id).year;
  let i = line.findIndex((x) => byId.get(x).year > y);
  if (i < 0) i = line.length;
  line.splice(i, 0, id);
}

function draw() {
  if (!game.deck.length) {
    const used = new Set(game.players.flatMap((p) => p.line));
    game.deck = shuffle(game.pool.filter((id) => !used.has(id) && id !== game.song));
  }
  return game.deck.pop();
}

function newGame(pool = gamePool()) {
  const team = ui.mode === "team";
  const sides =
    ui.mode === "teams"
      ? TEAMS.slice(0, ui.teams).map((name, t) => ({ name, team: t, members: teamOf(t) }))
      : (team ? ["Your line"] : ui.names).map((name) => ({ name }));
  game = { round: 0, mode: ui.mode, goal: ui.goal, pool, deck: shuffle(pool), players: sides.map((x) => ({ ...x, line: [], stars: 0 })), turn: 0, lives: LIVES, song: "", result: null, winners: [] };
  game.players.forEach((p) => p.line.push(draw()));
  game.song = draw();
  ui.slot = null;
  ui.exact = "";
  save();
}

function lockIn() {
  const p = player();
  const song = byId.get(game.song);
  const right = fits(p.line, ui.slot, song.year);
  const exact = ui.exact !== "" && Number(ui.exact) === song.year;
  if (right) addSorted(p.line, song.id);
  if (exact && right) p.stars++;
  if (!right && game.mode === "team") game.lives--;
  game.result = { right, exact: exact && right, guess: ui.exact, slot: ui.slot };
  save();
}

// Everyone gets the same number of turns, and a tie means another round.
function isOver() {
  if (game.mode === "team") return game.lives <= 0 || points(player()) >= game.goal;
  if (game.turn !== game.players.length - 1) return false;
  const best = Math.max(...game.players.map(points));
  return best >= game.goal && game.players.filter((p) => points(p) === best).length === 1;
}

function nextTurn() {
  document.querySelectorAll(".confetti").forEach((bit) => bit.remove());
  if (isOver()) {
    const best = Math.max(...game.players.map(points));
    game.winners = game.mode === "team" ? [] : game.players.filter((p) => points(p) === best).map((p) => p.name);
    game.done = true;
    game.result = null;
    stopClip();
    save();
    go("end");
    if (onTable() && (game.mode !== "team" || points(game.players[0]) >= game.goal)) confetti(root.querySelector(".winner-icon"), 90, 200);
    return;
  }
  game.turn = (game.turn + 1) % game.players.length;
  if (game.turn === 0) game.round++;
  game.song = draw();
  game.result = null;
  ui.slot = null;
  ui.exact = "";
  stopClip();
  save();
  go("turn");
}

/* ---------- Screens ---------- */

const root = document.getElementById("app");
const bar = document.getElementById("bar");
const printRoot = document.getElementById("print");

function renderBar() {
  const back = (to, label = "Back") => `<button class="icon-btn" data-action="${to}" aria-label="${label}">${icon("arrow-left")}</button>`;
  const title = (t) => `<span class="bar-title">${t}</span><span></span>`;
  if (view === "intro") return `<a class="icon-btn" href="../../index.html" aria-label="All games">${icon("house")}</a>${title("Rewind")}`;
  if (view === "turn" || view === "result") {
    return `<button class="icon-btn" data-action="go-intro" aria-label="Leave game">${icon("x")}</button>${title(game.mode === "team" ? `Get ${game.goal} in a line` : `First to ${game.goal}`)}`;
  }
  return back({ print: "go-cards", how: "close-how" }[view] || "go-intro") + title({ how: "Rewind", setup: "New game", end: "Rewind", mystery: "Mystery song", code: "Mystery song", cards: "Play with cards", print: "Print cards" }[view]);
}

const chip = (type, name, value, on, action, label) =>
  `<label class="chip-toggle"><input type="${type}" name="${name}" value="${value}" data-action="${action}" ${on ? "checked" : ""}><span>${label}</span></label>`;
const seg = (name, items, current, action) =>
  `<div class="seg-row">${items
    .map(([v, l]) => `<label class="seg-opt"><input type="radio" name="${name}" value="${v}" data-action="${action}" ${v === current ? "checked" : ""}><span>${l}</span></label>`)
    .join("")}</div>`;

const songPicker = () => `
  <fieldset class="speakers">
    <legend class="label">Which songs?</legend>
    <div class="chip-row">${SETS.map((l, i) => chip("checkbox", "set", 1 << i, ui.sets & (1 << i), "set", `${l} <small>${SONGS.filter((s) => s.set === i).length}</small>`)).join("")}</div>
  </fieldset>
  <fieldset class="speakers">
    <legend class="label">Which decades?</legend>
    <div class="chip-row">${DECADE_ORDER.map((i) => chip("checkbox", "mask", 1 << i, ui[maskKey()] & (1 << i), "mask", `${DECADES[i]} <small>${SONGS.filter((s) => s.decade === i && ui.sets & (1 << s.set)).length}</small>`)).join("")}</div>
  </fieldset>`;

function renderIntro() {
  const live = game && !game.done;
  return `
    <h1 class="title">Rewind</h1>
    <p class="lede">Hear 30 seconds of a hit. Older or newer than the songs you have? Put it in the right place and build the longest line.</p>
    <ol class="steps">
      <li><span class="step-icon">${icon("cassette-tape")}</span><div><strong>Listen</strong><p>The phone plays a mystery song and doesn't say what it is.</p></div></li>
      <li><span class="step-icon">${icon("list-numbers")}</span><div><strong>Place it</strong><p>Before, after or between the songs in your line, by the year it came out.</p></div></li>
      <li><span class="step-icon">${icon("star")}</span><div><strong>Reveal</strong><p>Right place? Keep the song. Name the exact year for an extra point.</p></div></li>
    </ol>
    <div class="actions">
      ${live ? `<button class="btn btn-primary btn-block" data-action="resume">Back to your game ${icon("arrow-right")}</button>` : ""}
      <button class="btn ${live ? "btn-ghost" : "btn-primary"} btn-block" data-action="go-setup">${icon("device-mobile")} ${wide.matches ? "Play on this computer" : "Play on this phone"}</button>
      <button class="btn btn-ghost btn-block" data-action="go-cards">${icon("qr-code")} Play with printed cards</button>
      <p class="helper center">The clips need internet.</p>
    </div>`;
}

function setupNote() {
  const n = poolFor().length;
  const need = needed();
  if (!ui.sets) return "Pick at least one kind of song.";
  if (!ui.mask) return "Pick at least one decade.";
  if (n < need) return `Only ${plural(n, "song")}, and this game needs about ${need}. Add a decade or play to fewer.`;
  return "";
}

// Names are optional in teams, but if you add them every team needs at least one.
function sidesNote() {
  if (ui.mode === "race" && ui.names.length < 2) return "Add at least 2 names.";
  if (ui.mode === "teams" && ui.people.length) {
    const empty = TEAMS.slice(0, ui.teams).filter((_, t) => !teamOf(t).length);
    if (empty.length) return `Nobody in the ${empty[0].toLowerCase()} yet. Add names, or remove them all to play without.`;
  }
  return "";
}

const nameForm = (label, note = "") => `<form class="add-form" data-form="name" novalidate>
      <label class="label" for="name">${label}</label>
      <div class="add-row"><input class="input" id="name" name="name" maxlength="18" autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="Add a name" ${ui.nameError ? 'aria-invalid="true"' : ""} aria-describedby="name-err">
      <button class="btn btn-ink add-btn" type="submit">Add</button></div>
      <p class="field-error" id="name-err" role="alert">${esc(ui.nameError)}</p>
      ${note ? `<p class="helper">${note}</p>` : ""}
    </form>`;

const racePicker = () =>
  nameForm("Players") +
  (ui.names.length
    ? `<ul class="player-list">${ui.names.map((n, i) => `<li><span class="seat">${i + 1}</span><span class="pname">${esc(n)}</span><button class="icon-btn" data-action="remove" data-i="${i}" aria-label="Remove ${esc(n)}">${icon("x")}</button></li>`).join("")}</ul>`
    : `<p class="helper">Add at least 2.</p>`);

function teamPicker() {
  return `<fieldset class="seg">
      <legend class="label">How many teams?</legend>
      ${seg("teams", [2, 3, 4].map((n) => [n, String(n)]), ui.teams, "teams")}
    </fieldset>
    ${nameForm("Who's playing?", ui.people.length ? "Tap a name to move it to the next team." : "You can skip this. With names, the app says whose turn it is to hold the phone.")}
    <div class="team-list">${TEAMS.slice(0, ui.teams)
      .map(
        (name, t) => `<section class="team-box t${t}"><h2>${teamDot(t)}${name}</h2>${
          teamOf(t).length
            ? `<ul>${ui.people
                .map((x, i) =>
                  x.team === t
                    ? `<li><button type="button" class="team-name" data-action="move" data-i="${i}" aria-label="Move ${esc(x.name)} to the next team">${esc(x.name)}</button><button type="button" class="team-x" data-action="drop" data-i="${i}" aria-label="Remove ${esc(x.name)}">${icon("x")}</button></li>`
                    : ""
                )
                .join("")}</ul>`
            : `<p class="helper">No names</p>`
        }</section>`
      )
      .join("")}</div>
    ${ui.people.length > 2 ? `<button class="btn btn-ghost btn-block" type="button" data-action="shuffle-teams">${icon("shuffle")} Mix the teams</button>` : ""}`;
}

function renderSetup() {
  const note = setupNote() || (ui.mode === "teams" ? sidesNote() : "");
  const team = ui.mode === "team";
  return `
    <h1>New game</h1>
    <fieldset class="seg">
      <legend class="label">How do you want to play?</legend>
      ${seg("mode", [["race", "Solo"], ["teams", "Teams"], ["team", "Together"]], ui.mode, "mode")}
      <p class="helper">${team ? `One line for everybody. ${LIVES} mistakes and it's over.` : ui.mode === "teams" ? "Each team builds one line. Talk it over, then lock it in." : "Everyone builds their own line. Pass the phone around."}</p>
    </fieldset>
    ${
      team
        ? ""
        : ui.mode === "teams"
          ? teamPicker()
          : racePicker()
    }
    ${songPicker()}
    <fieldset class="seg">
      <legend class="label">Play to</legend>
      ${seg("goal", GOALS.map((g) => [g, `${g} ${team ? "songs" : "points"}`]), ui.goal, "goal")}
      <p class="helper">Every song in your line is a point.${team ? "" : ` About ${Math.round((ui.goal * Math.max(2, sideCount()) * 1.5 * 1.3) / 5) * 5} minutes.`}</p>
    </fieldset>
    <p class="field-error" role="alert">${esc(note)}</p>
    <div class="actions sticky-actions">
      <button class="btn btn-primary btn-block" data-action="start" ${note || sidesNote() ? "disabled" : ""}>Start ${icon("arrow-right")}</button>
    </div>`;
}

const songRow = (id, isNew) => {
  const s = byId.get(id);
  return `<li class="song ${isNew ? "is-new" : ""}"><span class="year d${s.decade}">${s.year}</span><span><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></li>`;
};

const scoreOf = (p) =>
  game.mode === "team"
    ? `<span class="score lives" role="img" aria-label="${plural(game.lives, "life", "lives")} left">${[...Array(LIVES)].map((_, i) => `<span class="${i < game.lives ? "" : "is-lost"}">${icon("heart")}</span>`).join("")}</span>`
    : `<span class="score">${plural(points(p), "point")}</span>`;

function slotLabel(line, i) {
  const y = (k) => byId.get(line[k]).year;
  if (i === 0) return `Before ${y(0)}`;
  if (i === line.length) return `After ${y(i - 1)}`;
  return y(i - 1) === y(i) ? `Also ${y(i)}` : `Between ${y(i - 1)} and ${y(i)}`;
}

/* ----- The table: how a game looks on a computer -----
   The cards lie next to each other on a green table, oldest on the left. A card keeps its data-key when the screen
   changes, so move() can let it travel from its old place to the new one. */

const wide = matchMedia("(min-width: 900px) and (min-height: 480px)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const onTable = () => wide.matches && ["turn", "result", "end"].includes(view);

const mysteryFace = `<div class="tc-front"><b>Rewind</b><span>${REEL}<i>?</i>${REEL}</span></div>`;
const yearFace = (s) => `<div class="tc-back d${s.decade}"><b>${s.year}</b><strong>${esc(s.title)}</strong><small>${esc(s.artist)}</small></div>`;
const tableCard = (id) => `<li class="tc" data-key="${id}">${yearFace(byId.get(id))}</li>`;
const hiddenCard = (tag = "li") => `<${tag} class="tc is-hero" data-key="${game.song}">${mysteryFace}</${tag}>`;

// Every line at a glance. The years are short, because eight of them have to fit.
function board() {
  const small = game.players.length > 4;
  // What just changed waits until the card has turned over.
  const late = (p) => view === "result" && game.result?.right && p === player();
  return `<ul class="board" style="--cols:${small ? 4 : game.players.length}">${game.players
    .map((p, i) => `<li class="${p.team === undefined ? "" : `t${p.team}`} ${i === game.turn && !game.done ? "is-up" : ""}"><p>${teamDot(p.team)}<b>${esc(p.name)}</b><span class="${late(p) ? "is-late" : ""}">${game.mode === "team" ? scoreOf(p) : `${points(p)}<small> / ${game.goal}</small>`}</span></p>
      ${small ? "" : `<div>${p.line.map((id) => `<i class="d${byId.get(id).decade} ${late(p) && id === game.song ? "is-late" : ""}">${String(byId.get(id).year).slice(2)}</i>`).join("")}${[...Array(p.stars)].map((_, k) => `<i class="is-star ${late(p) && game.result.exact && k === p.stars - 1 ? "is-late" : ""}">+1</i>`).join("")}</div>`}</li>`)
    .join("")}</ul>`;
}

function tableLine() {
  const p = player();
  const gap = (i) =>
    ui.slot === i
      ? hiddenCard()
      : `<li class="gap"><button type="button" data-action="slot" data-i="${i}" aria-label="${slotLabel(p.line, i)}">${icon("plus")}</button></li>`;
  return `<ol class="table-line" style="--n:${p.line.length + 1}">${gap(0)}${p.line.map((id, i) => tableCard(id) + gap(i + 1)).join("")}</ol>`;
}

const tablePile = (withCard) =>
  `<div class="pile" aria-hidden="true"><div class="tc">${mysteryFace}</div><div class="tc">${mysteryFace}</div>${withCard ? hiddenCard("div") : ""}</div>`;

const tableActions = () => `<div class="table-actions">
    <label class="exact" for="exact"><span>Know the exact year? <span class="opt">1 extra point</span></span>
      <input class="input" id="exact" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Year" value="${esc(ui.exact)}"></label>
    <button class="btn btn-primary" data-action="lock" ${ui.slot === null ? "disabled" : ""}>${ui.slot === null ? "Pick a place in the line" : `Lock it in: ${slotLabel(player().line, ui.slot).toLowerCase()}`}</button>
    <button class="btn btn-text" data-action="skip">Skip this song</button>
  </div>`;

function tableTurn() {
  const p = player();
  return `${board()}
    <section class="felt">
      <div class="felt-top">
        <div class="felt-say"><h1>${game.mode === "team" ? "What year is this?" : `${teamDot(p.team)}${esc(p.name)}'s turn`}</h1>
          <p>${holder(p) ? `<b>${esc(holder(p))}</b> decides. The whole team can help.` : "Play the song, then tap a place in the line."}</p></div>
        ${tape(game.song, "Mystery song")}
        ${tablePile(ui.slot === null)}
      </div>
      ${tableLine()}
      ${tableActions()}
    </section>`;
}

function tableResult(line, next) {
  const r = game.result;
  const p = player();
  const s = byId.get(game.song);
  const hero = `<li class="tc is-hero is-reveal ${r.right ? "is-right" : "is-wrong"}" data-key="${s.id}"><div class="tc-turn">${mysteryFace}${yearFace(s)}</div><span class="tc-mark">${icon(r.right ? "check" : "x")}</span></li>`;
  let cards;
  if (r.right) cards = p.line.map((id) => (id === s.id ? hero : tableCard(id))).join("");
  else {
    let home = p.line.findIndex((id) => byId.get(id).year > s.year);
    if (home < 0) home = p.line.length;
    const at = r.slot ?? home;
    cards = [...p.line, null].map((id, i) => `${i === home && at !== home ? `<li class="home"><span>${s.year}</span></li>` : ""}${i === at ? hero : ""}${id ? tableCard(id) : ""}`).join("");
  }
  return `${board()}
    <section class="felt" data-right="${r.right}">
      <div class="felt-top">
        <div class="felt-say is-late"><p class="verdict" tabindex="-1" role="status">${line}</p>${credit(s)}</div>
        <div class="is-late">${answer(s)}</div>
        ${tablePile(false)}
      </div>
      <ol class="table-line is-result" style="--n:${p.line.length + (r.right ? 0 : 1)}">${cards}</ol>
      <div class="table-actions"><button class="btn btn-primary" data-action="next">${next} ${icon("arrow-right")}</button></div>
    </section>`;
}

// Runs an update and lets every card travel to its new place. New cards are dealt one after the other.
function move(update) {
  const old = new Map([...root.querySelectorAll("[data-key]")].map((el) => [el.dataset.key, el.getBoundingClientRect()]));
  update();
  if (calm.matches || !onTable()) return;
  let fresh = 0;
  for (const el of root.querySelectorAll("[data-key]")) {
    const was = old.get(el.dataset.key);
    const is = el.getBoundingClientRect();
    const hero = el.classList.contains("is-hero");
    if (!was) {
      const from = hero ? "translate(0, -30px) rotate(-8deg)" : "translate(0, 40px) rotate(3deg)";
      el.animate([{ transform: from, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 460, delay: hero ? 260 : 45 * fresh++, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.15)", fill: "backwards" });
      continue;
    }
    const dx = was.left + was.width / 2 - is.left - is.width / 2;
    const dy = was.top + was.height / 2 - is.top - is.height / 2;
    const k = was.width / is.width;
    if (Math.abs(dx) + Math.abs(dy) < 1 && Math.abs(k - 1) < 0.01) continue;
    const steps = [{ transform: `translate(${dx}px, ${dy}px) scale(${k})` }, { transform: "none" }];
    // The card in your hand is lifted on its way.
    if (hero) steps.splice(1, 0, { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 34}px) scale(${(k + 1) / 2 + 0.1}) rotate(${dx > 0 ? -5 : 5}deg)`, offset: 0.5 });
    el.animate(steps, { duration: hero ? 560 : 420, easing: hero ? "ease-in-out" : "cubic-bezier(0.2, 0.8, 0.2, 1)" });
  }
}

function confetti(from, count, delay = 0) {
  if (calm.matches || !from) return;
  const box = from.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const bit = document.createElement("i");
    bit.className = `confetti d${i % 9}`;
    bit.style.left = `${box.left + box.width / 2}px`;
    bit.style.top = `${box.top + box.height / 2}px`;
    document.body.append(bit);
    const angle = Math.random() * Math.PI * 2;
    const far = 90 + Math.random() * (count > 40 ? 420 : 150);
    const x = Math.cos(angle) * far;
    const y = Math.sin(angle) * far * 0.8 - 70;
    const spin = Math.random() * 720 - 360;
    bit.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.4)", opacity: 1 },
        { transform: `translate(${x}px, ${y}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.45, easing: "ease-in" },
        { transform: `translate(${x * 1.15}px, ${y + 240}px) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: 1300 + Math.random() * 700, delay, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)", fill: "both" }
    ).onfinish = () => bit.remove();
  }
}

wide.addEventListener("change", () => ["turn", "result", "end", "intro"].includes(view) && render({ keepScroll: true }));

function renderTurn() {
  if (wide.matches) return tableTurn();
  const p = player();
  const slot = (i) => `<li><button class="slot" type="button" data-action="slot" data-i="${i}" aria-pressed="${ui.slot === i}">${ui.slot === i ? "Here: " : ""}${slotLabel(p.line, i)}</button></li>`;
  return `
    <div class="turn-head"><h1>${game.mode === "team" ? "What year is this?" : `${teamDot(p.team)}${esc(p.name)}'s turn`}</h1>${scoreOf(p)}</div>
    ${holder(p) ? `<p class="holder"><b>${esc(holder(p))}</b> holds the phone. The whole team can help.</p>` : ""}
    ${tape(game.song, "Mystery song")}
    <div><div class="line-ends"><span>Where does it go?</span><span>Oldest first</span></div></div>
    <ol class="line">${slot(0)}${p.line.map((id, i) => songRow(id) + slot(i + 1)).join("")}</ol>
    <label class="exact" for="exact"><span>Know the exact year? <span class="opt">1 extra point</span></span>
      <input class="input" id="exact" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Year" value="${esc(ui.exact)}"></label>
    <div class="actions sticky-actions">
      <button class="btn btn-primary btn-block" data-action="lock" ${ui.slot === null ? "disabled" : ""}>${ui.slot === null ? "Pick a place first" : "Lock it in"}</button>
      <button class="btn btn-text" data-action="skip">Skip this song</button>
    </div>`;
}

function answer(s) {
  return `<div class="answer d${s.decade}"><div class="big-year">${s.year}</div><h2>${esc(s.title)}</h2><p>${esc(s.artist)}</p>${s.single ? `<p class="note">On the album in ${s.year}, a single in ${s.single}.</p>` : ""}</div>`;
}

const credit = (s) =>
  `<p class="credit center">Clip from <a href="https://music.apple.com/it/song/${s.track}" target="_blank" rel="noopener">Apple Music</a>. Whole song on <a href="https://music.youtube.com/search?q=${encodeURIComponent(`${s.title} ${s.artist}`)}" target="_blank" rel="noopener">YouTube Music</a>.</p>`;

function renderResult() {
  const r = game.result;
  const p = player();
  const over = isOver();
  const next = game.players[(game.turn + 1) % game.players.length];
  const nextHolder = holder(next, game.round + (game.turn === game.players.length - 1 ? 1 : 0));
  const line = r.right ? (r.exact ? "Exact year! 2 points." : "Right! The song is yours.") : game.mode === "team" ? (game.lives ? `Wrong place. ${plural(game.lives, "life", "lives")} left.` : "Wrong place. That was the last life.") : "Wrong place. The song is gone.";
  if (wide.matches) return tableResult(line, over ? "See how it ended" : game.mode === "team" ? "Next song" : `Next: ${nextHolder ? `${esc(nextHolder)}, ` : ""}${esc(next.name)}`);
  return `
    <p class="verdict" tabindex="-1" role="status">${icon(r.right ? "check-circle" : "x")} ${line}</p>
    ${answer(byId.get(game.song))}
    ${credit(byId.get(game.song))}
    <div class="turn-head"><h2>${game.mode === "team" ? "Your line" : `${teamDot(p.team)}${esc(p.name)}'s line`}</h2>${scoreOf(p)}</div>
    <ol class="line">${p.line.map((id) => songRow(id, id === game.song)).join("")}</ol>
    <div class="actions sticky-actions"><button class="btn btn-primary btn-block" data-action="next">${over ? "See how it ended" : game.mode === "team" ? "Next song" : `Pass the phone to ${next.members ? `${nextHolder ? `${esc(nextHolder)}, ` : "the "}${esc(next.name.toLowerCase())}` : esc(next.name)}`} ${icon("arrow-right")}</button></div>`;
}

function renderEnd() {
  const team = game.mode === "team";
  const p = game.players[0];
  const won = team && points(p) >= game.goal;
  const sorted = [...game.players].sort((a, b) => points(b) - points(a));
  return `
    <div class="winner"><span class="winner-icon">${icon(team && !won ? "cassette-tape" : "trophy")}</span>
      <p class="kicker">${team ? (won ? "You made it" : "Out of lives") : "Winner"}</p>
      <h1>${team ? `${points(p)} points` : esc(game.winners[0])}</h1>${sorted[0].members?.length ? `<p class="winner-names">${esc(sorted[0].members.join(", "))}</p>` : ""}</div>
    ${wide.matches ? board() : ""}
    ${team ? `<h2>Your line</h2><ol class="line">${p.line.map((id) => songRow(id)).join("")}</ol>` : wide.matches && sorted.length <= 4 ? "" : `<ol class="ranking">${sorted.map((x) => `<li><span>${teamDot(x.team)}${esc(x.name)}</span><span>${plural(points(x), "point")}</span></li>`).join("")}</ol>`}
    <div class="actions"><button class="btn btn-primary btn-block" data-action="again">Play again ${icon("arrow-right")}</button><button class="btn btn-ghost btn-block" data-action="go-setup">Change the game</button></div>`;
}

/* ----- With printed cards ----- */

function renderMystery() {
  const s = byId.get(ui.mystery);
  return `
    <h1 class="sr-only">Mystery song</h1>
    ${tape(s.id, `Card ${s.id}`)}
    ${ui.shown ? answer(s) + credit(s) : `<p class="hint center" style="margin-inline:auto">Place the card in your line. Then flip it to see if you're right.</p>`}
    <div class="actions">
      <button class="btn btn-ghost btn-block" data-action="go-how">${icon("question")} New here? How to play</button>
      <button class="btn btn-ghost btn-block" data-action="show">${icon("eye")} ${ui.shown ? "Hide the answer" : "Show the answer here"}</button>
      <button class="btn btn-text" data-action="go-code">Type another card's code</button>
      <p class="helper center">Next card: scan its code with your camera.</p>
    </div>`;
}

function renderCode() {
  return `
    <h1>Play a card</h1>
    <p class="hint">Scan the code on a card with your camera, or type the 3 characters printed below it.</p>
    <form class="stack" data-form="code" novalidate>
      <div class="field"><label class="label" for="code">Card code</label>
        <input class="input code-input" id="code" name="code" maxlength="3" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="K7Q" aria-describedby="code-err" ${ui.codeError ? 'aria-invalid="true"' : ""}>
        <p class="field-error" id="code-err" role="alert">${esc(ui.codeError)}</p></div>
      <div class="actions"><button class="btn btn-primary btn-block" type="submit">Get the song ${icon("arrow-right")}</button></div>
    </form>`;
}

/* The rules as a small animated scene. One card (Crazy in Love, 2003) goes through a whole turn, and you place it
   yourself. The scene stays in the page: a step only changes data-step, and CSS moves everything. */

const DEMO = SONGS.find((s) => s.title === "Crazy in Love");
const DEMO_LINE = [1984, 1999, 2013];
const DEMO_RIGHT = 2; // between 1999 and 2013
const DEMO_SLOTS = ["Before 1984", "Between 1984 and 1999", "Between 1999 and 2013", "After 2013"];
const DEMO_ROWS = [
  ["Red team", 0, [1984, 1991, 1999, 2003, 2006, 2010, 2013, 2017]],
  ["Blue team", 1, [1987, 1995, 1998, 2004, 2009, 2015]],
];
const STEPS = [
  ["Start your line", "Every player or team takes one card and turns it year side up. The other cards stay in a pile, code side up."],
  ["Scan a card", "Your turn: take the top card and don't look at the back. Point the phone's camera at the code and the song plays, without its title."],
  ["Now you: where does it go?", "Oldest on the left, newest on the right. Play the song, then tap a place in the line."],
  ["Turn it over", ""],
  ["Know the exact year?", "Say it out loud before you turn the card over. If you're right, take an extra card from the pile as a point."],
  ["First to 8 cards wins", "Finish the round, so everyone gets the same number of turns. In a team, talk it over and take turns with the phone."],
];
const yearCard = (y, cls = "", style = "") => `<div class="hw-card hw-year d${decadeOf(y)} ${cls}" style="${style}">${y}</div>`;

function demoText() {
  if (ui.step !== 3) return STEPS[ui.step][1];
  return ui.demoSlot === DEMO_RIGHT
    ? "It's from 2003, so it fits between 1999 and 2013. Right place: the card stays in your line."
    : "It's from 2003, so it belongs between 1999 and 2013. Wrong place: put the card away. It's the next player's turn.";
}

function renderHowTo() {
  const face = `<div class="hw-face">${front(DEMO)}</div>`;
  return `<section class="howto" aria-labelledby="howto-h">
      <h2 id="howto-h" ${view === "how" ? 'class="sr-only"' : ""}>${view === "how" ? "Step by step" : "How to play"}</h2>
      <div class="hw-scene" data-step="${ui.step}" data-slot="${ui.demoSlot ?? ""}" data-right="${ui.demoSlot === DEMO_RIGHT}">
        <div class="hw-art" aria-hidden="true">
          <div class="hw-pile">${face}${face}${face}<span>Pile</span></div>
          <div class="hw-phone"><i class="hw-lens"></i><div class="hw-notes">${icon("music-notes")}${icon("music-notes")}</div><b>Mystery song</b></div>
          <div class="hw-beam"></div>
          ${DEMO_LINE.map((y, k) => yearCard(y, `hw-l${k}`)).join("")}
          <div class="hw-hero"><div class="hw-flip">${face}<div class="hw-back d${DEMO.decade}"><b>${DEMO.year}</b><small>${esc(DEMO.title)}</small></div></div><span class="hw-mark hw-yes">${icon("check")}</span><span class="hw-mark hw-no">${icon("x")}</span></div>
          <div class="hw-bubble">"2003!"</div>
          <div class="hw-bonus">${face}<span>+1</span></div>
          <div class="hw-final">${DEMO_ROWS.map(([name, t, years], row) => `<div class="hw-row t${t}"><p>${teamDot(t)}${name}${row ? "" : icon("trophy")}</p><div>${years.map((y, k) => yearCard(y, "", `--k:${k + row * 2}`)).join("")}</div></div>`).join("")}</div>
        </div>
        <div class="hw-slots">${DEMO_SLOTS.map((l, k) => `<button type="button" data-action="demo-slot" data-i="${k}" aria-label="${l}">${icon("plus")}</button>`).join("")}</div>
        <button class="btn hw-play" type="button" data-action="demo-play"><span class="hw-play-icon">${icon("play")}</span><span class="hw-play-label">Play</span></button>
      </div>
      <div class="hw-text" aria-live="polite">
        <p class="hw-count">Step ${ui.step + 1} of ${STEPS.length}</p>
        <h3>${STEPS[ui.step][0]}</h3>
        <p>${demoText()}</p>
      </div>
      <div class="hw-nav">
        <button class="btn btn-ghost" type="button" data-action="demo-back" ${ui.step ? "" : "disabled"}>${icon("arrow-left")} Back</button>
        <div class="hw-dots" aria-hidden="true">${STEPS.map((_, k) => `<i class="${k === ui.step ? "is-now" : ""}"></i>`).join("")}</div>
        <button class="btn btn-ghost" type="button" data-action="demo-next">${ui.step === STEPS.length - 1 ? "Again" : "Next"} ${icon("arrow-right")}</button>
      </div>
    </section>`;
}

// Moves the scene without drawing it again, so the cards travel instead of jumping.
function showStep(step, slot = ui.demoSlot) {
  ui.step = step;
  ui.demoSlot = step < 3 ? null : step === 3 ? (slot ?? DEMO_RIGHT) : DEMO_RIGHT;
  if (step < 2 || step > 3) stopClip();
  const box = root.querySelector(".howto");
  if (!box) return;
  const scene = box.querySelector(".hw-scene");
  scene.dataset.slot = ui.demoSlot ?? "";
  scene.dataset.right = ui.demoSlot === DEMO_RIGHT;
  scene.dataset.step = step;
  box.querySelector(".hw-count").textContent = `Step ${step + 1} of ${STEPS.length}`;
  box.querySelector(".hw-text h3").textContent = STEPS[step][0];
  box.querySelector(".hw-text p:last-child").textContent = demoText();
  box.querySelector('[data-action="demo-back"]').disabled = !step;
  box.querySelector('[data-action="demo-next"]').innerHTML = `${step === STEPS.length - 1 ? "Again" : "Next"} ${icon("arrow-right")}`;
  box.querySelectorAll(".hw-dots i").forEach((d, k) => d.classList.toggle("is-now", k === step));
}

const shortRules = () => `<details class="hw-short"><summary>All the rules in short</summary>
      <ol class="rules">
        <li>Each player or team takes one card and puts it year side up. That's the start of your line.</li>
        <li>On your turn, take a card from the pile without turning it over. Scan it and listen.</li>
        <li>Put it in your line where you think it belongs, oldest to newest. The same year can go on either side.</li>
        <li>Turn it over. Right place: keep it. Wrong place: put it away.</li>
        <li>Said the exact year out loud before turning it over? Take an extra card as a point.</li>
        <li>First to 8 cards wins, extra cards included. Finish the round, so everyone gets the same number of turns.</li>
        <li>In teams, one line per team: talk it over, and take turns with the phone. 2 to 4 teams works best.</li>
      </ol>
    </details>`;

// The rules on their own, for friends who just scanned a card. Nothing about printing here.
function renderHow() {
  return `
    <h1>How to play</h1>
    <p class="hint">Build a line of songs, from oldest to newest. First to 8 cards wins.</p>
    ${renderHowTo()}
    ${shortRules()}
    <div class="actions"><button class="btn btn-primary btn-block" data-action="close-how">${icon("arrow-left")} Back to the song</button></div>`;
}

function renderCards() {
  return `
    <h1>Play with cards</h1>
    <p class="hint">Print the cards once and keep them. You need one phone with internet to play the songs.</p>
    ${renderHowTo()}
    <div class="actions">
      <button class="btn btn-primary btn-block" data-action="go-print">${icon("printer")} Print the cards</button>
      <button class="btn btn-ghost btn-block" data-action="go-code">${icon("play")} Type a card's code</button>
    </div>
    ${shortRules()}`;
}

// How the paper turns, next to the printer choice: the most common printing mistake is the other edge.
function sheetFigure() {
  const cells = (cls) => [...Array(12)].map((_, k) => `<i class="${cls ? `d${[0, 2, 3, 1, 3, 0, 2, 1, 0, 3, 1, 2][k]}` : ""}"></i>`).join("");
  return ui.sides === "two"
    ? `<figure class="fig"><div class="fig-stage" aria-hidden="true"><div class="fig-sheet"><div class="fig-side fig-codes">${cells("")}</div><div class="fig-side fig-years">${cells("d")}</div></div></div>
        <figcaption><b>One sheet, two sides.</b> Codes on the front, years on the back. The paper turns like a page in a book, on its long edge.</figcaption></figure>`
    : `<figure class="fig"><div class="fig-stage" aria-hidden="true"><div class="fig-fold"><div class="fig-half fig-top"><i></i><b class="fig-paper"></b></div><div class="fig-half fig-low"><i class="d2">2003</i></div></div></div>
        <figcaption><b>One side only.</b> Cut out each pair and fold it backwards on the dotted line, with the print on the outside. The year ends up behind its own code.</figcaption></figure>`;
}

/* ---------- Printing ---------- */

const SIZES = {
  large: { mm: 62, cols: 3, rows: 4 },
  small: { mm: 47, cols: 4, rows: 6 },
};
const COUNTS = [60, 120, 0]; // 0 = every song in the pool

// A spread over the years, always the same for the same choices, so you can print a missing sheet again.
function printPick() {
  const byYear = new Map();
  for (const s of [...poolFor()].sort((a, b) => (a.id < b.id ? -1 : 1))) byYear.set(s.year, [...(byYear.get(s.year) || []), s]);
  const years = [...byYear.keys()].sort();
  const total = poolFor().length;
  const want = ui.count ? Math.min(ui.count, total) : total;
  const out = [];
  for (let round = 0; out.length < want; round++) for (const y of years) if (byYear.get(y)[round] && out.length < want) out.push(byYear.get(y)[round]);
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

const qrCache = new Map();
function qr(id) {
  if (!qrCache.has(id)) {
    const code = window.qrcode(0, "M");
    code.addData(`${HOME}#${id}`);
    code.make();
    const n = code.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (code.isDark(r, c) && (c === 0 || !code.isDark(r, c - 1))) {
          let w = 1;
          while (c + w < n && code.isDark(r, c + w)) w++;
          d += `M${c + 3} ${r + 3}h${w}v1h-${w}z`;
        }
    qrCache.set(id, `<svg class="rc-qr" viewBox="0 0 ${n + 6} ${n + 6}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="#000"/></svg>`);
  }
  return qrCache.get(id);
}

// Italian songs carry a small flag on the code side: you can leave them out without seeing an answer.
const FLAG = `<i class="rc-flag"></i>`;
const front = (s, style = "") =>
  `<div class="rc rc-front" style="${style}"><div class="rc-in"><div class="rc-name">Rewind${s.set === 1 ? FLAG : ""}</div><div class="rc-mid">${REEL}${qr(s.id)}${REEL}</div><div class="rc-foot"><span>Scan and listen</span><b>${s.id}</b></div></div></div>`;
const back = (s, style = "") =>
  `<div class="rc rc-back" style="${style}"><div class="rc-in ${ui.look === "color" ? `d${s.decade}` : ""}"><div class="rc-artist"><span>${esc(s.artist)}</span></div><div class="rc-year">${s.year}</div><div class="rc-title"><span>${esc(s.title)}</span></div><div class="rc-id">${s.id}</div></div></div>`;

function sheets(songs) {
  const { mm, cols, rows } = SIZES[ui.size];
  const x0 = (210 - cols * mm) / 2;
  const at = (c, r, y0, extra = "") => `--s:${mm}mm;left:${x0 + c * mm}mm;top:${y0 + r * mm}mm;${extra}`;
  const out = [];
  if (ui.sides === "two") {
    const y0 = (296 - rows * mm) / 2;
    for (let i = 0; i < songs.length; i += cols * rows) {
      const page = songs.slice(i, i + cols * rows);
      out.push(page.map((s, k) => front(s, at(k % cols, Math.floor(k / cols), y0))).join(""));
      // Mirrored left to right, so each answer lands behind its own code when flipped on the long edge.
      out.push(page.map((s, k) => back(s, at(cols - 1 - (k % cols), Math.floor(k / cols), y0))).join(""));
    }
  } else {
    // Front above back: fold along the dotted line, then laminate.
    const pairs = Math.floor(rows / 2);
    const y0 = (296 - pairs * 2 * mm) / 2;
    for (let i = 0; i < songs.length; i += cols * pairs) {
      const page = songs.slice(i, i + cols * pairs);
      out.push(
        page.map((s, k) => {
            const c = k % cols, r = Math.floor(k / cols) * 2;
            return front(s, at(c, r, y0, "transform:rotate(180deg)")) + back(s, at(c, r + 1, y0));
          }).join("") +
          [...Array(pairs)].map((_, p) => `<div class="fold" style="left:${x0}mm;width:${cols * mm}mm;top:${y0 + (p * 2 + 1) * mm}mm"></div>`).join("")
      );
    }
  }
  return out.map((s) => `<div class="sheet ${ui.look === "mono" ? "mono" : ""}">${s}</div>`);
}

const paper = (n) => {
  const { cols, rows } = SIZES[ui.size];
  return Math.ceil(n / (ui.sides === "two" ? cols * rows : cols * Math.floor(rows / 2)));
};

function renderPrint() {
  const total = poolFor().length;
  const n = ui.count ? Math.min(ui.count, total) : total;
  const sample = SONGS.find((s) => s.title === "Billie Jean") || SONGS[0];
  return `
    <h1>Print the cards</h1>
    <p class="hint">The code is on the front, the year on the back. Printing shows the answers, so don't read along!</p>
    ${songPicker()}
    ${ui.sets & 2 ? `<p class="helper flag-note">${FLAG}<span>Italian songs have this flag on the front, so you can leave them out when you play with international friends.</span></p>` : ""}
    <fieldset class="seg"><legend class="label">How many cards?</legend>
      ${seg("count", COUNTS.map((c) => [c, c ? String(c) : `All ${total}`]), ui.count, "count")}
      <p class="helper">60 is enough for up to 5 players or teams. Smaller sets are spread evenly over the years.</p></fieldset>
    <fieldset class="seg"><legend class="label">Card size</legend>
      ${seg("size", [["large", "6 cm, 12 a page"], ["small", "4.7 cm, 24 a page"]], ui.size, "size")}</fieldset>
    <fieldset class="seg"><legend class="label">Printer</legend>
      ${seg("sides", [["two", "Prints both sides"], ["fold", "One side only"]], ui.sides, "sides")}
      <p class="helper">${ui.sides === "two" ? 'In the print window, choose "Two-sided, flip on long edge". Try one sheet first.' : "Code and answer print next to each other. Fold each pair on the dotted line, then laminate."}</p>
      ${sheetFigure()}</fieldset>
    <fieldset class="seg"><legend class="label">Look</legend>
      ${seg("look", [["color", "Colour"], ["mono", "Black & white"]], ui.look, "look")}</fieldset>
    <div class="rc-preview ${ui.look === "mono" ? "mono" : ""}" aria-hidden="true">${front(sample)}${back(sample)}</div>
    <p class="helper"><b>Laminating:</b> cut the cards out first, lay them in the pouch with a finger's gap between them, laminate, then cut again and leave 3 mm of plastic all round.</p>
    <div class="actions"><button class="btn btn-primary btn-block" data-action="print" ${n ? "" : "disabled"}>${icon("printer")} Print ${plural(n, "card")} on ${plural(paper(n), "sheet")}</button></div>`;
}

function fitCards(scope) {
  for (const box of scope.querySelectorAll(".rc-title, .rc-artist")) {
    box.style.fontSize = "";
    const text = box.firstElementChild;
    let size = parseFloat(getComputedStyle(box).fontSize);
    const min = size * 0.55;
    while (size > min && (text.offsetHeight > box.clientHeight || text.offsetWidth > box.clientWidth || text.scrollWidth > box.clientWidth)) {
      size -= 0.4;
      box.style.fontSize = `${size}px`;
    }
  }
}

async function printCards() {
  printRoot.innerHTML = sheets(printPick()).join("");
  if (document.fonts) {
    await Promise.all(["750 12px Bricolage", "800 12px Bricolage", "650 12px Figtree"].map((f) => document.fonts.load(f).catch(() => {})));
    await document.fonts.ready;
  }
  fitCards(printRoot);
  window.print();
}

/* ---------- Rendering ---------- */

const screens = { intro: renderIntro, setup: renderSetup, turn: renderTurn, result: renderResult, end: renderEnd, mystery: renderMystery, code: renderCode, cards: renderCards, how: renderHow, print: renderPrint };

function render({ focus, keepScroll } = {}) {
  document.body.classList.toggle("is-table", onTable());
  bar.innerHTML = renderBar();
  root.innerHTML = `<div class="screen" data-screen="${view}">${screens[view]()}</div>`;
  if (keepScroll) root.firstElementChild.style.animation = "none";
  const target = (focus && root.querySelector(focus)) || (!keepScroll && root.querySelector("h1, .verdict"));
  if (target) {
    if (/^(H1|P)$/.test(target.tagName)) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }
  if (!keepScroll) window.scrollTo(0, 0);
  if (view === "print") fitCards(root);
}

function go(v, opts) {
  if (!["turn", "result", "mystery"].includes(v)) stopClip();
  move(() => {
    view = v;
    render(opts);
  });
}

const dialog = document.getElementById("confirm");
function confirmBox({ title, body, ok }) {
  return new Promise((resolve) => {
    if (!dialog?.showModal) return resolve(window.confirm(`${title}\n\n${body}`));
    dialog.querySelector("[data-title]").textContent = title;
    dialog.querySelector("[data-body]").textContent = body;
    dialog.querySelector("[data-ok]").textContent = ok;
    dialog.querySelector("[data-cancel]").textContent = "Cancel";
    dialog.returnValue = "";
    dialog.showModal();
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
  });
}

const pick = (key, num) => (el) => {
  ui[key] = num ? Number(el.value) : el.value;
  render({ focus: `input[name="${el.name}"][value="${el.value}"]`, keepScroll: true });
};
const flip = (key) => (el) => {
  ui[key] ^= Number(el.value);
  render({ focus: `input[name="${el.name}"][value="${el.value}"]`, keepScroll: true });
};

const savePeople = () => store.set(KEY_PEOPLE, ui.people);
function smallestTeam() {
  const sizes = [...Array(ui.teams)].map((_, t) => teamOf(t).length);
  return sizes.indexOf(Math.min(...sizes));
}

const actions = {
  "demo-next": () => showStep((ui.step + 1) % STEPS.length),
  "demo-back": () => showStep(Math.max(0, ui.step - 1)),
  "demo-slot": (el) => showStep(3, Number(el.dataset.i)),
  "demo-play": () => {
    if (clip.id !== DEMO.id) loadClip(DEMO.id);
    toggleClip(DEMO.id);
  },
  "go-intro": () => go("intro"),
  "go-setup": () => go("setup"),
  // Its own step in the browser's history, so the phone's back button returns to the song too.
  "go-how": () => {
    ui.step = 0;
    ui.demoSlot = null;
    history.pushState({ how: true }, "");
    go("how");
  },
  "close-how": () => history.back(),
  "go-cards": () => {
    ui.step = 0;
    ui.demoSlot = null;
    go("cards");
  },
  "go-print": () => go("print"),
  "go-code": () => {
    ui.codeError = "";
    go("code", { focus: "#code" });
  },
  resume: () => go(game.result ? "result" : "turn"),
  play: (el) => toggleClip(el.dataset.id),
  mode: pick("mode"),
  goal: pick("goal", true),
  count: pick("count", true),
  size: pick("size"),
  sides: pick("sides"),
  look: pick("look"),
  set: flip("sets"),
  mask: (el) => flip(maskKey())(el),
  remove: (el) => {
    ui.names.splice(Number(el.dataset.i), 1);
    store.set(KEY_NAMES, ui.names);
    render({ focus: "#name", keepScroll: true });
  },
  teams: (el) => {
    ui.teams = Number(el.value);
    ui.people.filter((x) => x.team >= ui.teams).forEach((x) => (x.team = smallestTeam()));
    savePeople();
    render({ focus: `input[name="teams"][value="${ui.teams}"]`, keepScroll: true });
  },
  move: (el) => {
    const x = ui.people[Number(el.dataset.i)];
    x.team = (x.team + 1) % ui.teams;
    savePeople();
    render({ focus: `.team-name[data-i="${el.dataset.i}"]`, keepScroll: true });
  },
  drop: (el) => {
    ui.people.splice(Number(el.dataset.i), 1);
    savePeople();
    render({ focus: "#name", keepScroll: true });
  },
  "shuffle-teams": () => {
    ui.people = shuffle(ui.people).map((x, i) => ({ ...x, team: i % ui.teams }));
    savePeople();
    render({ focus: '[data-action="shuffle-teams"]', keepScroll: true });
  },
  start: async () => {
    if (setupNote() || sidesNote()) return;
    if (game && !game.done && !(await confirmBox({ title: "Start a new game?", body: "The game you're in the middle of will be gone.", ok: "Start new game" }))) return;
    newGame();
    go("turn");
  },
  again: () => {
    ui.mode = game.mode;
    ui.goal = game.goal;
    if (game.mode === "race") ui.names = game.players.map((p) => p.name);
    if (game.mode === "teams") {
      ui.teams = game.players.length;
      ui.people = game.players.flatMap((p) => p.members.map((name) => ({ name, team: p.team })));
    }
    newGame(game.pool);
    go("turn");
  },
  slot: (el) => {
    ui.slot = Number(el.dataset.i);
    if (!onTable()) return render({ focus: `[data-action="slot"][data-i="${ui.slot}"]`, keepScroll: true });
    // Only the line, the pile and the buttons change, so the cassette keeps turning.
    move(() => {
      root.querySelector(".table-line").outerHTML = tableLine();
      root.querySelector(".pile").outerHTML = tablePile(false);
      root.querySelector(".table-actions").outerHTML = tableActions();
    });
    root.querySelector('[data-action="lock"]').focus({ preventScroll: true });
  },
  lock: () => {
    if (ui.slot === null || game.result) return;
    lockIn();
    if (navigator.vibrate) navigator.vibrate(game.result.right ? [30, 50, 30] : 120);
    go("result", { focus: ".verdict" });
    if (onTable() && game.result.right) confetti(root.querySelector(".tc.is-hero"), game.result.exact ? 40 : 18, 950);
  },
  skip: () => {
    game.deck.unshift(game.song);
    game.song = draw();
    ui.slot = null;
    ui.exact = "";
    stopClip();
    save();
    go("turn");
  },
  next: () => nextTurn(),
  show: () => {
    ui.shown = !ui.shown;
    render({ keepScroll: true, focus: '[data-action="show"]' });
  },
  print: () => printCards(),
};

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el || el.disabled || el.matches("input")) return;
  e.preventDefault();
  actions[el.dataset.action]?.(el);
});
root.addEventListener("change", (e) => {
  if (e.target.matches("input[data-action]")) actions[e.target.dataset.action]?.(e.target);
});
root.addEventListener("input", (e) => {
  if (e.target.id === "exact") {
    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4);
    ui.exact = e.target.value;
  }
  if (e.target.id === "code") e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
});
root.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.dataset.form === "name") {
    const name = form.name.value.replace(/\s+/g, " ").trim();
    const teams = ui.mode === "teams";
    const taken = teams ? ui.people.map((x) => x.name) : ui.names;
    ui.nameError = "";
    if (!name) ui.nameError = "Type a name first.";
    else if (taken.some((n) => n.toLowerCase() === name.toLowerCase())) ui.nameError = `${name} is already playing.`;
    else if (teams && taken.length >= MAX_PEOPLE) ui.nameError = `${MAX_PEOPLE} names is the most.`;
    else if (!teams && taken.length >= MAX_PLAYERS) ui.nameError = `${MAX_PLAYERS} is the most. Pick Teams above instead.`;
    else if (teams) {
      ui.people.push({ name, team: smallestTeam() });
      savePeople();
    } else {
      ui.names.push(name);
      store.set(KEY_NAMES, ui.names);
    }
    render({ focus: "#name", keepScroll: true });
  }
  if (form.dataset.form === "code") openCard(form.code.value);
});

/* ---------- Scanned cards: …/rewind/#K7Q ---------- */

function openCard(raw) {
  const id = String(raw).toUpperCase().trim();
  if (!byId.has(id)) {
    ui.codeError = "No card has that code. It's 3 characters, printed next to \"Scan and listen\".";
    go("code", { focus: "#code" });
    return;
  }
  ui.mystery = id;
  ui.shown = false;
  if (location.hash.slice(1) !== id) history.replaceState(null, "", `#${id}`);
  go("mystery");
}
const fromHash = () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id) openCard(id);
  return Boolean(id);
};
window.addEventListener("hashchange", fromHash);
window.addEventListener("popstate", () => {
  if (view === "how") go("mystery");
  else if (history.state?.how && ui.mystery) go("how"); // forward again
});
if (document.fonts) document.fonts.ready.then(() => view === "print" && fitCards(root));

if (!fromHash()) render();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("../../sw.js").catch(() => {});
})();
