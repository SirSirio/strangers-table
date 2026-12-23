// Festive artwork for printed cards. Each design draws an SVG in millimetres and says where the
// squares go; game.js puts the songs and texts on top. Squares stay light, so a pen cross shows.
(() => {
const DESIGNS = [
  { id: "jumper", label: "Christmas jumper", per: 2, dots: ["#ae1f2d", "#fff6e6", "#1f5a41"], hint: "A knitted red jumper with reindeer. Two cards per A4 sheet." },
  { id: "candy", label: "Candy cane", per: 2, dots: ["#c8202f", "#ffffff", "#1f5a41"], hint: "A candy cane frame with holly. Two cards per A4 sheet. Uses the least ink of the colour ones." },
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

/* ---------- Pandoro: straight sides, deep star ridges, a sugared star on top ---------- */

function drawPandoro({ k, mono }) {
  // (u, v): u from -1 (left) to 1 (right), v from 0 (top) to 1 (bottom). Each song column is one ridge
  // of the star, so it swells towards you in the middle and folds back at the edges.
  const P = { cx: 105, top: 79, height: 152, topHalf: 60, botHalf: 88, sag: 8, fold: 6 };
  const half = (v) => P.topHalf + (P.botHalf - P.topHalf) * v;
  const lobe = (u) => {
    const f = ((((u + 1) * k) / 2) % 1 + 1) % 1; // 0 at a fold, 1 at the tip of the star point
    return 1 - Math.abs(2 * f - 1) ** 1.45;
  };
  const at = (u, v) => [P.cx + u * half(v), P.top + v * P.height + P.sag * (1 - u * u) + P.fold * lobe(u) * (0.85 + 0.35 * v)];
  const pt = (p) => p.map(n2).join(" ");
  const U = (c) => -1 + (2 * c) / k;
  const run = (n, fn) => [...Array(n + 1)].map((_, s) => pt(fn(s / n)));
  const along = (a, b, v) => run(16, (t) => at(a + (b - a) * t, v));
  const block = (a, b, v0, v1) => `M${[...along(a, b, v0), ...along(b, a, v1)].join("L")}Z`;
  const line = mono ? "#000" : "#a5671a";
  const rand = rng(77);

  let body = "", folds = "", lines = "";
  const boxes = [];
  const pitch = P.height / k;
  for (let c = 0; c < k; c++) {
    const a = U(c), b = U(c + 1), m = (a + b) / 2, w = b - a;
    body += `<path d="${block(a, b, 0, 1)}" fill="${mono ? "#fff" : "#f5cd77"}"/>`;
    if (!mono) {
      // Darker towards the folds, lighter along the crest. Nested bands, so there are no seams.
      [0.2, 0.14, 0.085, 0.04].forEach((d) => { folds += `<path d="${block(a, a + w * d, 0, 1)}" fill="#8f4f0c" fill-opacity=".17"/>`; });
      [0.13, 0.085, 0.04].forEach((d) => { folds += `<path d="${block(b - w * d, b, 0, 1)}" fill="#8f4f0c" fill-opacity=".13"/>`; });
      folds += `<path d="${block(a + w * 0.36, a + w * 0.68, 0, 1)}" fill="#fff3c9" fill-opacity=".42"/>`;
    }
    if (c) lines += `M${pt(at(a, 0))}L${pt(at(a, 1))}`;
    for (let r = 0; r < k; r++) {
      const v = (r + 0.5) / k, [x, y] = [P.cx + m * half(v), P.top + v * P.height + P.sag * (1 - m * m) + P.fold * 0.62];
      const width = w * half(v) - 5, h = pitch - P.fold - (r ? 1.6 : 4.8);
      boxes[r * k + c] = { x: x - width / 2, y: y - h / 2 + (r ? 0 : 2.4), w: width, h };
    }
  }
  if (k === 5) body += `<path d="${block(U(2), U(3), 2 / k, 3 / k)}" fill="${mono ? "#000" : "#fffaf0"}"/>`;
  for (let r = 1; r < k; r++) lines += `M${run(k * 16, (t) => at(-1 + 2 * t, r / k)).join("L")}`;
  const outline = `M${[...run(80, (t) => at(-1 + 2 * t, 0)), ...run(80, (t) => at(1 - 2 * t, 1))].join("L")}Z`;

  // The top: a star seen from slightly above, thick with icing sugar that runs down each ridge.
  const back = (u) => [P.cx + u * P.topHalf * 0.99, P.top - 11 * (1 - Math.abs(u) ** 2.6) - 5.6 * lobe(u)];
  const drip = (u) => {
    const [x, y] = at(u, 0.004);
    return [x, y + 1 + 3.6 * lobe(u) ** 2.4 * (0.72 + 0.28 * Math.sin(u * 7 + 1))];
  };
  const top = `<path d="M${[...run(100, (t) => back(-1 + 2 * t)), ...run(100, (t) => drip(1 - 2 * t))].join("L")}Z" fill="#fff" stroke="${mono ? "#000" : "#e7d3b0"}" stroke-width=".5" stroke-linejoin="round"/>`;
  // One side of every star point is in soft shade, so the top reads as a star.
  const centre = [P.cx, P.top - 2];
  let facets = "", creases = "";
  for (let c = 0; c < k; c++) {
    const a = U(c), m = (U(c) + U(c + 1)) / 2;
    const front = (u) => at(u, 0);
    for (const edge of [back, front]) {
      facets += `<path d="M${pt(centre)}L${run(8, (t) => edge(a + (m - a) * t)).join("L")}Z" fill="#efe1c8" fill-opacity="${edge === back ? 0.62 : 0.8}"/>`;
      creases += `M${pt(centre)}L${pt(edge(m))}`;
      if (c) creases += `M${pt(centre)}L${pt(edge(a))}`;
    }
  }
  const relief = mono ? `<path d="${creases}" stroke="#000" stroke-width=".25" fill="none"/>` : facets;
  let dust = "";
  if (!mono)
    for (let i = 0; i < 190; i++) {
      const u = rand() * 1.96 - 0.98, v = 0.03 + rand() ** 2.2 * 0.5;
      const [x, y] = at(u, v);
      dust += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(0.15 + rand() * 0.4)}"/>`;
    }

  // Falling sugar, only where the page is free.
  const cloth = 222;
  let snow = "";
  for (let i = 0; i < 320; i++) {
    const x = 9 + rand() * 192, y = 14 + rand() * (cloth - 18), r = 0.35 + rand() * 0.85;
    const v = (y - P.top) / P.height;
    const onCake = v > -0.16 && Math.abs(x - 105) < half(Math.max(0, v)) + 3;
    if (!onCake && !(y < 52 && x > 41)) snow += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}"/>`;
  }
  const w = uid("wall");
  const gl = (t) => [7 + t * 196, 9.5 + 7 * Math.sin(t * Math.PI)];
  const base = P.top + P.height + P.sag;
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
      ${ornament(20, 13, 66, 7, GREEN, mono)}${ornament(35, 14, 52, 4.6, GOLD, mono)}${ornament(145, 15, 45, 4.6, GREEN, mono)}${ornament(197, 12, 82, 5, GOLD, mono)}
      <ellipse cx="105" cy="${base - 1}" rx="97" ry="13.5" fill="#fff" stroke="${mono ? "#000" : GOLD}" stroke-width=".9"/>
      ${mono ? "" : `<ellipse cx="105" cy="${base - 1.5}" rx="91" ry="11" fill="#e6d2b4"/>`}
      ${body}${folds}<path d="${lines}" fill="none" stroke="${line}" stroke-width=".4"/>
      <path d="${outline}" fill="none" stroke="${line}" stroke-width=".55" stroke-linejoin="round"/>
      <g fill="#fff" fill-opacity=".9">${dust}</g>${top}${relief}
      ${giftTag(156, 27, 34, 23, mono)}`,
  };
}

const draw = { jumper: drawJumper, candy: drawCandy, pandoro: drawPandoro };

window.MB_FESTIVE = { DESIGNS, draw: (id, opts) => draw[id](opts) };
})();
