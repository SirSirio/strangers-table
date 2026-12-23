// Odd Word Out: checks the word list for everything a script can check.
// Whether two words feel close enough is a human job: see docs/odd-word-out.md.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { window: {} };
for (const f of ["words.js", "words-it.js"]) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../games/odd-word-out", f), "utf8"), ctx);
const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, "");
const stem = (w) => w.replace(/(ing|es|s)$/, "");
const parts = (s) => norm(s).split(" ").filter((w) => w.length > 2 && !["the", "and", "your", "del", "della", "dei", "con", "per", "alla", "una", "che"].includes(w)).map(stem);
const problems = [];
for (const [lang, PAIRS] of Object.entries(ctx.window.OW_WORDS)) {
const seen = new Map();
for (const [level, list] of Object.entries(PAIRS)) for (const entry of list) {
  const [a, b, hint] = entry, where = `${lang} ${level}: ${entry.join(" / ")}`;
  if (entry.length !== 3 || entry.some((x) => typeof x !== "string" || !x.trim() || x !== x.trim())) problems.push(`${where}: needs three texts`);
  for (const w of [a, b]) {
    if (seen.has(norm(w))) problems.push(`${where}: "${w}" is already in ${seen.get(norm(w))}`);
    seen.set(norm(w), where);
    if (w.length > 24) problems.push(`${where}: "${w}" is too long for the card`);
    if (["lemon", "lime", "orange", "pear", "limone", "arancia", "pera"].includes(norm(w))) problems.push(`${where}: "${w}" is an example in the app`);
    if (parts(hint).some((h) => parts(w).some((x) => x === h || (h.length > 3 && x.includes(h)) || (x.length > 3 && h.includes(x))))) problems.push(`${where}: the hint gives away "${w}"`);
  }
  if (parts(a).some((x) => parts(b).includes(x))) problems.push(`${where}: the two words share a word`);
}
console.log(lang, Object.entries(PAIRS).map(([l, x]) => `${l} ${x.length}`).join(", "), `(${seen.size} words)`);
}
console.log(problems.length ? problems.join("\n") : "no problems");
process.exit(problems.length ? 1 : 0);
