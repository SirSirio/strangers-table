// Festive artwork for printed cards. Each design draws an SVG in millimetres and says where the
// squares go; game.js puts the songs and texts on top. Squares stay light, so a pen cross shows.
(() => {
const DESIGNS = [
  { id: "jumper", label: "Christmas jumper", per: 2, dots: ["#ae1f2d", "#fff6e6", "#1f5a41"], hint: "A knitted red jumper with reindeer. Two cards per A4 sheet." },
  { id: "candy", label: "Candy cane", per: 2, dots: ["#c8202f", "#ffffff", "#1f5a41"], hint: "A candy cane frame with holly. Two cards per A4 sheet. Uses the least ink of the colour ones." },
  { id: "baubles", label: "Baubles", per: 1, dots: ["#1f5a41", "#c8202f", "#e3ab3a"], hint: "Every song is a bauble, every line is a garland. One card per A4 sheet." },
  { id: "pandoro", label: "Pandoro", per: 1, dots: ["#a81d2b", "#f3c766", "#ffffff"], hint: "The songs stacked in a pandoro, with icing sugar falling like snow. One card per A4 sheet." },
];

const RED = "#b3202d", DARK_RED = "#8c1521", GREEN = "#1f5a41", CREAM = "#fff6e6", GOLD = "#e3ab3a", INK = "#1b1613";
const n2 = (v) => (Math.round(v * 100) / 100).toString();

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pattern ids must be unique per card: a pattern inside a hidden preview doesn't print.
let serial = 0;
const uid = (name) => `fx-${name}-${++serial}`;

/* ---------- Shared bits ---------- */

const star = (x, y, r, fill, extra = "") => {
  const pts = [...Array(10)].map((_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.45 : r;
    return `${n2(x + q * Math.cos(a))} ${n2(y + q * Math.sin(a))}`;
  });
  return `<path d="M${pts.join("L")}Z" fill="${fill}" stroke-linejoin="round" ${extra}/>`;
};

// A holly leaf from (0,0) pointing right, with the usual spiky edge.
function leaf(x, y, len, angle, mono) {
  const w = len * 0.3;
  const top = "M0 0 Q.1 -.55 .2 -.75 Q.3 -.42 .42 -1 Q.52 -.5 .64 -.95 Q.72 -.42 .84 -.6 Q.9 -.2 1 0";
  const bot = "Q.9 .2 .84 .6 Q.72 .42 .64 .95 Q.52 .5 .42 1 Q.3 .42 .2 .75 Q.1 .55 0 0Z";
  const line = mono ? "#000" : "#123c2a";
  return `<g transform="translate(${n2(x)} ${n2(y)}) rotate(${n2(angle)}) scale(${n2(len)} ${n2(w)})">
    <path d="${top} ${bot}" fill="${mono ? "#fff" : GREEN}" stroke="${line}" stroke-width=".35" vector-effect="non-scaling-stroke" style="stroke-width:${mono ? 1.3 : 0.9}px"/>
    <path d="M.06 0H.92" fill="none" stroke="${mono ? "#000" : "#6fa588"}" vector-effect="non-scaling-stroke" style="stroke-width:1px"/></g>`;
}

const berry = (x, y, r, mono) =>
  `<circle cx="${n2(x)}" cy="${n2(y)}" r="${r}" fill="${mono ? "#000" : "#cf2434"}" ${mono ? "" : `stroke="${DARK_RED}" stroke-width=".25"`}/>
   <circle cx="${n2(x - r * 0.3)}" cy="${n2(y - r * 0.35)}" r="${n2(r * 0.25)}" fill="#fff"/>`;

const holly = (x, y, size, angle, mono) =>
  leaf(x, y, size, angle, mono) + leaf(x, y, size, angle + 78, mono) + leaf(x, y, size * 0.82, angle + 39 + 180, mono) +
  berry(x - size * 0.02, y - size * 0.1, n2(size * 0.1), mono) + berry(x + size * 0.12, y + size * 0.06, n2(size * 0.1), mono) + berry(x - size * 0.1, y + size * 0.08, n2(size * 0.1), mono);

// Fir branch along a curve: thousands of needles, grouped into three greens.
function garland(curve, { seed, mono, step = 0.55, len = 5.2, lights = true }) {
  const rand = rng(seed);
  const greens = mono ? ["#000"] : ["#174a34", "#2c7050", "#4b9068"];
  const paths = greens.map(() => "");
  let length = 0;
  for (let i = 1; i <= 100; i++) {
    const [ax, ay] = curve((i - 1) / 100), [bx, by] = curve(i / 100);
    length += Math.hypot(bx - ax, by - ay);
  }
  const count = Math.round(length / (mono ? step * 1.7 : step));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const [x, y] = curve(t);
    const [x2, y2] = curve(Math.min(1, t + 0.004));
    const [x0, y0] = curve(Math.max(0, t - 0.004));
    const dir = Math.atan2(y2 - y0, x2 - x0);
    for (const side of [-1, 1]) {
      const a = dir + side * (0.55 + rand() * 0.75);
      const l = len * (0.62 + rand() * 0.5);
      const g = Math.floor(rand() * greens.length);
      paths[g] += `M${n2(x)} ${n2(y)}l${n2(Math.cos(a) * l)} ${n2(Math.sin(a) * l)}`;
    }
  }
  let out = paths.map((d, i) => `<path d="${d}" stroke="${greens[i]}" stroke-width="${mono ? 0.28 : 0.62}" stroke-linecap="round" fill="none"/>`).join("");
  if (lights) {
    const bulbs = Math.round(length / 9.5);
    const cols = mono ? ["#fff"] : [GOLD, "#d8303f", "#fff1c9"];
    for (let i = 0; i < bulbs; i++) {
      const [x, y] = curve((i + 0.5) / bulbs);
      out += `<circle cx="${n2(x + (rand() - 0.5) * 2)}" cy="${n2(y + (rand() - 0.5) * 4)}" r="1.15" fill="${cols[i % cols.length]}" ${mono ? 'stroke="#000" stroke-width=".35"' : ""}/>`;
    }
  }
  return out;
}

const bow = (x, y, s, mono) => {
  const f = mono ? "#fff" : "#c8202f", d = mono ? "#000" : DARK_RED;
  return `<g transform="translate(${n2(x)} ${n2(y)}) scale(${s})" fill="${f}" stroke="${d}" stroke-width=".35" stroke-linejoin="round">
    <path d="M0 0C-2 4 -4 8 -7 11L-3.6 10.6 -2.6 13.6C0 9 1 4 0 0Z"/><path d="M0 0C2 4 4 8 7 11L3.6 10.6 2.6 13.6C0 9 -1 4 0 0Z"/>
    <path d="M0 0C-4 -6 -11 -7 -11 -1C-11 5 -4 3.5 0 0Z"/><path d="M0 0C4 -6 11 -7 11 -1C11 5 4 3.5 0 0Z"/>
    <path d="M-2 -.6C-5 -2.4 -8 -2.8 -8.6 -1M2 -.6C5 -2.4 8 -2.8 8.6 -1" fill="none"/>
    <rect x="-2" y="-2.2" width="4" height="4.4" rx="1.3"/></g>`;
};

// A small hanging bauble, only for decoration.
const ornament = (x, top, y, r, fill, mono) =>
  `<path d="M${x} ${top}V${n2(y - r)}" stroke="${mono ? "#000" : "#f0c869"}" stroke-width=".3"/>
   <rect x="${n2(x - r * 0.25)}" y="${n2(y - r - r * 0.26)}" width="${n2(r * 0.5)}" height="${n2(r * 0.34)}" rx=".3" fill="${mono ? "#000" : GOLD}"/>
   <circle cx="${x}" cy="${y}" r="${r}" fill="${mono ? "#fff" : fill}" ${mono ? 'stroke="#000" stroke-width=".4"' : ""}/>
   <path d="M${n2(x - r * 0.93)} ${n2(y + r * 0.1)}q${n2(r * 0.93)} ${n2(r * 0.55)} ${n2(r * 1.86)} 0" fill="none" stroke="${mono ? "#000" : CREAM}" stroke-width="${n2(r * 0.12)}"/>
   ${mono ? "" : `<path d="M${n2(x - r * 0.55)} ${n2(y - r * 0.25)}a${n2(r * 0.6)} ${n2(r * 0.6)} 0 0 1 ${n2(r * 0.35)} ${n2(-r * 0.38)}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="${n2(r * 0.14)}" stroke-linecap="round"/>`}`;

// A paper gift tag for the card number; the text itself is HTML on top.
const giftTag = (x, y, w, h, mono) =>
  `<path d="M${x + w / 2} ${y - 1}C${x + w / 2 + 2} ${y - 9} ${x + w / 2 + 9} ${y - 10} ${x + w / 2 + 11} ${y - 17}" fill="none" stroke="${mono ? "#000" : "#c8202f"}" stroke-width=".6"/>
   <path d="M${x + 7} ${y - 5}H${x + w - 7}L${x + w} ${y + 3}V${y + h - 2}a2 2 0 0 1 -2 2H${x + 2}a2 2 0 0 1 -2 -2V${y + 3}Z" fill="${mono ? "#fff" : CREAM}" stroke="${mono ? "#000" : GOLD}" stroke-width=".6"/>
   <circle cx="${x + w / 2}" cy="${y - 1}" r="1.5" fill="#fff" stroke="${mono ? "#000" : GOLD}" stroke-width=".6"/>`;

const gridBoxes = (x, y, size, k, gap) => {
  const s = (size - gap * (k - 1)) / k;
  return [...Array(k * k)].map((_, i) => ({ x: x + (i % k) * (s + gap), y: y + Math.floor(i / k) * (s + gap), w: s, h: s }));
};

/* ---------- Christmas jumper: real stitches, one small V each ---------- */

const FONT = {
  M: "#...###.###.#.##.#.##...##...##...#", U: "#...##...##...##...##...##...#.###.", S: ".#####....#.....###.....#....#####.",
  I: "###.#..#..#..#..#.###", C: ".#####....#....#....#....#.....####", B: "####.#...##...#####.#...##...#####.",
  N: "#...###..##.#.##..###...##...##...#", G: ".#####....#....#.####...##...#.###.", O: ".###.#...##...##...##...##...#.###.",
};
const DEER = [
  "......#..#..#.#",
  "......#..#.##.#",
  ".......##.#.##.",
  "........###.#..",
  ".........###...",
  ".........#####.",
  "........#######",
  "#.......###....",
  ".#.....####....",
  ".##########....",
  ".##########....",
  ".##########....",
  ".#########.....",
  ".##.....##.....",
  ".#.#....#.#....",
  ".#.#....#.#....",
  ".#.#....#.#....",
  ".#.#....#.#....",
];
const TREE = [
  ".....#.....", "....###....", ".....#.....", "....###....", "...##.##...", "..#######..", "....###....", "...#####...", "..##.#.##..",
  ".#########.", "...#####...", "..##.#.##..", ".####.####.", "###########", ".....#.....", ".....#.....", "...#####...", "...........",
];
const FLAKE = ["...#.#...", "....#....", ".#..#..#.", "#.#.#.#.#", "...###...", "#########".replace(/#/g, "#"), "...###...", "#.#.#.#.#", ".#..#..#.", "....#....", "...#.#..."];

function drawJumper({ k, mono }) {
  const X = 6, Y = 6, SW = 1.5, SH = 1.36, COLS = 132, ROWS = 100;
  const grid = { x: 80.5, y: 15.4, size: 117.2 };
  const main = [], accent = [];
  const blocked = (c, r) => {
    const x = X + c * SW, y = Y + r * SH;
    return x > grid.x - 2.2 && x < grid.x + grid.size + 0.8 && y > grid.y - 1.6 && y < grid.y + grid.size + 0.8;
  };
  const put = (c, r, list = main) => {
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS && !blocked(c, r)) list.push([c, r]);
  };
  const art = (rows, c0, r0, list = main, flip = false) =>
    rows.forEach((row, r) => [...row].forEach((ch, c) => ch === "#" && put(c0 + (flip ? row.length - 1 - c : c), r0 + r, list)));

  // Borders all around: small diamonds between two dotted rows.
  for (let c = 0; c < COLS; c++) {
    const m = c % 6;
    for (const [top, dir] of [[1, 1], [ROWS - 2, -1]]) {
      if (m === 0) put(c, top + 2 * dir);
      if (m === 1 || m === 5) [1, 2, 3].forEach((r) => put(c, top + r * dir));
      if (m === 2 || m === 4) put(c, top + 2 * dir, accent);
      if (m === 3) put(c, top + 1 * dir), put(c, top + 3 * dir);
      if (c % 2) put(c, top + 5 * dir);
    }
  }
  // Knitted title.
  const word = (text, r0) => {
    const widths = [...text].map((ch) => FONT[ch].length / 7);
    let c = Math.round((47 - widths.reduce((a, b) => a + b + 2, -2)) / 2) + 1;
    [...text].forEach((ch, i) => {
      const w = widths[i];
      for (let j = 0; j < w * 7; j++) if (FONT[ch][j] === "#") put(c + (j % w), r0 + Math.floor(j / w));
      c += w + 2;
    });
  };
  word("MUSIC", 11);
  word("BINGO", 20);
  // Two reindeer and a tree.
  for (let c = 2; c < 47; c++) if (c % 3 === 0) put(c, 30), put(c, 52);
  for (let c = 1; c < 48; c++) put(c, 31, c % 2 ? accent : main), put(c, 51, c % 2 ? accent : main);
  art(DEER, 2, 33);
  art(DEER, 31, 33, main, true);
  art(TREE, 19, 33, accent);
  // Snow between, and flakes under the label.
  [[4, 9], [44, 18], [3, 19], [45, 27], [24, 28]].forEach(([c, r]) => put(c, r));

  const v = (list) => list.map(([c, r]) => `M${c * 10} ${r * 10}l5 5v8l-5 -5zm10 0l-5 5v8l5 -5z`).join("");
  const p = uid("knit");
  const base = mono
    ? `<rect x="${X}" y="${Y}" width="198" height="136" rx="5" fill="#fff" stroke="#000" stroke-width=".7"/>`
    : `<defs><pattern id="${p}" width="${SW}" height="${SH}" x="${X}" y="${Y}" patternUnits="userSpaceOnUse">
        <rect width="${SW}" height="${SH}" fill="${DARK_RED}"/>
        <g transform="scale(${SW / 10} ${SH / 10})" fill="#b8222f"><path d="M0 -10l5 5v8l-5 -5zm10 0l-5 5v8l5 -5z"/><path d="M0 0l5 5v8l-5 -5zm10 0l-5 5v8l5 -5z"/></g></pattern>
        <clipPath id="${p}c"><rect x="${X}" y="${Y}" width="198" height="136" rx="5"/></clipPath></defs>
      <rect x="${X}" y="${Y}" width="198" height="136" rx="5" fill="url(#${p})"/>`;
  const st = `transform="translate(${X} ${Y}) scale(${SW / 10} ${SH / 10})"`;
  const label = { x: 11, y: 82.5, w: 62.5, h: 47 };
  const boxes = gridBoxes(grid.x, grid.y, grid.size, k, 1.5);
  return {
    w: 210, h: 148, boxes, label,
    svg: `${base}<g ${st}><path d="${v(main)}" fill="${mono ? "#000" : CREAM}"/><path d="${v(accent)}" fill="${mono ? "#000" : "#f0bf56"}"/></g>
      <rect x="${label.x}" y="${label.y}" width="${label.w}" height="${label.h}" rx="2.5" fill="${mono ? "#fff" : CREAM}" ${mono ? 'stroke="#000" stroke-width=".6"' : ""}/>
      <rect x="${label.x + 1.4}" y="${label.y + 1.4}" width="${label.w - 2.8}" height="${label.h - 2.8}" rx="1.6" fill="none" stroke="${mono ? "#000" : RED}" stroke-width=".4" stroke-dasharray="1.6 1.2"/>
      ${boxes.map((b, i) => `<rect x="${n2(b.x)}" y="${n2(b.y)}" width="${n2(b.w)}" height="${n2(b.h)}" rx="2" fill="${k === 5 && i === 12 ? (mono ? "#000" : GREEN) : mono ? "#fff" : CREAM}" ${mono ? 'stroke="#000" stroke-width=".45"' : ""}/>`).join("")}`,
  };
}

/* ---------- Candy cane: striped frame, holly, two crossed canes ---------- */

function drawCandy({ k, mono }) {
  const red = mono ? "#000" : "#c8202f";
  const s = uid("stripe");
  const grid = { x: 83, y: 17.5, size: 113 };
  const boxes = gridBoxes(grid.x, grid.y, grid.size, k, 1.6);
  const cane = (flip) =>
    `<g transform="translate(43.5 90) ${flip ? "scale(-1 1)" : ""} rotate(24)">
      <path d="M0 17V-11a6 6 0 0 1 12 0v2.5" fill="none" stroke="${red}" stroke-width="5" stroke-linecap="round"/>
      <path d="M0 17V-11a6 6 0 0 1 12 0v2.5" fill="none" stroke="#fff" stroke-width="4.1" stroke-linecap="round"/>
      <path d="M0 17V-11a6 6 0 0 1 12 0v2.5" fill="none" stroke="${red}" stroke-width="4.1" stroke-dasharray="2.7 2.7"/></g>`;
  return {
    w: 210, h: 148, boxes,
    svg: `<defs><pattern id="${s}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="7" fill="#fff"/><rect width="3.6" height="7" fill="${red}"/><rect x="4.9" width=".6" height="7" fill="${mono ? "#000" : GREEN}"/></pattern></defs>
      <rect x="8.5" y="8.5" width="193" height="131" rx="7" fill="${mono ? "#fff" : "#fffdf8"}" stroke="url(#${s})" stroke-width="5"/>
      <rect x="6" y="6" width="198" height="136" rx="9.5" fill="none" stroke="${red}" stroke-width=".4"/>
      <rect x="11" y="11" width="188" height="126" rx="4.6" fill="none" stroke="${red}" stroke-width=".4"/>
      ${boxes.map((b, i) => {
        const free = k === 5 && i === 12;
        const odd = (Math.floor(i / k) + (i % k)) % 2;
        return `<rect x="${n2(b.x)}" y="${n2(b.y)}" width="${n2(b.w)}" height="${n2(b.h)}" rx="2.4" fill="${free ? red : "#fff"}" stroke="${mono ? "#000" : odd ? GREEN : red}" stroke-width=".55"/>`;
      }).join("")}
      ${cane(false)}${cane(true)}${bow(43.5, 92, 0.85, mono)}
      ${holly(16.5, 16.5, 15, -8, mono)}${holly(198.5, 136.5, 8.5, 186, mono)}${holly(13, 135, 10, -84, mono)}${holly(198.5, 11.5, 8.5, 96, mono)}`,
  };
}

/* ---------- Baubles: a garland per line, a bauble per song ---------- */

function drawBaubles({ k, mono }) {
  const top = 55, bottom = 263;
  const pitchY = (bottom - top) / k, pitchX = 196 / k;
  const R = Math.min(pitchX / 2 - 0.9, (pitchY - 9) / 2);
  const inner = R - 2.5;
  const boxes = [];
  let back = "", front = "";
  const cols = [{ f: "#c8202f", d: "#fff" }, { f: GREEN, d: "#f3cf7c" }, { f: "#d99a26", d: "#fff" }];
  for (let r = 0; r < k; r++) {
    const y0 = top + r * pitchY;
    const curve = (t) => [12 + t * 186, y0 + 2.6 * Math.sin(t * Math.PI * k) * (r % 2 ? -1 : 1) * 0.5 + 1.4 * Math.sin(t * 9 + r)];
    back += garland(curve, { seed: 40 + r, mono, len: k === 4 ? 6 : 5 });
    for (let c = 0; c < k; c++) {
      const i = r * k + c;
      const cx = 7 + pitchX * (c + 0.5), cy = y0 + 7.4 + R;
      const col = cols[(r * 2 + c) % 3];
      const free = k === 5 && i === 12;
      const ring = mono ? "#fff" : col.f;
      front += `<path d="M${n2(cx)} ${n2(y0)}V${n2(cy - R - 1)}" stroke="${mono ? "#000" : "#8b6414"}" stroke-width=".4"/>
        <rect x="${n2(cx - 2.7)}" y="${n2(cy - R - 2.5)}" width="5.4" height="3.4" rx=".8" fill="${mono ? "#000" : GOLD}"/>
        <circle cx="${n2(cx)}" cy="${n2(cy - R - 3.4)}" r="1.2" fill="none" stroke="${mono ? "#000" : GOLD}" stroke-width=".6"/>
        <circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(R)}" fill="${ring}" stroke="#000" stroke-width="${mono ? 0.5 : 0}"/>
        <circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(R - 1.2)}" fill="none" stroke="${mono ? "#000" : col.d}" stroke-width="${(r * 2 + c) % 3 === 2 ? 0.45 : 1}" stroke-linecap="round" stroke-dasharray="${["0 2.3", "1.6 1.5", "none"][(r * 2 + c) % 3]}"/>
        <circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(inner)}" fill="${free ? (mono ? "#000" : col.f) : mono ? "#fff" : "#fffaf0"}" ${mono ? 'stroke="#000" stroke-width=".3"' : ""}/>`;
      // The biggest comfortable text box inside a circle.
      const w = inner * 1.72, h = 2 * Math.sqrt(inner * inner - (inner * 0.8) ** 2) * 1.12;
      boxes.push({ x: cx - w / 2, y: cy - h / 2, w, h });
    }
  }
  const stars = [[112, 14, 2.2], [126, 27, 1.4], [138, 12, 1.5], [100, 31, 1.3], [146, 34, 2]].map(([x, y, s]) => star(x, y, s, mono ? "#000" : GOLD)).join("");
  return { w: 210, h: 296, boxes, svg: `${stars}${back}${front}${bow(16, top - 3.5, 0.8, mono)}${bow(194, top - 3.5, 0.8, mono)}${giftTag(161, 21, 34, 23, mono)}` };
}

/* ---------- Pandoro: a red Christmas table, sugar falling like snow ---------- */

function drawPandoro({ k, mono }) {
  const P = { cx: 105, top: 77, height: 156, topHalf: 53, botHalf: 90, sag: 6 };
  const half = (v) => P.topHalf + (P.botHalf - P.topHalf) * Math.sin((v * Math.PI) / 2) ** 0.95;
  const at = (u, v) => [P.cx + u * half(v), P.top + v * P.height + P.sag * (1 - u * u)];
  const pt = (u, v) => at(u, v).map(n2).join(" ");
  const U = (c) => -1 + (2 * c) / k;
  const N = 10;
  const along = (a, b, v) => [...Array(N + 1)].map((_, s) => pt(a + ((b - a) * s) / N, v));
  const down = (u, a, b) => [...Array(N + 1)].map((_, s) => pt(u, a + ((b - a) * s) / N));
  const block = (u0, u1, v0, v1) => `M${[...along(u0, u1, v0), ...down(u1, v0, v1), ...along(u1, u0, v1), ...down(u0, v1, v0)].join("L")}Z`;
  const line = mono ? "#000" : "#b87a1f";
  const rand = rng(77);

  let body = "";
  const boxes = [];
  for (let r = 0; r < k; r++)
    for (let c = 0; c < k; c++) {
      const free = k === 5 && r === 2 && c === 2;
      const v = (r + 0.5) / k;
      body += `<path d="${block(U(c), U(c + 1), r / k, (r + 1) / k)}" fill="${mono ? (free ? "#000" : "#fff") : free ? "#fffaf0" : (c + r) % 2 ? "#f6d180" : "#f2c465"}"/>`;
      const [xl] = at(U(c), v), [xr] = at(U(c + 1), v), [xm, ym] = at((U(c) + U(c + 1)) / 2, v);
      const w = xr - xl - 3.4, h = (P.height / k) * (r ? 0.88 : 0.7);
      boxes.push({ x: xm - w / 2, y: ym - h / 2 + (r ? 0 : 3.4), w, h });
    }
  // Ridges: a dark groove on each side of a column, so it looks folded like the real thing.
  let ridges = "", lines = "", feet = "";
  for (let c = 0; c < k; c++) {
    const d = 0.06 * (5 / k);
    if (!mono) {
      ridges += `<path d="${block(U(c), U(c) + d * 0.5, 0, 1)}" fill="#7a4708" fill-opacity=".3"/><path d="${block(U(c) + d * 0.5, U(c) + d, 0, 1)}" fill="#7a4708" fill-opacity=".12"/>
        <path d="${block(U(c + 1) - d * 0.4, U(c + 1), 0, 1)}" fill="#7a4708" fill-opacity=".2"/>`;
    }
    const [x0, y0] = at(U(c), 1), [x1, y1] = at(U(c + 1), 1);
    feet += `<path d="M${n2(x0)} ${n2(y0)}C${n2(x0 + 2)} ${n2(y0 + 9)} ${n2(x1 - 2)} ${n2(y1 + 9)} ${n2(x1)} ${n2(y1)}Z" fill="${mono ? "#fff" : "#d99f3d"}" stroke="${line}" stroke-width=".4"/>`;
    if (c) lines += `M${down(U(c), 0, 1).join("L")}`;
  }
  for (let r = 1; r < k; r++) lines += `M${along(-1, 1, r / k).join("L")}`;

  // Icing sugar: a lumpy cap running down the ridges, and a dusting on the first tier.
  const drips = [...Array(61)].map((_, s) => {
    const u = 1.07 - (2.14 * s) / 60;
    const [x, y] = at(u, 0);
    const wave = Math.abs(Math.sin(((u + 1) * Math.PI * k) / 2));
    return `${n2(x)} ${n2(y + 1 + (4.4 + 1.6 * Math.sin(u * 5)) * wave ** 0.7)}`;
  });
  const [lx, ly] = at(-1.07, 0), [rx, ry] = at(1.07, 0);
  const cap = `<path d="M${n2(lx)} ${n2(ly + 1)}C${n2(lx - 3)} ${n2(ly - 9)} ${n2(lx + 9)} ${n2(ly - 11)} ${n2(lx + 15)} ${n2(ly - 10)}C${n2(lx + 24)} ${n2(ly - 20)} ${n2(105 - 24)} ${n2(ly - 18)} ${n2(105 - 12)} ${n2(ly - 17)}
    C${n2(105 - 4)} ${n2(ly - 23)} ${n2(105 + 14)} ${n2(ly - 22)} ${n2(105 + 20)} ${n2(ly - 16)}C${n2(rx - 26)} ${n2(ly - 19)} ${n2(rx - 15)} ${n2(ly - 16)} ${n2(rx - 12)} ${n2(ly - 10)}C${n2(rx - 2)} ${n2(ly - 11)} ${n2(rx + 3)} ${n2(ry - 6)} ${n2(rx)} ${n2(ry + 1)}
    L${drips.join("L")}Z" fill="#fff" stroke="${mono ? "#000" : "#ecdcc0"}" stroke-width=".45" stroke-linejoin="round"/>
    ${mono ? "" : `<path d="M${n2(lx + 8)} ${n2(ly - 4)}C${n2(lx + 24)} ${n2(ly - 9)} ${n2(105 - 6)} ${n2(ly - 6)} 105 ${n2(ly - 4)}M112 ${n2(ly - 9)}C126 ${n2(ly - 12)} ${n2(rx - 18)} ${n2(ly - 9)} ${n2(rx - 9)} ${n2(ly - 4)}" fill="none" stroke="#eadfd0" stroke-width="1.1" stroke-linecap="round"/>`}`;
  let dust = "";
  if (!mono)
    for (let i = 0; i < 90; i++) {
      const u = rand() * 1.96 - 0.98, v = rand() ** 2 * 0.26 + 0.02;
      const [x, y] = at(u, v);
      dust += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(0.2 + rand() * 0.4)}"/>`;
    }

  // Falling sugar, only where the page is free.
  const cloth = 226;
  let snow = "";
  for (let i = 0; i < 300; i++) {
    const x = 9 + rand() * 192, y = 14 + rand() * (cloth - 18), r = 0.35 + rand() * 0.85;
    const v = (y - P.top) / P.height;
    const onCake = v > -0.16 && Math.abs(x - 105) < half(Math.max(0, v)) + 4;
    const onText = y < 52 && x > 41;
    if (!onCake && !onText) snow += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}"/>`;
  }
  const w = uid("wall");
  const gl = (t) => [7 + t * 196, 9.5 + 7 * Math.sin(t * Math.PI)];
  return {
    w: 210, h: 296, boxes,
    svg: `<defs><pattern id="${w}" width="17" height="17" patternUnits="userSpaceOnUse">${star(4, 4, 1.5, "#bb2f3b")}${star(12.5, 12.5, 1.5, "#bb2f3b")}</pattern>
        <clipPath id="${w}c"><rect x="6" y="6" width="198" height="284" rx="6"/></clipPath></defs>
      <g clip-path="url(#${w}c)">
        <rect x="6" y="6" width="198" height="284" fill="${mono ? "#fff" : "#a81d2b"}"/>${mono ? "" : `<rect x="6" y="6" width="198" height="284" fill="url(#${w})"/>`}
        <path d="M6 ${cloth}Q105 ${cloth - 8} 204 ${cloth}V290H6Z" fill="${mono ? "#fff" : CREAM}" stroke="${mono ? "#000" : GOLD}" stroke-width=".6"/>
        <g fill="${mono ? "#bdbdbd" : "#fff"}">${snow}</g>
        ${garland(gl, { seed: 9, mono, len: 7.5, step: 0.42 })}
      </g>
      <rect x="6" y="6" width="198" height="284" rx="6" fill="none" stroke="${mono ? "#000" : GOLD}" stroke-width=".8"/>
      ${ornament(20, 13, 66, 7, GREEN, mono)}${ornament(35, 14, 52, 4.6, GOLD, mono)}${ornament(145, 15, 45, 4.6, GREEN, mono)}${ornament(197.5, 12, 80, 5, GOLD, mono)}
      <ellipse cx="105" cy="${P.top + P.height + 11}" rx="97" ry="8.5" fill="#fff" stroke="${mono ? "#000" : GOLD}" stroke-width=".9"/>
      ${mono ? "" : `<ellipse cx="105" cy="${P.top + P.height + 10}" rx="90" ry="6" fill="#ead9c0"/>`}
      ${feet}${body}${ridges}<path d="${lines}" fill="none" stroke="${line}" stroke-width=".35"/>
      <path d="M${along(-1, 1, 0).concat(down(1, 0, 1), along(1, -1, 1), down(-1, 1, 0)).join("L")}Z" fill="none" stroke="${line}" stroke-width=".5"/>
      <g fill="#fff" fill-opacity=".85">${dust}</g>${cap}
      ${giftTag(156, 27, 34, 23, mono)}`,
  };
}

const draw = { jumper: drawJumper, candy: drawCandy, baubles: drawBaubles, pandoro: drawPandoro };

window.MB_FESTIVE = { DESIGNS, draw: (id, opts) => draw[id](opts) };
})();
