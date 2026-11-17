/**
 * Draws the People Jars icon set into assets/ with no image tools needed.
 * Run:  node scripts/make-icons.js
 *
 * Shapes are rounded rectangles described in a 1024x1024 design space and
 * rasterised with a signed-distance function, which gives smooth edges at any size.
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const INK = '#2B2233';
const GLASS = '#F1F7FA';
const LID = '#C58A4B';
const LID_DARK = '#A66F36';
const BACKGROUND = '#D9622B';
const NOTE_COLORS = ['#FFD166', '#F7A399', '#9FD8BD', '#A9C6F5', '#E0B8F2', '#FFBE7A', '#FFF1A8', '#FFD166'];

const DY = 19; // nudges the jar so it sits in the vertical centre

const box = (cx, cy, hw, hh, r, rot = 0) => ({ cx, cy: cy + DY, hw, hh, r, rot });

const bodyOuter = box(512, 548, 216, 226, 96);
const bodyInner = box(512, 548, 200, 210, 82);
const neckOuter = box(512, 322, 158, 30, 4);
const neckInner = box(512, 322, 144, 34, 2);
const lidOuter = box(512, 262, 180, 50, 26);
const lidInner = box(512, 262, 166, 36, 16);
const lidBand = box(512, 286, 170, 12, 0);
const shine = box(350, 500, 13, 105, 13);

const notePlaces = [
  [398, 702, -0.25],
  [522, 716, 0.18],
  [632, 698, -0.12],
  [448, 632, 0.3],
  [582, 628, -0.35],
  [384, 596, -0.5],
  [642, 586, 0.45],
  [508, 558, 0.1],
];

function rotated(cx, cy, dx, dy, rot) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

/** Layers, bottom to top. `clip` keeps a layer inside a shape, `cut` removes a shape from it. */
function colourLayers() {
  const layers = [
    { shape: neckOuter, color: INK },
    { shape: bodyOuter, color: INK },
    { shape: bodyInner, color: GLASS },
    { shape: neckInner, color: GLASS },
  ];
  notePlaces.forEach(([x, y, rot], i) => {
    layers.push({ shape: box(x, y, 71, 50, 12, rot), color: INK, clip: bodyInner });
    layers.push({ shape: box(x, y, 65, 44, 8, rot), color: NOTE_COLORS[i], clip: bodyInner });
    const [ax, ay] = rotated(x, y, -8, -11, rot);
    const [bx, by] = rotated(x, y, -18, 11, rot);
    layers.push({ shape: box(ax, ay, 38, 4.5, 4, rot), color: INK, alpha: 0.4, clip: bodyInner });
    layers.push({ shape: box(bx, by, 28, 4.5, 4, rot), color: INK, alpha: 0.4, clip: bodyInner });
  });
  layers.push({ shape: shine, color: '#FFFFFF', alpha: 0.8, clip: bodyInner });
  layers.push({ shape: lidOuter, color: INK });
  layers.push({ shape: lidInner, color: LID });
  layers.push({ shape: lidBand, color: LID_DARK, clip: lidInner });
  return layers;
}

/** One-colour silhouette for Android's themed icons: lid, jar outline and the notes. */
function monoLayers() {
  const white = '#FFFFFF';
  const layers = [
    { shape: bodyOuter, color: white, cut: bodyInner },
    { shape: neckOuter, color: white, cut: neckInner },
    { shape: lidOuter, color: white },
  ];
  notePlaces.forEach(([x, y, rot]) => layers.push({ shape: box(x, y, 60, 40, 8, rot), color: white, clip: bodyInner }));
  return layers;
}

function hex(c) {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

function distance(s, px, py) {
  let x = px - s.cx;
  let y = py - s.cy;
  if (s.rot) {
    const c = Math.cos(-s.rot);
    const sn = Math.sin(-s.rot);
    [x, y] = [x * c - y * sn, x * sn + y * c];
  }
  const qx = Math.abs(x) - (s.hw - s.r);
  const qy = Math.abs(y) - (s.hh - s.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - s.r;
}

/**
 * @param size   output width and height in pixels
 * @param scale  how big the jar is drawn (1 = as designed)
 * @param bg     background colour, or null for transparent
 */
function render(file, size, scale, layers, bg) {
  const png = new PNG({ width: size, height: size });
  const unit = (size / 1024) * scale; // output pixels per design unit
  const cover = (shape, x, y) => Math.min(1, Math.max(0, 0.5 - distance(shape, x, y) * unit));
  const prepared = layers.map((l) => ({ ...l, rgb: hex(l.color) }));
  const back = bg ? hex(bg) : null;

  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size * 1024 - 512) / scale + 512;
      const y = ((j + 0.5) / size * 1024 - 512) / scale + 512;
      // Premultiplied colour, composited front-over-back.
      let r = back ? back[0] : 0;
      let g = back ? back[1] : 0;
      let b = back ? back[2] : 0;
      let a = back ? 1 : 0;
      for (const l of prepared) {
        let c = cover(l.shape, x, y) * (l.alpha ?? 1);
        if (c <= 0) continue;
        if (l.clip) c *= cover(l.clip, x, y);
        if (l.cut) c *= 1 - cover(l.cut, x, y);
        if (c <= 0) continue;
        r = l.rgb[0] * c + r * (1 - c);
        g = l.rgb[1] * c + g * (1 - c);
        b = l.rgb[2] * c + b * (1 - c);
        a = c + a * (1 - c);
      }
      const o = (j * size + i) * 4;
      png.data[o] = a > 0 ? Math.round(r / a) : 0;
      png.data[o + 1] = a > 0 ? Math.round(g / a) : 0;
      png.data[o + 2] = a > 0 ? Math.round(b / a) : 0;
      png.data[o + 3] = Math.round(a * 255);
    }
  }
  const out = path.join(__dirname, '..', 'assets', file);
  fs.writeFileSync(out, PNG.sync.write(png));
  console.log(`${file}  ${size}x${size}`);
}

const colour = colourLayers();
render('icon.png', 1024, 1.22, colour, BACKGROUND);
// Android crops adaptive icons to the middle two thirds, so the jar is drawn smaller there.
render('android-icon-foreground.png', 1024, 0.95, colour, null);
render('android-icon-background.png', 512, 1, [], BACKGROUND);
render('android-icon-monochrome.png', 432, 0.95, monoLayers(), null);
render('splash-icon.png', 1024, 1.1, colour, null);
render('favicon.png', 48, 1.3, colour, BACKGROUND);
