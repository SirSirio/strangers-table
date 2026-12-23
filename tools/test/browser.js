// Opens the real pages in a test browser at http://local.test/, without a web server.
// Apple's clips are replaced by one second of silence; ctx.clip = "ok" | "moved" | "down" sets how they behave.
const { chromium } = require("playwright"); const path = require("path"), fs = require("fs"); const REPO = path.join(__dirname, "../.."), OUT = path.join(__dirname, "out/"); fs.mkdirSync(OUT, { recursive: true });
const T = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png" };
// a real 1-second wav, so the audio element behaves like it does with a clip
const wav = (() => { const n = 8000, b = Buffer.alloc(44 + n); b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40); b.fill(128, 44); return b; })();
exports.open = async (b, o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, reducedMotion: "reduce", ...o }); ctx.clip = "ok"; ctx.lookups = 0;
  await ctx.route("**/*", (r) => { const u = new URL(r.request().url());
    if (u.host === "local.test") { let f = path.join(REPO, u.pathname); if (f.endsWith("/")) f += "index.html"; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: T[path.extname(f)] || "application/octet-stream" }) : r.fulfill({ status: 404, body: "" }); }
    if (u.host.startsWith("audio-ssl")) return ctx.clip === "ok" || (ctx.clip === "moved" && u.pathname.includes("fixed")) ? r.fulfill({ body: wav, contentType: "audio/wav" }) : r.abort();
    if (u.host === "itunes.apple.com") { ctx.lookups++; return ctx.clip === "moved" ? r.fulfill({ json: { results: [{ previewUrl: "https://audio-ssl.itunes.apple.com/fixed.m4a" }] }, headers: { "access-control-allow-origin": "*" } }) : r.abort(); }
    return r.abort(); });
  const p = await ctx.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); return [p, ctx]; };
exports.OUT = OUT; exports.URL = "http://local.test/games/rewind/index.html"; exports.BINGO = "http://local.test/games/music-bingo/index.html"; exports.chromium = chromium;
exports.click = (p, s) => p.$eval(s, (e) => e.click());
