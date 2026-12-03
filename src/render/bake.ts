// Bake every texture once at load. Nothing here runs per frame.
import { Texture } from 'pixi.js';

export interface UnitArt {
  normal: Texture;
  flash: Texture; // white silhouette for hit flashes (no per-frame filters)
  anchorX: number; // feet position, 0..1
  aspect: number; // w / h
}

interface ManifestEntry {
  file: string;
  w: number;
  h: number;
  footX: number;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d')!];
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${url}`));
    img.src = url;
  });
}

/** Downscale in halving steps so a 640 px painting stays crisp at ~100 px. */
function downscale(img: CanvasImageSource, sw: number, sh: number, th: number): HTMLCanvasElement {
  let [cur, ctx] = canvas(sw, sh);
  ctx.drawImage(img, 0, 0);
  let w = sw;
  let h = sh;
  while (h / 2 >= th) {
    const [next, nctx] = canvas(w / 2, h / 2);
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(cur, 0, 0, next.width, next.height);
    cur = next;
    w = next.width;
    h = next.height;
  }
  const [out, octx] = canvas((w * th) / h, th);
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(cur, 0, 0, out.width, out.height);
  return out;
}

export async function loadUnits(ids: string[], pixelHeight: Record<string, number>): Promise<Record<string, UnitArt>> {
  const manifest: { units: Record<string, ManifestEntry> } = await (await fetch('assets/units/manifest.json')).json();
  const out: Record<string, UnitArt> = {};
  await Promise.all(
    ids.map(async (id) => {
      const m = manifest.units[id];
      const img = await loadImage(`assets/units/${m.file}`);
      const c = downscale(img, m.w, m.h, Math.min(m.h, pixelHeight[id]));
      const [f, fctx] = canvas(c.width, c.height);
      fctx.drawImage(c, 0, 0);
      fctx.globalCompositeOperation = 'source-in';
      fctx.fillStyle = '#fff4e0';
      fctx.fillRect(0, 0, f.width, f.height);
      out[id] = { normal: Texture.from(c), flash: Texture.from(f), anchorX: m.footX / m.w, aspect: m.w / m.h };
    }),
  );
  return out;
}

export async function loadFx(id: string, size: number): Promise<Texture> {
  const img = await loadImage(`assets/fx/${id}.webp`);
  return Texture.from(downscale(img, img.width, img.height, size));
}

export function bakeShadow(): Texture {
  const [c, ctx] = canvas(64, 32);
  const g = ctx.createRadialGradient(32, 16, 0, 32, 16, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.setTransform(1, 0, 0, 0.5, 0, 8);
  ctx.beginPath();
  ctx.arc(32, 16, 32, 0, Math.PI * 2);
  ctx.fill();
  return Texture.from(c);
}

/** Glowing orb for additive blending: white core, ember rim. */
export function bakeOrb(size: number, core: string, rim: string): Texture {
  const [c, ctx] = canvas(size, size);
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, core);
  g.addColorStop(0.25, core);
  g.addColorStop(0.5, rim);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(c);
}

/** XP ember: a small diamond with a soft glow. */
export function bakeGem(): Texture {
  const [c, ctx] = canvas(32, 32);
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,140,60,0.55)');
  g.addColorStop(1, 'rgba(255,80,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(22, 16);
  ctx.lineTo(16, 25);
  ctx.lineTo(10, 16);
  ctx.closePath();
  ctx.fillStyle = '#ffb36b';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#fff0c8';
  ctx.stroke();
  return Texture.from(c);
}

/** A plain texture from an image file (e.g. the painted ground tile). */
export async function loadTexture(url: string): Promise<Texture> {
  return Texture.from(await loadImage(url));
}

/**
 * Tileable soft light/dark blotches, drawn over the ground at a different period
 * so the painted tile's repeat is hard to spot.
 */
export function bakeShade(seed: number): Texture {
  const S = 256;
  const [c, ctx] = canvas(S, S);
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 14; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 30 + rnd() * 70;
    const dark = rnd() < 0.6;
    const a = 0.25 + rnd() * 0.3;
    for (const ox of [-S, 0, S])
      for (const oy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, dark ? `rgba(0,0,0,${a})` : `rgba(120,40,24,${a * 0.5})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
  }
  return Texture.from(c);
}

/** Ash Nova shockwave: a soft orange ring that peaks at 85% radius. */
export function bakeRing(): Texture {
  const S = 128;
  const [c, ctx] = canvas(S, S);
  const r = S / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255,140,60,0)');
  g.addColorStop(0.55, 'rgba(255,140,60,0)');
  g.addColorStop(0.85, 'rgba(255,150,70,0.95)');
  g.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return Texture.from(c);
}

/** Enemy projectile: dark rim, hot red fill, white-hot centre. Normal blend. */
export function bakeEnemyShot(): Texture {
  const S = 28;
  const [c, ctx] = canvas(S, S);
  const r = S / 2;
  ctx.beginPath();
  ctx.arc(r, r, r - 1, 0, Math.PI * 2);
  ctx.fillStyle = '#1a0406';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(r, r, r - 3, 0, Math.PI * 2);
  ctx.fillStyle = '#3a0508';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(r, r, r - 5, 0, Math.PI * 2);
  ctx.fillStyle = '#ff3b1f';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(r, r, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3dc';
  ctx.fill();
  return Texture.from(c);
}

/** Charger telegraph: a soft red-orange 256x16 line, drawn from its left edge. */
export function bakeChargerLine(): Texture {
  const W = 256;
  const H = 16;
  const [c, ctx] = canvas(W, H);
  for (let x = 0; x < W; x++) {
    const along = Math.sin((x / W) * Math.PI);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,80,30,0)');
    g.addColorStop(0.5, `rgba(255,150,90,${(0.75 * along).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 1, H);
  }
  return Texture.from(c);
}

/** Off-screen chest pointer: a small gold triangle that points along +x. */
export function bakeChestArrow(): Texture {
  const S = 32;
  const [c, ctx] = canvas(S, S);
  ctx.translate(S / 2, S / 2);
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-9, -9);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-9, 9);
  ctx.closePath();
  ctx.fillStyle = '#ffd27a';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#fff3cc';
  ctx.stroke();
  return Texture.from(c);
}

/** Telegraphed circle hazard: translucent fill with a hot rim. */
export function bakeHazardCircle(): Texture {
  const S = 128;
  const [c, ctx] = canvas(S, S);
  const r = S / 2;
  ctx.beginPath();
  ctx.arc(r, r, r - 3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,60,30,0.25)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,120,60,0.9)';
  ctx.stroke();
  return Texture.from(c);
}

/**
 * Neutral circle for player-owned and harmless ground markers: white, so a tint shows its own
 * colour (tinting the red hazard circle can only produce red).
 */
export function bakeMarkerCircle(): Texture {
  const S = 128;
  const [c, ctx] = canvas(S, S);
  const r = S / 2;
  ctx.beginPath();
  ctx.arc(r, r, r - 3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();
  return Texture.from(c);
}

/** Telegraph cone: a 120-degree wedge from the centre pointing +x. */
export function bakeHazardCone(): Texture {
  const S = 256;
  const [c, ctx] = canvas(S, S);
  const r = S / 2;
  const half = Math.PI / 3; // 120 degrees total
  ctx.beginPath();
  ctx.moveTo(r, r);
  ctx.arc(r, r, r - 4, -half, half);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,60,30,0.25)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,120,60,0.9)';
  ctx.stroke();
  return Texture.from(c);
}
