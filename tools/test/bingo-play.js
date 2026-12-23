// Music Bingo: the buttons that play a song. Checks videos.js, what gets shared, the fallbacks and the saved playlist.
// Every line must say "ok". Pictures go to out/play-*.png.
const { open, click, chromium, OUT, BINGO } = require("./browser.js"); const fs = require("fs"), path = require("path");
global.window = {}; const G = path.join(__dirname, "../../games/music-bingo/"); require(G + "data.js"); require(G + "videos.js"); const { MB_DATA, MB_VIDEOS } = window;
let bad = 0; const ok = (what, yes, more = "") => { if (!yes) bad++; console.log(yes ? "ok  " : "FAIL", what, yes ? "" : more); };
const WATCH = "https://music.youtube.com/watch?v=", SEARCH = "https://music.youtube.com/search?q=";
const key = (s) => `${s.title}|${s.artist}`;
// Stands in for the phone's share sheet. window.shareFails is the name of the error to throw.
const stub = () => { window.shares = []; window.opened = []; window.open = (u) => { window.opened.push(u); return {}; }; Object.defineProperty(navigator, "share", { configurable: true, value: (d) => { window.shares.push(d); return window.shareFails ? Promise.reject(new DOMException("x", window.shareFails)) : Promise.resolve(); } }); };
const start = async (b, o = {}, share = true) => { const [p, ctx] = await open(b, { acceptDownloads: true, ...o }); if (share) await p.addInitScript(stub); await p.goto(BINGO); await click(p, '[data-action="go-setup"]'); await click(p, 'input[name="set"][value="2"]'); await click(p, '[data-action="create"]'); return [p, ctx]; };
const now = (p) => p.evaluate(() => { const h = JSON.parse(localStorage["st.mb.host.v1"]); const s = window.MB_DATA.SONGS[h.order[h.pos - 1]]; return { ...s, video: window.MB_VIDEOS[s.title + "|" + s.artist] }; });
const link = (p, sel) => p.$eval(sel, (a) => a.href);
const YT = '.play-links a', PLAY = '[data-action="play-song"]';

(async () => { const b = await chromium.launch(); const errs = [];
  // The list
  const keys = Object.keys(MB_VIDEOS), ids = Object.values(MB_VIDEOS), songs = new Set(MB_DATA.SONGS.map(key));
  ok("every key is a song", keys.every((k) => songs.has(k)), keys.filter((k) => !songs.has(k)));
  ok("every id has the right form", ids.every((i) => /^[A-Za-z0-9_-]{11}$/.test(i)));
  ok("no id twice", new Set(ids).size === ids.length);
  console.log(`     ${keys.length} of ${songs.size} songs have an id`);

  // With a share sheet
  const [p, ctx] = await start(b); await click(p, '[data-action="go-call"]');
  ok("nothing to play before the first song", !(await p.$(".play-links")));
  await click(p, '[data-action="next"]'); ok("helper line at first", !!(await p.$(".play-hint")));
  await p.evaluate(() => { window.shareFails = "AbortError"; }); await click(p, PLAY); await p.waitForTimeout(30);
  ok("closing the share sheet opens nothing", (await p.evaluate(() => window.opened.length)) === 0);
  await p.evaluate(() => { window.shareFails = "NotAllowedError"; }); await click(p, PLAY); await p.waitForTimeout(30);
  ok("another error opens the link", (await p.evaluate(() => window.opened.join())) === WATCH + (await now(p)).video);
  await p.evaluate(() => { window.shareFails = ""; window.shares = []; });
  let right = 0; const N = 12;
  for (let i = 0; i < N; i++) { const s = await now(p); await click(p, PLAY); await p.waitForTimeout(10); const d = (await p.evaluate(() => window.shares)).pop();
    if ((await p.textContent("#now-title")) === s.title && Object.keys(d).join() === "url" && d.url === WATCH + s.video && (await link(p, YT)) === d.url) right++; await click(p, '[data-action="next"]'); }
  ok("shares only the link of the song on screen", right === N, right);
  ok("helper line gone after sharing", !(await p.$(".play-hint")));
  ok("no Spotify left", !(await p.content()).includes("potify"));

  // A song without an id
  await p.evaluate(() => { for (const k in window.MB_VIDEOS) delete window.MB_VIDEOS[k]; }); await click(p, '[data-action="next"]'); const s0 = await now(p);
  ok("song without id: no share button, link is a search", !(await p.$(PLAY)) && (await link(p, YT)) === new URL(SEARCH + encodeURIComponent(`${s0.title} ${s0.artist}`)).href, await link(p, YT)); errs.push(...p.errs);

  // Without a share sheet
  const [q] = await start(b, {}, false); await click(q, '[data-action="go-call"]'); await click(q, '[data-action="next"]');
  ok("no share sheet: only the link and Copy", !(await q.$(PLAY)) && !(await q.$(".play-hint")) && (await q.$$(".play-links > *")).length === 2 && (await link(q, YT)) === WATCH + (await now(q)).video); errs.push(...q.errs);

  // The saved playlist, with one song that has no id
  const [w] = await start(b); const order = await w.evaluate(() => { const S = window.MB_DATA.SONGS, o = JSON.parse(localStorage["st.mb.host.v1"]).order.map((i) => S[i]); delete window.MB_VIDEOS[o[1].title + "|" + o[1].artist]; return o.map((s) => ({ ...s, video: window.MB_VIDEOS[s.title + "|" + s.artist] })); });
  const [dl] = await Promise.all([w.waitForEvent("download"), click(w, '[data-action="save-playlist"]')]); const f = OUT + "play-playlist.html"; await dl.saveAs(f); const src = fs.readFileSync(f, "utf8");
  ok("playlist source shows no title or id", !order.some((s) => (s.title.length > 5 && src.includes(s.title)) || (s.video && src.includes(s.video))));
  for (const share of [true, false]) { const d = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); d.on("pageerror", (e) => errs.push("file " + e.message)); if (share) await d.addInitScript(stub); await d.goto("file://" + f); if (!share) await d.evaluate(() => { delete Navigator.prototype.share; draw(); });
    let good = 0; const early = [];
    for (let i = 0; i < 6; i++) { // Without the song on screen and its counter: one song is called "Song 2".
      const html = await d.evaluate(() => { const m = document.querySelector("main").cloneNode(true); m.querySelector("#song").textContent = m.querySelector("#song").innerHTML.replace(/Song \d+ of \d+/, "").replace(...(S.pos ? [document.querySelector("#song h1").innerHTML, ""] : ["", ""])); return m.innerHTML; }); for (const s of order.slice(i)) if ((s.title.length > 5 && html.includes(s.title)) || (s.video && html.includes(s.video))) early.push(`${key(s)} at song ${i}, where the screen says ${await d.textContent("main")}`);
      await click(d, "#next"); const s = order[i], btn = await d.$("#play"), href = await link(d, "#links a");
      if (share && i === 0) { await d.setViewportSize({ width: 320, height: 640 }); await d.screenshot({ path: OUT + "play-playlist-320.png" }); }
      if (!s.video) { if (!btn && href.startsWith(SEARCH)) good++; continue; }
      if (!share) { if (!btn && href === WATCH + s.video) good++; continue; }
      await click(d, "#play"); await d.waitForTimeout(10); const x = (await d.evaluate(() => window.shares)).pop(); if (Object.keys(x).join() === "url" && x.url === WATCH + s.video && href === x.url) good++; }
    ok(`playlist ${share ? "with" : "without"} a share sheet`, good === 6 && !early.length, { good, early });
    if (share) ok("playlist: helper line gone after sharing", !(await d.$("#links .hint"))); await d.close(); }

  // Pictures, and nothing sticks out at 320 px
  for (const [name, o] of [["light", {}], ["dark", { colorScheme: "dark" }], ["320", { viewport: { width: 320, height: 640 } }], ["320-noshare", { viewport: { width: 320, height: 640 } }, false]].map(([n, o, s = true]) => [n, { ...o, s }])) { const { s, ...rest } = o; const [v] = await start(b, { deviceScaleFactor: 2, ...rest }, s); await click(v, '[data-action="go-call"]'); await click(v, '[data-action="next"]'); await v.waitForTimeout(200);
    const cut = await v.evaluate(() => [document.documentElement, ...document.querySelectorAll(".play-links, .play-links .btn")].filter((e) => e.scrollWidth > e.clientWidth + 1 || (e.matches(".btn") && e.getClientRects().length && e.offsetHeight > 56)).map((e) => e.className || e.tagName)); ok(`fits (${name})`, !cut.length, cut); await v.screenshot({ path: OUT + `play-${name}.png` }); errs.push(...v.errs); }
  ok("no script errors", !errs.length, errs); await b.close(); console.log(bad ? `${bad} FAILED` : "all ok"); process.exit(bad ? 1 : 0); })();
