(() => {
const { icon } = window.STIcons;

document.querySelectorAll("[data-icon]").forEach((el) => {
  el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
});

/* ---------- Demo round ---------- */

const DEMO = [
  {
    word: "Kummerspeck",
    lang: "German",
    code: "de",
    options: [
      { text: "A sausage eaten only at funerals", by: "Tom's fake" },
      { text: "Weight gained from emotional eating", real: true },
      { text: "The last beer of the night", by: "Aiko's fake" },
    ],
  },
  {
    word: "estrenar",
    lang: "Spanish",
    code: "es",
    options: [
      { text: "To argue with a waiter about the bill", by: "Priya's fake" },
      { text: "To nap in a hammock after lunch", by: "Nam's fake" },
      { text: "To wear or use something for the very first time", real: true },
    ],
  },
  {
    word: "kuchisabishii",
    lang: "Japanese",
    code: "ja",
    options: [
      { text: "Eating when you're not hungry, because your mouth is lonely", real: true },
      { text: "The awkward silence after a bad joke", by: "Marco's fake" },
      { text: "A friend who only calls when they need something", by: "Lena's fake" },
    ],
  },
];

const demoWord = document.getElementById("demo-title");
const demoLang = document.getElementById("demo-lang");
const demoList = document.getElementById("demo-options");
const demoResult = document.getElementById("demo-result");
const demoNext = document.getElementById("demo-next");
let demoIndex = 0;

function renderDemo() {
  const round = DEMO[demoIndex];
  demoWord.textContent = round.word;
  demoWord.lang = round.code;
  demoLang.textContent = round.lang;
  demoResult.textContent = "Tap the one you believe.";
  demoNext.hidden = true;
  demoList.innerHTML = "";
  round.options.forEach((opt, i) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "demo-option";
    btn.innerHTML = `<span class="demo-num">${i + 1}</span><span class="demo-text"></span>`;
    btn.querySelector(".demo-text").textContent = opt.text;
    btn.addEventListener("click", () => pickDemo(i));
    li.append(btn);
    demoList.append(li);
  });
}

function pickDemo(picked) {
  const round = DEMO[demoIndex];
  const buttons = demoList.querySelectorAll(".demo-option");
  buttons.forEach((btn, i) => {
    const opt = round.options[i];
    btn.disabled = true;
    btn.classList.add(opt.real ? "is-real" : "is-fake");
    if (i === picked) btn.classList.add("is-picked");
    const by = document.createElement("span");
    by.className = "demo-by";
    by.textContent = opt.real ? "The real meaning" : opt.by;
    btn.querySelector(".demo-text").append(by);
  });
  const right = round.options[picked].real;
  demoResult.textContent = right ? "You found it. +2 points." : "Fooled. That's the whole game.";
  demoNext.hidden = false;
}

demoNext.addEventListener("click", () => {
  demoIndex = (demoIndex + 1) % DEMO.length;
  renderDemo();
  demoList.querySelector("button")?.focus();
});

renderDemo();

/* ---------- Share the site ---------- */

// Always the public address, also when the page runs from a local copy.
const SITE_URL = "https://sirsirio.github.io/strangers-table/";

const shareDialog = document.getElementById("share");
const shareQr = document.getElementById("share-qr");
const shareLink = document.getElementById("share-url");
const shareSend = document.getElementById("share-send");
const shareCopyIcon = document.getElementById("share-copy-icon");
const shareStatus = document.getElementById("share-status");
let shareTimer = 0;

function siteQr() {
  const code = window.qrcode(0, "M");
  code.addData(SITE_URL);
  code.make();
  const n = code.getModuleCount();
  const quiet = 4;
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!code.isDark(r, c)) continue;
      const start = c;
      while (c + 1 < n && code.isDark(r, c + 1)) c++;
      const w = c - start + 1;
      d += `M${start + quiet} ${r + quiet}h${w}v1h-${w}z`;
    }
  }
  const size = n + quiet * 2;
  return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code that opens strangers table"><path d="${d}" fill="#000"/></svg>`;
}

function setShareStatus(text, copied = false) {
  clearTimeout(shareTimer);
  shareStatus.textContent = text;
  shareCopyIcon.innerHTML = icon(copied ? "check" : "copy");
  if (copied) shareTimer = setTimeout(() => setShareStatus(""), 3000);
}

async function copySiteUrl() {
  setShareStatus("");
  try {
    await navigator.clipboard.writeText(SITE_URL);
    setShareStatus("Link copied", true);
  } catch {
    // Select the address so it can still be copied by hand.
    getSelection().selectAllChildren(shareLink);
    setShareStatus("Couldn't copy. Press and hold the address.");
  }
}

async function shareSite() {
  setShareStatus("");
  try {
    await navigator.share({ title: "strangers table", text: "Party games for any table.", url: SITE_URL });
  } catch (err) {
    if (err.name !== "AbortError") await copySiteUrl();
  }
}

document.getElementById("share-open").addEventListener("click", () => {
  if (!shareQr.firstChild) shareQr.innerHTML = siteQr();
  setShareStatus("");
  shareDialog.showModal();
});
document.getElementById("share-close").addEventListener("click", () => shareDialog.close());
document.getElementById("share-copy").addEventListener("click", copySiteUrl);
shareSend.addEventListener("click", shareSite);
shareSend.hidden = !navigator.share;

// The card fills the dialog, so a click on the dialog itself is a click outside.
shareDialog.addEventListener("click", (event) => {
  if (event.target === shareDialog) shareDialog.close();
});

/* ---------- Scroll reveal ---------- */

const revealEls = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
  );
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add("is-in"));
}

/* ---------- Offline support ---------- */

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
})();
