// Music Bingo: makes games in the real app and plays them song by song, to see that no two printed cards win together.
// "ties" must be 0 everywhere, "played" must show one winner per prize. Also prints wins spread, waiting time and speed.
// node bingo-ties.js [games per setting] [sets: 1 int, 2 ita, 3 both]   Run the three sets at the same time to save time.
const fs = require("fs"), path = require("path"); const t = require("./browser.js"); const GAMES = Number(process.argv[2] || 6);
const win = {}; new Function("window", fs.readFileSync(path.join(__dirname, "../../games/music-bingo/data.js"), "utf8"))(win);
const src = fs.readFileSync(path.join(__dirname, "../../games/music-bingo/game.js"), "utf8");
const { shuffle, seeded, hashStr } = new Function(src.slice(src.indexOf("function shuffle"), src.indexOf("const plural")) + "return { shuffle, seeded, hashStr }")();
// Own simple version of a game: cross out songs one by one.
function play(host, size, prizes, n) {
  const need = size === 5 ? 24 : 16, cards = [...Array(n)].map((_, i) => { const c = shuffle(host.order, seeded(hashStr(`${host.code}:${i + 1}`))).slice(0, need); if (size === 5) c.splice(12, 0, -1); return c; });
  const heard = new Set([-1]), wins = [], last = Array(n).fill(0); let prize = 0, wait = 0;
  host.order.forEach((id, k) => { if (prize >= prizes) return; heard.add(id); cards.forEach((c, i) => { if (c.includes(id)) { wait = Math.max(wait, k - last[i]); last[i] = k + 1; } });
    const goal = prize === prizes - 1 ? size : prize + 1; const got = cards.flatMap((c, i) => ([...Array(size)].filter((_, r) => c.slice(r * size, r * size + size).every((x) => heard.has(x))).length >= goal ? [i + 1] : []));
    if (got.length) { wins.push({ song: k + 1, got }); prize++; } });
  return { wins, wait }; }
(async () => { const b = await t.chromium.launch(); const [p] = await t.open(b); const C = (s) => t.click(p, s); let bad = 0;
  const make = async ({ sets, len, size, prizes, n }) => { await p.goto(t.BINGO); await p.evaluate(() => localStorage.clear()); await p.reload(); await C('[data-action="go-setup"]');
    if (sets === 2) { await C('input[name="set"][value="2"]'); await C('input[name="set"][value="1"]'); } if (sets === 3) await C('input[name="set"][value="2"]');
    await C(`input[name="len"][value="${len}"]`); if (len !== 3) await C(`input[name="size"][value="${size}"]`); await C(`input[name="prizes"][value="${prizes - 2}"]`); await p.fill("#cards-n", String(n));
    const ms = await p.evaluate(() => { const s = performance.now(); document.querySelector('[data-action="create"]').click(); return performance.now() - s; }); return { ms, host: await p.evaluate(() => JSON.parse(localStorage["st.mb.host.v1"])), note: await p.$eval(".share-meta", (e) => e.lastElementChild.textContent.trim()) }; };
  for (const sets of process.argv[3] ? [Number(process.argv[3])] : [1, 2, 3]) for (const [len, size, prizes] of [[3, 4, 4], [0, 5, 4], [0, 5, 5], [0, 4, 4], [1, 5, 4], [1, 5, 5]]) for (const n of [3, 5, 6, 10, 20, 60]) { if ([3, 5, 6, 60].includes(n) && sets !== 3) continue;
    let ties = 0, same = 0, wait = 0, ms = 0, fewer = 0, first = 0, end = 0; const codes = new Set();
    for (let i = 0; i < GAMES; i++) { const g = await make({ sets, len, size, prizes, n }); codes.add(g.host.code); const r = play(g.host, size, prizes, n); const tied = r.wins.filter((w) => w.got.length > 1).length; ties += tied; if (tied ? !g.note.includes("can tie") : !g.note.startsWith("No ties")) { bad++; console.log("wrong note", g.note); }
      same += prizes - new Set(r.wins.map((w) => w.got[0])).size; wait = Math.max(wait, r.wait); ms = Math.max(ms, g.ms); first += r.wins[0].song; end += r.wins.at(-1).song; for (const less of [1, 2, 3]) fewer += play(g.host, size, prizes, n - less).wins.some((w) => w.got.length > 1); }
    bad += ties; console.log(["-", "int", "ita", "both"][sets], `${[30, 45, 60, 20][len]} songs ${size}x${size} ${prizes} prizes ${n} cards | ties ${ties}, with 1-3 cards unused ${fewer}/${GAMES * 3}, repeat winners ${(same / GAMES).toFixed(1)}, longest wait ${wait}, first ${(first / GAMES).toFixed(1)}, end ${(end / GAMES).toFixed(1)}, codes ${codes.size}, ${Math.round(ms)} ms`); }
  // One game through the app's own check screen: every card, after every song.
  const g = await make({ sets: 1, len: 3, size: 4, prizes: 4, n: 8 }); await C('[data-action="go-call"]'); const played = [];
  for (let k = 0; k < 20 && played.length < 4; k++) { await C('[data-action="next"]'); const got = []; for (let no = 1; no <= 8; no++) { await C('[data-action="go-check"]'); await p.fill("#check-no", String(no)); await C('form[data-form="check"] button'); if (await p.$('[data-action="confirm-win"]')) got.push(no); await C('[data-action="go-call"]'); }
    if (got.length) { played.push([k + 1, got]); await C('[data-action="go-check"]'); await p.fill("#check-no", String(got[0])); await C('form[data-form="check"] button'); await C('[data-action="confirm-win"]'); } }
  if (played.length !== 4 || played.some((x) => x[1].length > 1)) bad++; console.log("played", JSON.stringify(played));
  // Undo keeps the order, so the game stays free of ties.
  await make({ sets: 1, len: 0, size: 5, prizes: 4, n: 10 }); const order = () => p.evaluate(() => { const h = JSON.parse(localStorage["st.mb.host.v1"]); return h.order.join() + h.pos; }); await C('[data-action="go-call"]'); await C('[data-action="next"]'); const before = await order(); await C('[data-action="next"]'); await C('[data-action="undo"]'); await C("#confirm [data-ok]"); await p.waitForTimeout(100); if ((await order()) !== before) { bad++; console.log("undo changed the order"); }
  // Many games in a row with the same settings are all different.
  const many = new Set(); await p.evaluate(() => localStorage.clear()); await p.reload(); for (let i = 0; i < 25; i++) { await C('[data-action="go-setup"]'); await C('input[name="len"][value="0"]'); await C('input[name="prizes"][value="3"]'); await C('[data-action="create"]'); many.add(await p.evaluate(() => JSON.parse(localStorage["st.mb.host.v1"]).code)); await p.goto(t.BINGO + "?" + i); } console.log("25 games in a row, different:", many.size); if (many.size !== 25) bad++;
  console.log(bad ? `FAILED: ${bad}` : "all good", p.errs); await b.close(); process.exit(bad ? 1 : 0); })();
