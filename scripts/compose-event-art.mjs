/**
 * Composes the twelve final-project event images from the game's own location paintings
 * (public/art/places/*.jpg) plus event-specific elements drawn with the Canvas 2D API.
 * Output: public/art/events/<event-id>.webp (1280×720).
 *
 * Usage: node scripts/compose-event-art.mjs "<path to chrome.exe>"
 * Requires a local Chrome/Chromium (headless). No npm dependencies.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.argv[2];
if (!chrome) throw new Error('Pass the path to a Chrome executable.');
const root = resolve(import.meta.dirname, '..');
const places = ['party', 'office', 'street', 'dorm', 'career', 'apartment', 'graduation', 'cafe', 'quad', 'dining', 'library'];
const images = Object.fromEntries(
  places.map((name) => [name, `data:image/jpeg;base64,${readFileSync(join(root, 'public/art/places', `${name}.jpg`)).toString('base64')}`]),
);

// Everything below runs inside headless Chrome.
const pageScript = String.raw`
const W = 1280, H = 720;
let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function load(src) { return new Promise((ok, fail) => { const img = new Image(); img.onload = () => ok(img); img.onerror = fail; img.src = src; }); }

function base(ctx, img, filter, crop = [0, 0, 1280, 720]) {
  ctx.save(); ctx.filter = filter; ctx.drawImage(img, ...crop, 0, 0, W, H); ctx.restore();
}
function glow(ctx, x, y, r, color, alpha, mode = 'screen') {
  ctx.save(); ctx.globalCompositeOperation = mode; ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
}
function wash(ctx, color, alpha, mode) {
  ctx.save(); ctx.globalCompositeOperation = mode; ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); ctx.restore();
}
function vignette(ctx, strength = 0.55) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,6,4,' + strength + ')');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function grain(ctx, amount = 14) {
  const data = ctx.getImageData(0, 0, W, H); const d = data.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rand() - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(data, 0, 0);
}
/** Draws on a separate layer, then blends it with a slight blur so shapes sit in the painting. */
function layer(ctx, draw, soften = 0.7) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const l = c.getContext('2d');
  draw(l);
  ctx.save(); ctx.filter = 'blur(' + soften + 'px)'; ctx.drawImage(c, 0, 0); ctx.restore();
}
function brushRect(l, x, y, w, h, fill, rot = 0, shadow = 18) {
  l.save(); l.translate(x + w / 2, y + h / 2); l.rotate(rot);
  l.shadowColor = 'rgba(20,10,5,0.45)'; l.shadowBlur = shadow; l.shadowOffsetY = shadow / 3;
  l.fillStyle = fill; l.fillRect(-w / 2, -h / 2, w, h); l.restore();
}
function textLines(l, x, y, w, rows, color, gap = 14, rot = 0) {
  l.save(); l.translate(x, y); l.rotate(rot); l.strokeStyle = color; l.lineWidth = 3; l.lineCap = 'round';
  for (let r = 0; r < rows; r += 1) { l.beginPath(); l.moveTo(0, r * gap); l.lineTo(w * (0.6 + rand() * 0.4), r * gap); l.stroke(); }
  l.restore();
}
function cup(l, x, y, s, color, steam) {
  l.save(); l.translate(x, y); l.scale(s, s);
  l.shadowColor = 'rgba(20,10,5,0.5)'; l.shadowBlur = 16; l.shadowOffsetY = 6;
  l.fillStyle = color; l.beginPath(); l.moveTo(-40, -60); l.lineTo(40, -60); l.lineTo(32, 40); l.quadraticCurveTo(0, 52, -32, 40); l.closePath(); l.fill();
  l.shadowBlur = 0; l.fillStyle = 'rgba(255,255,255,0.25)'; l.fillRect(-30, -50, 10, 70);
  l.fillStyle = '#6b3f22'; l.beginPath(); l.ellipse(0, -60, 40, 10, 0, 0, Math.PI * 2); l.fill();
  l.strokeStyle = color; l.lineWidth = 9; l.beginPath(); l.arc(46, -18, 18, -1.2, 1.2); l.stroke();
  if (steam) {
    l.strokeStyle = 'rgba(255,250,240,0.55)'; l.lineWidth = 5;
    for (const dx of [-14, 8]) { l.beginPath(); l.moveTo(dx, -74); l.bezierCurveTo(dx - 16, -100, dx + 18, -118, dx - 4, -150); l.stroke(); }
  }
  l.restore();
}

const SCENES = {
  'underage-party-incident': async (ctx, img) => {
    base(ctx, img.party, 'brightness(0.62) saturate(0.85) contrast(1.05)');
    glow(ctx, 120, 260, 760, 'rgba(255,40,40,1)', 0.5);
    glow(ctx, 1100, 160, 760, 'rgba(40,90,255,1)', 0.55);
    wash(ctx, 'rgb(120,40,90)', 0.12, 'soft-light');
    layer(ctx, (l) => {
      const g = l.createLinearGradient(860, 300, 520, 720);
      g.addColorStop(0, 'rgba(255,250,225,0.32)'); g.addColorStop(1, 'rgba(255,250,225,0)');
      l.filter = 'blur(18px)'; l.fillStyle = g; l.beginPath(); l.moveTo(842, 300); l.lineTo(880, 310); l.lineTo(760, 720); l.lineTo(360, 720); l.closePath(); l.fill(); l.filter = 'none';
      brushRect(l, 420, 520, 210, 150, '#efe6d2', -0.08, 22);
      textLines(l, 440, 548, 160, 6, 'rgba(60,45,35,0.6)', 16, -0.08);
      l.save(); l.translate(560, 552); l.rotate(-0.08); l.strokeStyle = 'rgba(170,30,30,0.9)'; l.lineWidth = 5; l.strokeRect(-6, -14, 70, 30); l.restore();
    }, 1.1);
    vignette(ctx, 0.7);
  },
  'academic-warning': async (ctx, img) => {
    base(ctx, img.office, 'saturate(0.5) brightness(0.8) contrast(1.05)');
    wash(ctx, 'rgb(40,70,120)', 0.28, 'multiply');
    glow(ctx, 640, 560, 380, 'rgba(255,214,150,1)', 0.45);
    layer(ctx, (l) => {
      brushRect(l, 470, 430, 340, 250, '#f3ecdc', 0.05, 26);
      textLines(l, 500, 470, 260, 9, 'rgba(50,45,40,0.55)', 20, 0.05);
      l.save(); l.translate(720, 520); l.rotate(0.05);
      l.strokeStyle = 'rgba(185,25,25,0.92)'; l.lineWidth = 7; l.beginPath(); l.ellipse(0, 0, 58, 50, -0.2, 0, Math.PI * 2); l.stroke();
      l.fillStyle = 'rgba(185,25,25,0.92)'; l.font = 'bold 76px Georgia'; l.textAlign = 'center'; l.textBaseline = 'middle'; l.fillText('D', 0, 4);
      l.restore();
    }, 0.8);
    vignette(ctx, 0.62);
  },
  scholarship: async (ctx, img) => {
    base(ctx, img.office, 'sepia(0.25) saturate(1.15) brightness(1.04)');
    layer(ctx, (l) => {
      l.globalCompositeOperation = 'screen';
      for (let i = 0; i < 5; i += 1) {
        const g = l.createLinearGradient(80, 0, 700, 720); g.addColorStop(0, 'rgba(255,220,150,0.28)'); g.addColorStop(1, 'rgba(255,220,150,0)');
        l.fillStyle = g; l.beginPath(); l.moveTo(60 + i * 70, 0); l.lineTo(110 + i * 70, 0); l.lineTo(720 + i * 90, 720); l.lineTo(600 + i * 90, 720); l.closePath(); l.fill();
      }
    }, 6);
    layer(ctx, (l) => {
      brushRect(l, 450, 420, 380, 240, '#f4ead3', -0.06, 28);
      l.save(); l.translate(640, 540); l.rotate(-0.06);
      l.strokeStyle = 'rgba(120,95,60,0.45)'; l.lineWidth = 3; l.beginPath(); l.moveTo(-190, -120); l.lineTo(0, 10); l.lineTo(190, -120); l.stroke();
      const seal = l.createRadialGradient(-8, 2, 4, 0, 10, 42); seal.addColorStop(0, '#f6d26a'); seal.addColorStop(1, '#a8741c');
      l.fillStyle = seal; l.beginPath(); l.arc(0, 10, 40, 0, Math.PI * 2); l.fill();
      l.strokeStyle = 'rgba(255,240,190,0.7)'; l.lineWidth = 3; l.beginPath(); l.arc(0, 10, 28, 0, Math.PI * 2); l.stroke();
      l.restore();
    }, 0.7);
    glow(ctx, 640, 520, 300, 'rgba(255,230,160,1)', 0.25);
    vignette(ctx, 0.45);
  },
  'unexpected-expense': async (ctx, img) => {
    base(ctx, img.street, 'brightness(0.78) saturate(0.95)');
    glow(ctx, 520, 600, 170, 'rgba(255,160,30,1)', 0.85);
    glow(ctx, 760, 600, 170, 'rgba(255,160,30,1)', 0.85);
    layer(ctx, (l) => {
      l.save(); l.translate(1000, 140); l.rotate(0.12);
      l.shadowColor = 'rgba(0,0,0,0.5)'; l.shadowBlur = 24; l.shadowOffsetY = 10;
      l.fillStyle = '#f7f3ea'; l.beginPath(); l.moveTo(0, 0); l.lineTo(170, 0); l.lineTo(170, 520);
      for (let x = 170; x > 0; x -= 17) l.lineTo(x - 8.5, 534), l.lineTo(x - 17, 520);
      l.closePath(); l.fill(); l.shadowBlur = 0;
      textLines(l, 18, 30, 130, 18, 'rgba(70,70,70,0.6)', 20, 0);
      l.fillStyle = 'rgba(30,30,30,0.85)'; l.fillRect(18, 420, 134, 6); l.fillRect(18, 446, 134, 14);
      l.restore();
    }, 0.6);
    vignette(ctx, 0.6);
  },
  'roommate-conflict': async (ctx, img) => {
    base(ctx, img.dorm, 'brightness(0.6) saturate(0.85)');
    layer(ctx, (l) => {
      const warm = l.createLinearGradient(0, 0, W / 2, 0); warm.addColorStop(0, 'rgba(255,150,60,0.32)'); warm.addColorStop(1, 'rgba(255,150,60,0.05)');
      l.fillStyle = warm; l.fillRect(0, 0, W / 2, H);
      const cold = l.createLinearGradient(W / 2, 0, W, 0); cold.addColorStop(0, 'rgba(60,110,255,0.05)'); cold.addColorStop(1, 'rgba(60,110,255,0.38)');
      l.fillStyle = cold; l.fillRect(W / 2, 0, W / 2, H);
    }, 0);
    glow(ctx, 1010, 380, 260, 'rgba(120,170,255,1)', 0.7);
    layer(ctx, (l) => {
      brushRect(l, 940, 330, 150, 96, '#9cc4ff', 0.02, 30);
      l.save(); l.translate(640, 470); l.rotate(0.03);
      l.fillStyle = 'rgba(214,190,120,0.8)'; l.beginPath(); l.moveTo(-4, 40); l.lineTo(4, 40); l.lineTo(16, 260); l.lineTo(-14, 260); l.closePath(); l.fill();
      l.strokeStyle = 'rgba(120,100,60,0.35)'; l.lineWidth = 1; for (let y = 60; y < 260; y += 14) { l.beginPath(); l.moveTo(-10, y); l.lineTo(10, y + 3); l.stroke(); }
      l.restore();
    }, 0.9);
    vignette(ctx, 0.7);
  },
  'internship-offer': async (ctx, img) => {
    base(ctx, img.career, 'brightness(1.06) saturate(1.05)');
    glow(ctx, 300, 120, 600, 'rgba(255,240,210,1)', 0.25);
    layer(ctx, (l) => {
      l.strokeStyle = '#2f5e8f'; l.lineWidth = 12; l.lineCap = 'round';
      l.beginPath(); l.moveTo(900, -20); l.quadraticCurveTo(960, 260, 1010, 400); l.stroke();
      l.beginPath(); l.moveTo(1150, -20); l.quadraticCurveTo(1090, 260, 1050, 400); l.stroke();
      brushRect(l, 940, 400, 180, 250, '#fbfaf6', 0.06, 30);
      l.save(); l.translate(1030, 525); l.rotate(0.06);
      l.fillStyle = '#2f5e8f'; l.fillRect(-90, -125, 180, 50);
      l.fillStyle = '#c9b8a4'; l.fillRect(-60, -55, 70, 80);
      textLines(l, 20, -40, 50, 4, 'rgba(60,60,60,0.6)', 18, 0);
      textLines(l, -60, 60, 120, 3, 'rgba(60,60,60,0.45)', 18, 0);
      l.restore();
    }, 0.7);
    vignette(ctx, 0.4);
  },
  'moving-out': async (ctx, img) => {
    base(ctx, img.apartment, 'brightness(1.0) saturate(1.05) sepia(0.12)');
    glow(ctx, 860, 160, 520, 'rgba(255,220,160,1)', 0.35);
    layer(ctx, (l) => {
      const box = (x, y, w, h, d) => {
        l.save(); l.shadowColor = 'rgba(20,10,5,0.5)'; l.shadowBlur = 22; l.shadowOffsetY = 10;
        l.fillStyle = '#b98a55'; l.fillRect(x, y, w, h); l.restore();
        l.fillStyle = '#9c7243'; l.beginPath(); l.moveTo(x + w, y); l.lineTo(x + w + d, y - d * 0.6); l.lineTo(x + w + d, y + h - d * 0.6); l.lineTo(x + w, y + h); l.closePath(); l.fill();
        l.fillStyle = '#cfa16b'; l.beginPath(); l.moveTo(x, y); l.lineTo(x + d, y - d * 0.6); l.lineTo(x + w + d, y - d * 0.6); l.lineTo(x + w, y); l.closePath(); l.fill();
        l.fillStyle = 'rgba(230,215,170,0.85)'; l.fillRect(x + w / 2 - 12, y, 24, h * 0.45);
        l.fillStyle = 'rgba(60,40,25,0.55)'; l.font = '22px Georgia'; l.fillText('BOOKS', x + 20, y + h - 24);
      };
      box(80, 520, 300, 190, 60);
      box(110, 360, 250, 160, 50);
      box(470, 590, 220, 130, 46);
    }, 0.8);
    vignette(ctx, 0.45);
  },
  'graduation-job-offer': async (ctx, img) => {
    base(ctx, img.graduation, 'brightness(1.04) saturate(1.1)');
    for (let i = 0; i < 26; i += 1) glow(ctx, rand() * W, rand() * H * 0.7, 18 + rand() * 30, ['rgba(255,230,140,1)', 'rgba(255,255,255,1)', 'rgba(255,190,120,1)'][i % 3], 0.35);
    layer(ctx, (l) => {
      l.save(); l.translate(1010, 470); l.rotate(-0.1);
      l.shadowColor = 'rgba(0,0,0,0.5)'; l.shadowBlur = 30; l.shadowOffsetY = 12;
      l.fillStyle = '#1b1715'; l.beginPath(); l.roundRect(-120, -230, 240, 470, 34); l.fill(); l.shadowBlur = 0;
      const screen = l.createLinearGradient(0, -210, 0, 210); screen.addColorStop(0, '#fdf6e6'); screen.addColorStop(1, '#efe3c6');
      l.fillStyle = screen; l.beginPath(); l.roundRect(-106, -214, 212, 438, 24); l.fill();
      l.fillStyle = '#ffffff'; l.beginPath(); l.roundRect(-92, -150, 184, 120, 16); l.fill();
      l.fillStyle = '#2d6a4f'; l.beginPath(); l.arc(-62, -118, 16, 0, Math.PI * 2); l.fill();
      textLines(l, -36, -124, 110, 2, 'rgba(40,40,40,0.75)', 16, 0);
      textLines(l, -76, -80, 150, 3, 'rgba(40,40,40,0.4)', 14, 0);
      l.restore();
    }, 0.6);
    glow(ctx, 1000, 400, 260, 'rgba(255,245,210,1)', 0.25);
    vignette(ctx, 0.4);
  },
  'friend-crashout': async (ctx, img) => {
    base(ctx, img.dorm, 'brightness(0.38) saturate(0.6) hue-rotate(-15deg)');
    wash(ctx, 'rgb(30,50,110)', 0.45, 'multiply');
    layer(ctx, (l) => {
      l.strokeStyle = 'rgba(200,220,255,0.35)'; l.lineWidth = 1.6;
      for (let i = 0; i < 140; i += 1) { const x = 640 + rand() * 200, y = 150 + rand() * 230; l.beginPath(); l.moveTo(x, y); l.lineTo(x - 4, y + 18 + rand() * 14); l.stroke(); }
    }, 0.3);
    glow(ctx, 560, 600, 300, 'rgba(160,200,255,1)', 0.8);
    layer(ctx, (l) => {
      l.save(); l.translate(560, 600); l.rotate(-0.35);
      l.shadowColor = 'rgba(150,190,255,0.8)'; l.shadowBlur = 40;
      l.fillStyle = '#111'; l.beginPath(); l.roundRect(-70, -130, 140, 260, 20); l.fill(); l.shadowBlur = 0;
      l.fillStyle = '#cfe0ff'; l.beginPath(); l.roundRect(-60, -120, 120, 240, 14); l.fill();
      const bubbles = [[-48, -100, 80], [-48, -66, 96], [-48, -32, 64], [-48, 2, 90], [-48, 36, 70]];
      for (const [x, y, w] of bubbles) { l.fillStyle = '#ffffff'; l.beginPath(); l.roundRect(x, y, w, 26, 10); l.fill(); }
      l.restore();
    }, 0.6);
    vignette(ctx, 0.8);
  },
  'friendship-conflict': async (ctx, img) => {
    base(ctx, img.cafe, 'saturate(0.55) brightness(0.82) contrast(1.08)');
    wash(ctx, 'rgb(70,90,130)', 0.25, 'multiply');
    layer(ctx, (l) => {
      l.fillStyle = 'rgba(70,45,30,0.55)'; l.fillRect(0, 600, W, 120);
      cup(l, 230, 610, 1.45, '#e9e2d6', false);
      cup(l, 1060, 615, 1.45, '#d9d2c6', false);
      l.strokeStyle = 'rgba(235,230,225,0.5)'; l.lineWidth = 3;
      l.beginPath(); l.moveTo(560, 720); l.lineTo(600, 650); l.lineTo(580, 610); l.lineTo(640, 560); l.lineTo(620, 520); l.lineTo(700, 450); l.stroke();
    }, 0.7);
    vignette(ctx, 0.65);
  },
  'friend-reconcile': async (ctx, img) => {
    base(ctx, img.quad, 'brightness(1.05) saturate(1.12) sepia(0.12)', [120, 60, 1040, 585]);
    glow(ctx, 900, 140, 560, 'rgba(255,200,120,1)', 0.45);
    layer(ctx, (l) => {
      const g = l.createLinearGradient(0, 600, 0, 720); g.addColorStop(0, '#9b8a78'); g.addColorStop(1, '#6f6253');
      l.fillStyle = g; l.fillRect(0, 610, W, 110);
      l.fillStyle = 'rgba(255,255,255,0.12)'; l.fillRect(0, 610, W, 6);
      cup(l, 590, 660, 1.0, '#f2ece2', true);
      cup(l, 720, 664, 1.0, '#d8c8b2', true);
    }, 0.7);
    glow(ctx, 650, 600, 260, 'rgba(255,220,170,1)', 0.25);
    vignette(ctx, 0.4);
  },
  'friend-support': async (ctx, img) => {
    base(ctx, img.dining, 'brightness(0.95) saturate(1.1) sepia(0.15)');
    glow(ctx, 640, 520, 420, 'rgba(255,200,130,1)', 0.35);
    layer(ctx, (l) => {
      l.save(); l.shadowColor = 'rgba(20,10,5,0.45)'; l.shadowBlur = 26; l.shadowOffsetY = 10;
      const tray = l.createLinearGradient(0, 520, 0, 720); tray.addColorStop(0, '#8a6a4c'); tray.addColorStop(1, '#5d4532');
      l.fillStyle = tray; l.beginPath(); l.moveTo(400, 530); l.lineTo(900, 530); l.lineTo(980, 720); l.lineTo(320, 720); l.closePath(); l.fill(); l.restore();
      l.strokeStyle = 'rgba(255,235,200,0.18)'; l.lineWidth = 4; l.beginPath(); l.moveTo(404, 534); l.lineTo(896, 534); l.stroke();
      l.save(); l.translate(560, 590);
      l.shadowColor = 'rgba(20,10,5,0.5)'; l.shadowBlur = 20; l.shadowOffsetY = 8;
      l.fillStyle = '#f1ebe0'; l.beginPath(); l.ellipse(0, 0, 130, 46, 0, 0, Math.PI * 2); l.fill(); l.shadowBlur = 0;
      l.fillStyle = '#c8772f'; l.beginPath(); l.ellipse(0, -6, 108, 32, 0, 0, Math.PI * 2); l.fill();
      l.strokeStyle = 'rgba(255,250,240,0.55)'; l.lineWidth = 6;
      for (const dx of [-50, 0, 50]) { l.beginPath(); l.moveTo(dx, -30); l.bezierCurveTo(dx - 20, -70, dx + 24, -100, dx - 4, -150); l.stroke(); }
      l.restore();
      brushRect(l, 760, 560, 150, 96, '#efe6cf', 0.16, 18);
      l.save(); l.translate(835, 608); l.rotate(0.16); l.strokeStyle = 'rgba(120,95,60,0.5)'; l.lineWidth = 3;
      l.beginPath(); l.moveTo(-75, -48); l.lineTo(0, 6); l.lineTo(75, -48); l.stroke(); l.restore();
    }, 0.8);
    vignette(ctx, 0.45);
  },
};

(async () => {
  const img = {};
  for (const [name, src] of Object.entries(window.PLACES)) img[name] = await load(src);
  const out = {};
  for (const [id, draw] of Object.entries(SCENES)) {
    seed = id.length * 7919 + 13;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    await draw(ctx, img);
    grain(ctx, 12);
    out[id] = canvas.toDataURL('image/webp', 0.8);
  }
  document.getElementById('out').textContent = JSON.stringify(out);
})().catch((err) => { document.getElementById('out').textContent = 'ERROR ' + err.stack; });
`;

const html = `<!doctype html><meta charset="utf-8"><pre id="out">PENDING</pre><script>window.PLACES = ${JSON.stringify(images)};</script><script>${pageScript}</script>`;
const page = join(tmpdir(), 'four-years-compose.html');
writeFileSync(page, html);
const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--virtual-time-budget=60000', '--dump-dom', pathToFileURL(page).href], {
  maxBuffer: 256 * 1024 * 1024,
}).toString();
const text = dom.slice(dom.indexOf('<pre id="out">') + '<pre id="out">'.length, dom.indexOf('</pre>'));
if (!text.startsWith('{')) throw new Error(`Composition failed: ${text.slice(0, 500)}`);
const out = JSON.parse(text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
const dir = join(root, 'public/art/events');
mkdirSync(dir, { recursive: true });
for (const [id, dataUrl] of Object.entries(out)) {
  const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
  writeFileSync(join(dir, `${id}.webp`), bytes);
  console.log(`${id}.webp ${(bytes.length / 1024).toFixed(0)} KB`);
}
