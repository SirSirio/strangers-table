// Music Bingo: plays one game in the app and in the saved DJ file side by side.
// "leaks" must be empty, "mism" 0, "reopened" and "persisted" true.
const { chromium } = require("playwright"); const path = require("path"), fs = require("fs"); const REPO = path.join(__dirname, "../.."), OUT = path.join(__dirname, "out/"); fs.mkdirSync(OUT, { recursive: true });
(async () => { const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.route("http://local.test/**", (r) => { const p = path.join(REPO, new URL(r.request().url()).pathname); r.fulfill({ path: p, contentType: { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" }[path.extname(p)] || "text/html" }); });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); const C = (pg, s) => pg.$eval(s, (e) => e.click());
  await p.goto("http://local.test/games/music-bingo/index.html"); await C(p, '[data-action="go-setup"]'); await C(p, 'input[name="set"][value="2"]'); await C(p, '[data-action="create"]');
  const [dl] = await Promise.all([p.waitForEvent("download"), C(p, '[data-action="save-playlist"]')]); const f = OUT + dl.suggestedFilename(); await dl.saveAs(f);
  const src = fs.readFileSync(f, "utf8"); const order = await p.evaluate(() => { const h = JSON.parse(localStorage["st.mb.host.v1"]); return h.order.map((i) => window.MB_DATA.SONGS[i].title); });
  const q = await ctx.newPage(); q.on("pageerror", (e) => errs.push("file " + e.message)); await q.goto("file://" + f);
  const visible = await q.evaluate(() => document.querySelector("main").innerText + document.querySelector("main").innerHTML);
  const leaks = order.filter((t) => t.length > 5 && (src.includes(t) || visible.includes(t)));
  await C(p, '[data-action="go-call"]'); let mism = 0, wins = []; const E = (pg, no) => pg.evaluate((n) => n, no);
  for (let i = 0; i < 45; i++) {
    await C(p, '[data-action="next"]'); await C(q, "#next");
    if ((await p.textContent("#now-title")) !== (await q.textContent("#song h1"))) mism++;
    if (i % 4 && i < 38) continue;
    for (let no = 1; no <= 15; no++) {
      await q.fill("#no", String(no)); await C(q, "#check button"); const w2 = !!(await q.$("#win"));
      if (no % 5 === 1 || w2) { await C(p, '[data-action="go-check"]'); await p.fill("#check-no", String(no)); await C(p, 'form[data-form="check"] button'); const w1 = !!(await p.$('[data-action="confirm-win"]')); if (w1 !== w2) mism++; if (w1) { await C(p, '[data-action="confirm-win"]'); if (i === 12 || wins.length === 0) await q.screenshot({ path: OUT + "dj-check.png", fullPage: true }); await C(q, "#win"); wins.push([i + 1, no]); if (wins.length === 4) break; } else await C(p, '[data-action="go-call"]'); }
    }
    if (wins.length === 4) break; if (i === 8) await q.screenshot({ path: OUT + "dj-song.png" });
  }
  const again = await b.newContext(); await again.route("http://local.test/**", (r) => { const p = path.join(REPO, new URL(r.request().url()).pathname); r.fulfill({ path: p, contentType: { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" }[path.extname(p)] || "text/html" }); }); const z = await again.newPage(); await z.goto("http://local.test/games/music-bingo/index.html"); await C(z, '[data-action="go-reopen"]'); await z.fill("#reopen-code", dl.suggestedFilename().slice(12, 17)); await C(z, 'form[data-form="reopen"] button'); const reopened = JSON.stringify(await z.evaluate(() => JSON.parse(localStorage["st.mb.host.v1"]).order.map((i) => window.MB_DATA.SONGS[i].title))) === JSON.stringify(order); const before = await q.textContent("#winners"); await q.reload(); console.log({ leaks, reopened, mism, wins, persisted: before === (await q.textContent("#winners")), end: await q.textContent("#next"), errs }); await b.close(); })();
