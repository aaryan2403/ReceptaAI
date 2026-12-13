/* Catalog data + hand-drawn SVG renderings of each piece (no image files needed). */

const METALS = {
  gold: { name: "Yellow gold", stops: ["#fff3c4", "#e8c165", "#b58a32", "#7a5a1c"] },
  rose: { name: "Rose gold", stops: ["#ffe1d2", "#e5a98c", "#b8735a", "#7d4636"] },
  white: { name: "Platinum", stops: ["#ffffff", "#dfe2e6", "#a9aeb5", "#6d727a"] },
};

const GEMS = {
  diamond: { name: "Diamond", stops: ["#ffffff", "#e9f4fb", "#b9d6ea", "#7fa3bd"] },
  sapphire: { name: "Sapphire", stops: ["#b8cdfc", "#4d74d6", "#22408f", "#0f1f4d"] },
  emerald: { name: "Emerald", stops: ["#b6f0d2", "#36b07a", "#16704a", "#083b26"] },
  ruby: { name: "Ruby", stops: ["#ffc2cc", "#e04462", "#9c1531", "#520716"] },
  morganite: { name: "Morganite", stops: ["#fff0ee", "#f5bcb6", "#d68a86", "#9d5a5a"] },
  pearl: { name: "Pearl", pearl: true },
};

const CATEGORIES = [
  { id: "rings", name: "Rings", blurb: "Solitaires, halos & bands", sample: { type: "ring", style: "halo", metal: "gold", gem: "diamond" } },
  { id: "necklaces", name: "Necklaces", blurb: "Pendants & pearls", sample: { type: "necklace", style: "drop", metal: "rose", gem: "morganite" } },
  { id: "earrings", name: "Earrings", blurb: "Studs, drops & hoops", sample: { type: "earrings", style: "drop", metal: "white", gem: "sapphire" } },
  { id: "bracelets", name: "Bracelets", blurb: "Tennis, bangles & cuffs", sample: { type: "bracelet", style: "tennis", metal: "gold", gem: "diamond" } },
];

const PRODUCTS = [
  { id: 1, name: "Solenne Halo Ring", cat: "rings", type: "ring", style: "halo", metal: "gold", gem: "diamond", price: 2450, tag: "Bestseller",
    desc: "A 0.7ct round brilliant diamond encircled by a halo of pavé stones, set on a slender 18k band." },
  { id: 2, name: "Iris Sapphire Solitaire", cat: "rings", type: "ring", style: "solitaire", metal: "white", gem: "sapphire", price: 1890,
    desc: "A deep Ceylon sapphire held aloft by four claw prongs on a polished platinum band." },
  { id: 3, name: "Trois Étoiles Ring", cat: "rings", type: "ring", style: "trio", metal: "rose", gem: "morganite", price: 1320, tag: "New",
    desc: "Three graduated morganites, a soft blush trilogy celebrating past, present and future." },
  { id: 4, name: "Atelier Wedding Band", cat: "rings", type: "ring", style: "band", metal: "gold", gem: null, price: 780,
    desc: "A comfort-fit 3mm band, hand-polished to a mirror finish. Engrave it with a date or a word." },
  { id: 5, name: "Céleste Drop Pendant", cat: "necklaces", type: "necklace", style: "drop", metal: "rose", gem: "morganite", price: 960, tag: "New",
    desc: "A pear-cut morganite suspended from a delicate 42cm cable chain in 18k rose gold." },
  { id: 6, name: "Marée Pearl Necklace", cat: "necklaces", type: "necklace", style: "pearl", metal: "gold", gem: "pearl", price: 1150,
    desc: "A single lustrous Akoya pearl floating on a fine gold chain — quiet, timeless, everyday." },
  { id: 7, name: "Émeraude Pendant", cat: "necklaces", type: "necklace", style: "drop", metal: "gold", gem: "emerald", price: 2100, tag: "Limited",
    desc: "A Colombian emerald in a hand-chased gold bezel, finished with a diamond-cut chain." },
  { id: 8, name: "Soleil Medallion", cat: "necklaces", type: "necklace", style: "medallion", metal: "gold", gem: "diamond", price: 690,
    desc: "A sunburst-engraved medallion with a single diamond at its heart. Layer it or wear it alone." },
  { id: 9, name: "Lune Diamond Studs", cat: "earrings", type: "earrings", style: "stud", metal: "white", gem: "diamond", price: 1480, tag: "Bestseller",
    desc: "A pair of 0.25ct round brilliant diamonds in four-prong platinum settings." },
  { id: 10, name: "Bleu Nuit Drops", cat: "earrings", type: "earrings", style: "drop", metal: "white", gem: "sapphire", price: 1260,
    desc: "Pear-shaped sapphires that sway gently from fine platinum hooks." },
  { id: 11, name: "Rubis Drop Earrings", cat: "earrings", type: "earrings", style: "drop", metal: "gold", gem: "ruby", price: 1640,
    desc: "Burmese rubies on slender gold hooks — a flash of colour from every angle." },
  { id: 12, name: "Petite Hoops", cat: "earrings", type: "earrings", style: "hoop", metal: "gold", gem: null, price: 420,
    desc: "Hollow-formed 18k hoops, light enough to forget you're wearing them." },
  { id: 13, name: "Rivière Tennis Bracelet", cat: "bracelets", type: "bracelet", style: "tennis", metal: "white", gem: "diamond", price: 3900, tag: "Signature",
    desc: "A continuous line of 42 hand-matched diamonds, 3ct total, with a hidden safety clasp." },
  { id: 14, name: "Jardin Emerald Bracelet", cat: "bracelets", type: "bracelet", style: "tennis", metal: "gold", gem: "emerald", price: 2750,
    desc: "Alternating emeralds set in a supple gold line bracelet, inspired by the Tuileries in spring." },
  { id: 15, name: "Aube Bangle", cat: "bracelets", type: "bracelet", style: "bangle", metal: "rose", gem: "diamond", price: 1080,
    desc: "A sleek rose gold bangle with a single bezel-set diamond at its centre." },
  { id: 16, name: "Sculpted Cuff", cat: "bracelets", type: "bracelet", style: "cuff", metal: "gold", gem: null, price: 1350,
    desc: "A wide, hand-hammered cuff with an open back for an easy, perfect fit." },
];

/* ----------------------------- SVG renderer ----------------------------- */
let __uid = 0;

function linGrad(id, stops, x2 = "1", y2 = "1") {
  const n = stops.length - 1;
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops
    .map((c, i) => `<stop offset="${(i / n) * 100}%" stop-color="${c}"/>`)
    .join("")}</linearGradient>`;
}

function sparkle(x, y, s, opacity = 1) {
  return `<path class="sparkle" style="animation-delay:${(Math.abs(x * y) % 30) / 10}s" opacity="${opacity}" fill="#fff"
    d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z"/>`;
}

/** Round faceted gemstone. */
function roundGem(cx, cy, r, gid, gem) {
  if (gem.pearl) {
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${gid})"/>
      <ellipse cx="${cx - r * 0.35}" cy="${cy - r * 0.4}" rx="${r * 0.3}" ry="${r * 0.2}" fill="#fff" opacity=".8"/>`;
  }
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i + Math.PI / 8;
    pts.push([cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55]);
  }
  const table = pts.map((p) => p.join(",")).join(" ");
  const facets = pts
    .map((p, i) => {
      const a = (Math.PI / 4) * i + Math.PI / 8;
      return `<line x1="${p[0]}" y1="${p[1]}" x2="${cx + Math.cos(a) * r}" y2="${cy + Math.sin(a) * r}"/>`;
    })
    .join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${gid})"/>
    <g stroke="#fff" stroke-opacity=".45" stroke-width="${Math.max(0.4, r / 22)}" fill="none">
      <polygon points="${table}"/>${facets}
    </g>
    <polygon points="${table}" fill="#fff" opacity=".18"/>
    <path d="M${cx - r * 0.7} ${cy - r * 0.2} A${r} ${r} 0 0 1 ${cx - r * 0.1} ${cy - r * 0.75}" stroke="#fff" stroke-width="${r / 8}" fill="none" stroke-linecap="round" opacity=".7"/>`;
}

/** Pear / drop gemstone pointing up. */
function pearGem(cx, cy, r, gid, gem) {
  if (gem.pearl) return roundGem(cx, cy, r, gid, gem);
  const top = cy - r * 1.7;
  const d = `M${cx} ${top} C${cx + r * 0.6} ${cy - r * 0.9} ${cx + r} ${cy - r * 0.4} ${cx + r} ${cy} A${r} ${r} 0 0 1 ${cx - r} ${cy} C${cx - r} ${cy - r * 0.4} ${cx - r * 0.6} ${cy - r * 0.9} ${cx} ${top}Z`;
  return `<path d="${d}" fill="url(#${gid})"/>
    <g stroke="#fff" stroke-opacity=".4" stroke-width="${r / 22}" fill="none">
      <path d="M${cx} ${top} L${cx} ${cy + r}"/><path d="M${cx - r} ${cy} L${cx + r} ${cy}"/>
      <path d="M${cx} ${top} L${cx - r * 0.7} ${cy + r * 0.7}"/><path d="M${cx} ${top} L${cx + r * 0.7} ${cy + r * 0.7}"/>
      <ellipse cx="${cx}" cy="${cy - r * 0.15}" rx="${r * 0.45}" ry="${r * 0.6}"/>
    </g>
    <path d="M${cx - r * 0.55} ${cy - r * 0.1} Q${cx - r * 0.5} ${cy - r * 0.9} ${cx - r * 0.05} ${top + r * 0.35}" stroke="#fff" stroke-width="${r / 7}" fill="none" stroke-linecap="round" opacity=".65"/>`;
}

function gemDefs(uid, gemKey) {
  if (!gemKey) return "";
  const gem = GEMS[gemKey];
  if (gem.pearl) {
    return `<radialGradient id="g${uid}" cx="38%" cy="32%" r="75%">
      <stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#f6efe4"/>
      <stop offset="80%" stop-color="#dcccb7"/><stop offset="100%" stop-color="#b9a68e"/></radialGradient>`;
  }
  return `<radialGradient id="g${uid}" cx="35%" cy="30%" r="85%">${gem.stops
    .map((c, i) => `<stop offset="${(i / 3) * 100}%" stop-color="${c}"/>`)
    .join("")}</radialGradient>`;
}

function renderPiece({ type, style, metal, gem }) {
  const uid = ++__uid;
  const m = METALS[metal];
  const g = gem ? GEMS[gem] : null;
  const mid = `m${uid}`;
  const mid2 = `mb${uid}`;
  const gid = `g${uid}`;
  const defs = `<defs>${linGrad(mid, m.stops)}${linGrad(mid2, [...m.stops].reverse(), "0", "1")}${gemDefs(uid, gem)}
    <filter id="s${uid}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#3b2a14" flood-opacity=".22"/></filter></defs>`;
  let body = "";

  if (type === "ring") {
    const bandW = style === "band" ? 15 : 9;
    body += `<ellipse cx="100" cy="122" rx="52" ry="48" fill="none" stroke="url(#${mid})" stroke-width="${bandW}"/>
      <ellipse cx="100" cy="122" rx="${52 - bandW / 2}" ry="${48 - bandW / 2}" fill="none" stroke="${m.stops[3]}" stroke-opacity=".25" stroke-width="1.2"/>
      <path d="M56 140 A46 40 0 0 0 144 140" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>`;
    if (style === "band") {
      body += sparkle(66, 152, 7) + sparkle(140, 104, 5, 0.8);
    } else if (style === "trio") {
      body += `<path d="M70 82 L100 72 L130 82" stroke="url(#${mid})" stroke-width="6" fill="none"/>`;
      body += roundGem(70, 72, 12, gid, g) + roundGem(130, 72, 12, gid, g) + roundGem(100, 60, 17, gid, g);
      body += sparkle(108, 50, 7);
    } else {
      // solitaire / halo
      body += `<path d="M84 80 L92 62 M116 80 L108 62" stroke="url(#${mid})" stroke-width="5" stroke-linecap="round"/>`;
      if (style === "halo") {
        for (let i = 0; i < 14; i++) {
          const a = (Math.PI * 2 * i) / 14;
          body += `<circle cx="${100 + Math.cos(a) * 26}" cy="${56 + Math.sin(a) * 26}" r="3.6" fill="url(#g${uid})" stroke="url(#${mid})" stroke-width="1.2"/>`;
        }
      }
      body += roundGem(100, 56, 20, gid, g);
      body += `<g stroke="url(#${mid})" stroke-width="3" stroke-linecap="round"><path d="M86 42 l3 4"/><path d="M114 42 l-3 4"/><path d="M86 70 l3 -4"/><path d="M114 70 l-3 -4"/></g>`;
      body += sparkle(118, 38, 8) + sparkle(80, 66, 4, 0.8);
    }
  }

  if (type === "necklace") {
    body += `<path d="M28 10 C34 90 72 128 100 134 C128 128 166 90 172 10" fill="none" stroke="url(#${mid})" stroke-width="2.6" stroke-dasharray="4 2.2"/>
      <path d="M28 10 C34 90 72 128 100 134 C128 128 166 90 172 10" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/>`;
    if (style === "pearl") {
      body += `<circle cx="100" cy="137" r="3" fill="none" stroke="url(#${mid})" stroke-width="2"/>`;
      body += roundGem(100, 156, 17, gid, g);
    } else if (style === "medallion") {
      body += `<circle cx="100" cy="137" r="3" fill="none" stroke="url(#${mid})" stroke-width="2"/>
        <circle cx="100" cy="162" r="24" fill="url(#${mid})"/>
        <circle cx="100" cy="162" r="19" fill="none" stroke="url(#${mid2})" stroke-width="1.5"/>`;
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16;
        body += `<line x1="${100 + Math.cos(a) * 8}" y1="${162 + Math.sin(a) * 8}" x2="${100 + Math.cos(a) * 17}" y2="${162 + Math.sin(a) * 17}" stroke="${m.stops[3]}" stroke-opacity=".45" stroke-width="1.2"/>`;
      }
      body += roundGem(100, 162, 5.5, gid, g) + sparkle(116, 146, 6);
    } else {
      body += `<circle cx="100" cy="137" r="3" fill="none" stroke="url(#${mid})" stroke-width="2"/>
        <path d="M100 140 L100 146" stroke="url(#${mid})" stroke-width="2"/>`;
      body += `<g>${pearGem(100, 172, 15, gid, g)}</g>`;
      body += `<path d="M100 144 m-17 28 a17 17 0 0 0 34 0" fill="none" stroke="url(#${mid})" stroke-width="2.5" opacity=".9"/>`;
      body += sparkle(112, 160, 7);
    }
  }

  if (type === "earrings") {
    [62, 138].forEach((x, idx) => {
      if (style === "stud") {
        body += `<g>${roundGem(x, 100, 22, gid, g)}</g>
          <g stroke="url(#${mid})" stroke-width="4" stroke-linecap="round">
            <path d="M${x - 15} ${100 - 15} l4 4"/><path d="M${x + 15} ${100 - 15} l-4 4"/><path d="M${x - 15} ${100 + 15} l4 -4"/><path d="M${x + 15} ${100 + 15} l-4 -4"/></g>`;
        body += sparkle(x + 12, 84, 7);
      } else if (style === "hoop") {
        body += `<ellipse cx="${x}" cy="110" rx="26" ry="36" fill="none" stroke="url(#${mid})" stroke-width="8"/>
          <path d="M${x - 20} 124 A20 28 0 0 0 ${x + 8} 140" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>`;
        body += sparkle(x + 22, 92, 6 - idx);
      } else {
        body += `<circle cx="${x}" cy="62" r="11" fill="url(#${mid})"/>
          <circle cx="${x}" cy="62" r="7.5" fill="url(#${mid2})" opacity=".6"/>
          <path d="M${x} 73 L${x} 86" stroke="url(#${mid})" stroke-width="3" stroke-linecap="round"/>
          <circle cx="${x}" cy="86" r="3.2" fill="none" stroke="url(#${mid})" stroke-width="2"/>`;
        body += roundGem(x, 62, 6.5, gid, g);
        body += pearGem(x, 128, 18, gid, g) + sparkle(x + 12, 112, 7);
      }
    });
  }

  if (type === "bracelet") {
    if (style === "tennis") {
      body += `<ellipse cx="100" cy="108" rx="72" ry="34" fill="none" stroke="url(#${mid2})" stroke-width="5" opacity=".7"/>`;
      const n = 13;
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (i / n);
        const x = 100 - Math.cos(a) * 72;
        const y = 108 + Math.sin(a) * 34;
        const r = 7 + Math.sin(a) * 3.2;
        body += `<circle cx="${x}" cy="${y}" r="${r + 2.2}" fill="url(#${mid})"/>` + roundGem(x, y, r, gid, g);
      }
      body += sparkle(118, 132, 8) + sparkle(64, 124, 5);
    } else if (style === "cuff") {
      body += `<path d="M52 84 A64 26 0 0 1 148 84" fill="none" stroke="url(#${mid2})" stroke-width="26" stroke-linecap="round" opacity=".85"/>
        <path d="M36 104 A64 34 0 0 0 164 104" fill="none" stroke="url(#${mid})" stroke-width="38" stroke-linecap="round"/>
        <path d="M50 122 A54 26 0 0 0 150 122" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M60 140 l9 3 M94 148 l12 0 M131 143 l9 -3" stroke="${m.stops[3]}" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>`;
      body += sparkle(126, 136, 8);
    } else {
      body += `<ellipse cx="100" cy="108" rx="70" ry="36" fill="none" stroke="url(#${mid})" stroke-width="9"/>
        <path d="M44 122 A60 28 0 0 0 120 142" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>
        <circle cx="100" cy="144" r="11" fill="url(#${mid})"/>`;
      body += roundGem(100, 144, 8, gid, g) + sparkle(110, 130, 7);
    }
  }

  return `<svg class="piece" viewBox="0 0 200 200" role="img" aria-hidden="true">${defs}<g filter="url(#s${uid})">${body}</g></svg>`;
}
