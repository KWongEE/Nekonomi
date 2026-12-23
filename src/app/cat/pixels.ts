// The Nekonomi cat's pixel art (Issue #21), drawn in code. Each pose is built
// from simple shapes on a 40×32 grid of palette keys, then outlined, so the
// body width can follow the cat's shape. Coats are palettes over the same keys.
// Pure: no React, so it's unit-tested and cached per pose and shape.
import type { CatCoat } from "./coats";
import type { Pose, ShapeStep } from "./cat-state";
import type { DishSprite, MealSprite } from "./sprites";

export const WIDTH = 40;
export const HEIGHT = 32;

/** One cell: a palette key, or "" for transparent. */
export type Grid = string[][];
export type Frame = { grid: Grid; ms: number; say?: string };

// Palette keys:
//   o outline   f fur       t tabby stripe   s patch A    c patch B
//   b belly     p pink      e eye            w eye shine
//   k bowl      K bowl rim  d food           D food shade
//   y yarn      Y yarn dark z zzz            g ground shadow
export type Palette = Record<string, string>;

const SHARED: Palette = {
  k: "#5b8bd9",
  K: "#3c64a8",
  d: "#d7a15e",
  D: "#a8703a",
  y: "#e86a8a",
  Y: "#b8476a",
  z: "#cbd5e1",
  g: "#0f172a",
  w: "#ffffff",
};

export const PALETTES: Record<CatCoat, Palette> = {
  orange: { ...SHARED, o: "#3d2516", f: "#f0a04b", t: "#c96f28", s: "#f0a04b", c: "#f0a04b", b: "#fde6c8", p: "#f29aa4", e: "#2a2320" },
  black: { ...SHARED, o: "#5a5a70", f: "#34343f", t: "#34343f", s: "#34343f", c: "#34343f", b: "#50505f", p: "#d98b96", e: "#e8d44d", w: "#fffbe0" },
  grey: { ...SHARED, o: "#262b32", f: "#a3adb8", t: "#7d8794", s: "#a3adb8", c: "#a3adb8", b: "#e3e7eb", p: "#f0a1ab", e: "#26303a" },
  calico: { ...SHARED, o: "#3a2e26", f: "#f7f1e8", t: "#f7f1e8", s: "#ef9a45", c: "#3b3330", b: "#ffffff", p: "#f29aa4", e: "#2a2320" },
};

// Keys that never get an outline drawn around them.
const UNOUTLINED = new Set(["z", "g"]);

// Half-width of the body for each shape, Noodle to Bao.
export const BODY_RX = [5, 6, 7, 8.5, 10] as const;

// ─── Drawing helpers ──────────────────────────────────────

function blank(): Grid {
  return Array.from({ length: HEIGHT }, () => Array<string>(WIDTH).fill(""));
}

function px(g: Grid, x: number, y: number, key: string) {
  if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) g[y][x] = key;
}

function rect(g: Grid, x: number, y: number, w: number, h: number, key: string) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(g, x + i, y + j, key);
}

/** Fill every cell whose center is inside the ellipse. */
function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, key: string, onlyOver?: string) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (onlyOver !== undefined && g[y]?.[x] !== onlyOver) continue;
      px(g, x, y, key);
    }
  }
}

/** Draw rows of a little pattern ("#" = key, anything else = skip). */
function stamp(g: Grid, x: number, y: number, rows: string[], key: string) {
  rows.forEach((row, j) => [...row].forEach((ch, i) => ch === "#" && px(g, x + i, y + j, key)));
}

/** Outline every empty cell that touches a drawn one (4 neighbors). */
function outline(g: Grid) {
  const edge: [number, number][] = [];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (g[y][x]) continue;
      const near = [g[y - 1]?.[x], g[y + 1]?.[x], g[y]?.[x - 1], g[y]?.[x + 1]];
      if (near.some((k) => k && !UNOUTLINED.has(k) && k !== "o" && !k.startsWith("S"))) edge.push([x, y]);
    }
  }
  for (const [x, y] of edge) g[y][x] = "o";
}

/** A soft shadow on the ground, only where nothing is drawn. */
function shadow(g: Grid, cx: number, rx: number) {
  for (let x = Math.round(cx - rx); x < Math.round(cx + rx); x++) if (!g[HEIGHT - 1][x]) px(g, x, HEIGHT - 1, "g");
}

// ─── Body parts ───────────────────────────────────────────

type Face = "open" | "blink" | "closed" | "happy" | "meow";

/** A front-facing head centered on `cx` (a pixel boundary), with its top at about `top`. */
function head(g: Grid, cx: number, top: number, chubby: boolean, face: Face) {
  const cy = top + 6;
  const rx = chubby ? 7.5 : 7;
  // Ears, drawn first so the head overlaps their base.
  for (const side of [-1, 1]) {
    const base = side < 0 ? cx - 7 : cx + 3;
    stamp(g, base, top - 2, side < 0 ? ["##", "###", "####"] : ["  ##", " ###", "####"], "f");
    stamp(g, base, top - 1, side < 0 ? [" ", " #", " ##"] : ["  ", "  # ", " ## "].map((r) => r.padEnd(4)), "p");
  }
  ellipse(g, cx, cy, rx, 6, "f");
  // Calico patch over the left ear and brow; tabby stripes on the forehead.
  ellipse(g, cx - 4, top + 2, 3.5, 2.5, "s", "f");
  ellipse(g, cx + 5, top + 1, 2.5, 1.8, "c", "f");
  for (const x of [cx - 3, cx - 1, cx, cx + 2]) rect(g, x, top + 1, 1, x === cx - 1 || x === cx ? 2 : 1, "t");
  // Muzzle, nose and mouth.
  ellipse(g, cx, cy + 3, 3, 1.8, "b");
  rect(g, cx - 1, cy + 2, 2, 1, "p");
  if (face === "meow") {
    rect(g, cx - 1, cy + 3, 2, 2, "p");
    px(g, cx - 2, cy + 3, "o");
    px(g, cx + 1, cy + 3, "o");
  } else {
    // A small "w" smile under the nose.
    px(g, cx - 2, cy + 3, "o");
    px(g, cx - 1, cy + 4, "o");
    px(g, cx, cy + 4, "o");
    px(g, cx + 1, cy + 3, "o");
  }
  // Eyes.
  for (const ex of [cx - 4, cx + 2]) {
    if (face === "open" || face === "meow") {
      rect(g, ex, cy - 1, 2, 2, "e");
      px(g, ex, cy - 1, "w");
    } else if (face === "blink" || face === "closed") {
      rect(g, ex, cy, 2, 1, "o");
    } else {
      // happy: ^ ^
      px(g, ex, cy, "o");
      px(g, ex + 1, cy - 1, "o");
      px(g, ex + 2, cy, "o");
    }
  }
}

/** A sitting body centered on `cx`. */
function sittingBody(g: Grid, cx: number, shape: ShapeStep, tail: "down" | "up" | "none") {
  const rx = BODY_RX[shape];
  // Tail first, curling up behind the right side.
  const tx = Math.round(cx + rx) - 2;
  const path = tail === "up"
    ? [[0, 27], [2, 27], [4, 26], [5, 24], [5, 22], [4, 20]]
    : [[0, 27], [2, 27], [4, 27], [6, 26], [7, 24], [7, 22]];
  if (tail !== "none") {
    for (const [dx, y] of path) rect(g, tx + dx, y, 2, 2, "f");
    rect(g, tx + path.at(-1)![0], path.at(-1)![1], 2, 1, "t");
  }
  ellipse(g, cx, 23.5, rx, 6.5, "f");
  ellipse(g, cx + rx * 0.45, 22, rx * 0.45, 3, "c", "f");
  ellipse(g, cx, 24.5, Math.max(rx - 2.5, 2.5), 4.5, "b");
  // Stripes down the flanks.
  for (const y of [20, 23]) {
    rect(g, Math.round(cx - rx) + 1, y, 2, 1, "t");
    rect(g, Math.round(cx + rx) - 3, y, 2, 1, "t");
  }
}

function paws(g: Grid, cx: number, rx: number, raised: "none" | "left" | "right") {
  for (const side of [-1, 1] as const) {
    const up = (raised === "left" && side < 0) || (raised === "right" && side > 0);
    if (up) {
      // A leg reaching out past the body's edge, paw up.
      const x = side < 0 ? Math.round(cx - rx) - 3 : Math.round(cx + rx);
      rect(g, x, 17, 3, 6, "f");
      rect(g, x, 16, 3, 2, "b");
    } else {
      rect(g, side < 0 ? cx - 4 : cx + 1, 28, 3, 2, "b");
    }
  }
}

function bowl(g: Grid, x: number, food: "none" | "full") {
  if (food === "full") {
    ellipse(g, x + 5, 27, 4, 1.6, "d");
    rect(g, x + 3, 26, 1, 1, "D");
    rect(g, x + 6, 26, 1, 1, "D");
  }
  rect(g, x, 27, 10, 1, "K");
  rect(g, x + 1, 28, 8, 2, "k");
  rect(g, x + 2, 30, 6, 1, "k");
}

function yarn(g: Grid, cx: number, cy: number) {
  ellipse(g, cx, cy, 3.2, 3.2, "y");
  // Wound strands.
  px(g, cx - 2, cy - 1, "Y");
  px(g, cx - 1, cy - 2, "Y");
  px(g, cx - 1, cy + 1, "Y");
  px(g, cx, cy, "Y");
  px(g, cx + 1, cy - 1, "Y");
  px(g, cx + 1, cy + 2, "Y");
  px(g, cx + 2, cy + 1, "Y");
}

const Z_BIG = ["####", "  # ", " #  ", "####"];
const Z_SMALL = ["###", " # ", "###"];

// ─── Poses ────────────────────────────────────────────────

function sitting(shape: ShapeStep, cx: number, opts: { face?: Face; tailUp?: boolean; raised?: "none" | "left" | "right" } = {}) {
  const g = blank();
  sittingBody(g, cx, shape, opts.tailUp ? "up" : "down");
  paws(g, cx, BODY_RX[shape], opts.raised ?? "none");
  head(g, cx, 7, shape >= 3, opts.face ?? "open");
  return g;
}

function finish(g: Grid, cx: number, rx: number): Grid {
  outline(g);
  shadow(g, cx, rx + 2);
  return g;
}

function idleFrames(shape: ShapeStep): Frame[] {
  const cx = 20;
  const rx = BODY_RX[shape];
  return [
    { grid: finish(sitting(shape, cx), cx, rx), ms: 1400 },
    { grid: finish(sitting(shape, cx, { tailUp: true }), cx, rx), ms: 700 },
    { grid: finish(sitting(shape, cx), cx, rx), ms: 1200 },
    { grid: finish(sitting(shape, cx, { face: "blink" }), cx, rx), ms: 160 },
  ];
}

function playFrames(shape: ShapeStep): Frame[] {
  const cx = 16;
  const rx = BODY_RX[shape];
  const frame = (raised: "left" | "right" | "none", ballY: number, tailUp: boolean) => {
    const g = sitting(shape, cx, { raised, tailUp });
    yarn(g, 33, ballY);
    return finish(g, cx, rx);
  };
  return [
    { grid: frame("right", 27, false), ms: 320 },
    { grid: frame("none", 22, true), ms: 320 },
    { grid: frame("left", 27, false), ms: 320 },
    { grid: frame("none", 23, true), ms: 320 },
  ];
}

function napFrames(shape: ShapeStep): Frame[] {
  const frame = (breath: number, zs: number) => {
    const g = blank();
    const rx = BODY_RX[shape] + 4.5;
    const ry = 5 + (shape - 2) * 0.5 + breath;
    const cx = 22;
    // Tail curled up at the back.
    for (const [x, y] of [[cx + rx - 3, 27], [cx + rx - 1, 26], [cx + rx, 24], [cx + rx, 22]]) rect(g, Math.round(x), y, 2, 2, "f");
    ellipse(g, cx, 31 - ry, rx, ry, "f");
    ellipse(g, cx + 3, 30.5 - ry * 1.4, rx * 0.4, ry * 0.5, "c", "f");
    for (const x of [cx - 2, cx + 2, cx + 6]) rect(g, Math.round(x), Math.round(31 - ry * 2) + 1, 1, 2, "t");
    // Head resting on the front paws, facing left.
    const hx = Math.round(cx - rx) + 4;
    const top = 31 - Math.round(ry) - 7;
    stamp(g, hx - 6, top - 1, ["##", "###", "####"], "f");
    stamp(g, hx + 2, top - 1, ["  ##", " ###", "####"], "f");
    // An outline ring first, so the head stands out from the body behind it.
    ellipse(g, hx, top + 5.5, 7.5, 6, "o");
    ellipse(g, hx, top + 5.5, 6.5, 5, "f");
    ellipse(g, hx - 3, top + 2, 3, 2.2, "s", "f");
    ellipse(g, hx - 0.5, top + 8, 2.6, 1.5, "b");
    rect(g, hx - 1, top + 7, 2, 1, "p");
    rect(g, hx - 4, top + 5, 2, 1, "o");
    rect(g, hx + 2, top + 5, 2, 1, "o");
    rect(g, hx - 6, 29, 4, 2, "b");
    outline(g);
    if (zs >= 1) stamp(g, hx + 6, top - 3, Z_SMALL, "z");
    if (zs >= 2) stamp(g, hx + 10, top - 8, Z_BIG, "z");
    shadow(g, cx, rx + 1);
    return g;
  };
  return [
    { grid: frame(0, 1), ms: 900 },
    { grid: frame(0.4, 2), ms: 900 },
  ];
}

function hungryFrames(shape: ShapeStep): Frame[] {
  const cx = 14;
  const rx = BODY_RX[shape];
  const frame = (face: Face) => {
    const g = sitting(shape, cx, { face });
    bowl(g, 28, "none");
    return finish(g, cx, rx);
  };
  return [
    { grid: frame("open"), ms: 1100 },
    { grid: frame("meow"), ms: 700, say: "meow" },
    { grid: frame("open"), ms: 900 },
    { grid: frame("blink"), ms: 160 },
  ];
}

function eatFrames(shape: ShapeStep): Frame[] {
  const cx = 14;
  const rx = BODY_RX[shape];
  const frame = (dip: number) => {
    const g = blank();
    sittingBody(g, cx, shape, "none");
    paws(g, cx, rx, "none");
    bowl(g, 27, "full");
    // Head lowered toward the bowl.
    head(g, cx + 5, 11 + dip, shape >= 3, "happy");
    return finish(g, cx, rx);
  };
  return [
    { grid: frame(0), ms: 260 },
    { grid: frame(1), ms: 260 },
  ];
}

const BUILDERS: Record<Pose, (shape: ShapeStep) => Frame[]> = {
  idle: idleFrames,
  play: playFrames,
  nap: napFrames,
  hungry: hungryFrames,
  eat: eatFrames,
};

const cache = new Map<string, Frame[]>();

/** The animation frames for a pose at a shape, built once and reused. */
export function catFrames(pose: Pose, shape: ShapeStep): Frame[] {
  const key = `${pose}:${shape}`;
  let frames = cache.get(key);
  if (!frames) {
    frames = BUILDERS[pose](shape);
    cache.set(key, frames);
  }
  return frames;
}

// ─── Rendering help ───────────────────────────────────────

export type Run = { x: number; y: number; w: number; key: string };

/** A grid as horizontal runs of one key, so it draws with few SVG rects. */
export function toRuns(grid: Grid): Run[] {
  const runs: Run[] = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const key = row[x];
      let w = 1;
      while (x + w < row.length && row[x + w] === key) w++;
      if (key) runs.push({ x, y, w, key });
      x += w;
    }
  });
  return runs;
}

/** The hunger bowl: a 12×6 grid with 0 to 3 rows of food. */
export function bowlMeterGrid(level: 0 | 1 | 2 | 3): string[][] {
  const g = Array.from({ length: 6 }, () => Array<string>(12).fill(""));
  const put = (x: number, y: number, w: number, key: string) => {
    for (let i = 0; i < w; i++) g[y][x + i] = key;
  };
  // Food, from the top row down, so fuller bowls fill higher.
  if (level >= 3) put(3, 0, 6, "d");
  if (level >= 2) put(2, 1, 8, "d");
  if (level >= 1) put(1, 2, 10, "D");
  put(0, 2, 1, "K");
  put(11, 2, 1, "K");
  if (level < 1) put(1, 2, 10, "K");
  put(1, 3, 10, "k");
  put(2, 4, 8, "k");
  put(3, 5, 6, "K");
  return g;
}

const headOnly = head;

// ─── Dish sprites (Issue #25) ─────────────────────────────

/** A bowl of rice with a sprig of green: what the cat eats for a home meal without a drawing. */
export const GENERIC_DISH: DishSprite = {
  palette: ["#3b2a20", "#eef2f8", "#b8c4d4", "#5b8bd9", "#fffaf0", "#e6d8bd", "#cbd5e1", "#6bbf59"],
  rows: [
    "......6....6....",
    ".....6....6.....",
    "......6....6....",
    "................",
    ".....000000.....",
    "...0044474400...",
    "..045444444540..",
    ".00000000000000.",
    ".01111111111110.",
    ".01333333333310.",
    "..011111111110..",
    "..021111111120..",
    "...0221111220...",
    "....00000000....",
    ".....022220.....",
    ".....000000.....",
  ],
};

/** A takeout pail with a wire handle: what the cat eats for a meal out. */
export const TAKEOUT_BOX: DishSprite = {
  palette: ["#3a2a22", "#f4f1ea", "#d6d0c4", "#d64545", "#8a8f98", "#e4ddcf"],
  rows: [
    "................",
    "......4444......",
    ".....4....4.....",
    "....4......4....",
    "...4........4...",
    "..000000000000..",
    "..011111111110..",
    "..055555555550..",
    "...0111111110...",
    "...0133333310...",
    "...0131111310...",
    "...0111111110...",
    "....01111120....",
    "....01111220....",
    "....00000000....",
    "................",
  ],
};

/** The drawing the cat eats for a meal: its own, or the fallback for its kind. */
export function spriteFor(meal: MealSprite): DishSprite {
  if (meal.kind === "drawn") return meal.sprite;
  return meal.kind === "takeout" ? TAKEOUT_BOX : GENERIC_DISH;
}

/** A sprite as a grid whose keys are "S" plus the palette digit, e.g. "S3". Bites from the left blank the first `bitten` columns. */
export function spriteGrid(sprite: DishSprite, bitten = 0): Grid {
  return sprite.rows.map((row) => [...row].map((ch, x) => (ch === "." || x < bitten ? "" : `S${ch}`)));
}

/** The color for a grid key: the coat's palette, or the dish sprite's for "S…" keys. */
export function keyColor(key: string, palette: Palette, sprite?: DishSprite): string | undefined {
  if (key.startsWith("S")) return sprite?.palette[parseInt(key.slice(1), 16)];
  return palette[key];
}

const BITES = [0, 0, 4, 4, 8, 8, 12, 12, 16];

/**
 * The cat eating a dish: head down over the sprite, which disappears a bite
 * at a time from the left, ending with an empty spot and a happy cat. Played
 * once; not cached, since every dish is different.
 */
export function eatSpriteFrames(shape: ShapeStep, sprite: DishSprite): Frame[] {
  const cx = 13;
  const rx = BODY_RX[shape];
  return BITES.map((bitten, i) => {
    const g = blank();
    sittingBody(g, cx, shape, "none");
    paws(g, cx, rx, "none");
    outline(g);
    // The dish on the ground to the right, under the cat's lowered head.
    const dish = spriteGrid(sprite, bitten);
    dish.forEach((row, y) => row.forEach((key, x) => key && px(g, 20 + x, 16 + y, key)));
    const done = i === BITES.length - 1;
    const head = blank();
    headOnly(head, cx + 5, done ? 9 : 11 + (i % 2), shape >= 3, done ? "happy" : i % 2 ? "happy" : "closed");
    outline(head);
    head.forEach((row, y) => row.forEach((key, x) => key && (g[y][x] = key)));
    shadow(g, cx, rx + 2);
    return { grid: g, ms: done ? 700 : 300 };
  });
}
