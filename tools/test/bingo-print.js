// Bingo cards to PDF, with a check that titles fit: "over" and "wide" must be empty.
// node bingo-print.js [size 5|4] [designs] [color,mono] [cards]
const { chromium } = require("playwright"); const path = require("path"), fs = require("fs");
const REPO = path.join(__dirname, "../.."), OUT = path.join(__dirname, "out/"); fs.mkdirSync(OUT, { recursive: true });
const [size, designs, styles, count] = [Number(process.argv[2] || 5), (process.argv[3] || "jumper,candy,pandoro,classic").split(","), (process.argv[4] || "color,mono").split(","), process.argv[5] || "2"];
(async () => {
  const b = await chromium.launch();
  for (const d of designs) for (const st of styles) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route("http://local.test/**", (r) => { const p = path.join(REPO, new URL(r.request().url()).pathname); if (!fs.existsSync(p)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ path: p, contentType: { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".html": "text/html", ".svg": "image/svg+xml" }[path.extname(p)] || "application/octet-stream" }); });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://local.test/games/music-bingo/index.html"); await p.click('[data-action="go-setup"]');
    const C = (s) => p.$eval(s, (e) => e.click());
    await C('input[name="set"][value="2"]'); if (size === 4) await C('input[name="size"][value="4"]'); await C('[data-action="create"]'); await C('[data-action="go-print"]');
    await C(`input[name="pdesign"][value="${d}"]`); await C(`input[name="pstyle"][value="${st}"]`); await p.fill("#print-n", count);
    await p.waitForTimeout(200); if (size === 5) await p.screenshot({ path: OUT + `bingo-screen-${d}-${st}.png`, fullPage: true });
    await p.evaluate(() => { window.print = () => { window.__p = 1; }; }); await C('form[data-form="print"] button[type="submit"]'); await p.waitForFunction(() => window.__p);
    const rep = await p.evaluate(() => { const cells = [...document.querySelectorAll(".print-root .pc-c:not(.pc-free)")]; const T = (c) => c.querySelector(".pc-t"); const u = (a) => [...new Set(a)];
      return { cards: document.querySelectorAll(".print-root .fx, .print-root .pc").length, over: u(cells.filter((c) => { const r = c.getBoundingClientRect(), a = T(c).getBoundingClientRect(), z = c.querySelector(".pc-a").getBoundingClientRect(); return a.top < r.top - 1 || z.bottom > r.bottom + 1; }).map((c) => T(c).textContent)), wide: u(cells.filter((c) => [...c.querySelectorAll(".w")].some((w) => w.getBoundingClientRect().width > c.clientWidth)).map((c) => T(c).textContent)), minPt: Math.min(...cells.map((c) => parseFloat(getComputedStyle(T(c)).fontSize) * 0.75)).toFixed(1), small: u(cells.filter((c) => parseFloat(getComputedStyle(T(c)).fontSize) < 9.3).map((c) => T(c).textContent)).length }; });
    await p.pdf({ path: OUT + `bingo-${d}-${st}-${size}.pdf`, preferCSSPageSize: true, printBackground: true });
    console.log(d, st, size, JSON.stringify(rep), errs.join("|"), (fs.statSync(OUT + `bingo-${d}-${st}-${size}.pdf`).size / 1e6).toFixed(1) + "MB"); await ctx.close();
  }
  await b.close();
})();
