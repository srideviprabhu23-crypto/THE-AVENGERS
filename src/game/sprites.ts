import type { EnemyId, HeroId } from './types';

export type SpriteKey = HeroId | EnemyId;

export interface CutoutSprite {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  aspect: number; // width / height
  nativeFacing: 1 | -1; // 1 = faces right/front, -1 = faces left in source PNG
}

interface SheetCrop {
  src: string;
  qx: 0 | 1;
  qy: 0 | 1;
  padPx: number;
  facing: 1 | -1;
}

interface DirectSpriteEntry {
  src: string;
  facing: 1 | -1;
  portraitFocusTop: number; // normalized fraction of height to crop for close-up HUD portrait
}

interface PolygonPortraitCrop {
  src: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  poly: Array<[number, number]>;
}

interface HeadCutoutCrop {
  src: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  aspect: number;
}

// Photorealistic enemy sheet (Chitauri Soldier, Outrider)
const HEAVY_MINIONS_SHEET = '/src/assets/images/sheet_heroes_heavy_minions_1798229327651.jpg';
// User's close-up realistic Avengers lineup art (great for square portraits + Spider-Man head)
export const USER_AVENGERS_ART = '/assets/aistudio/image_38fc40dd.png';
// Extracted crisp Avengers title logo from user's full-body character sheet
export const AVENGERS_LOGO_PATH = '/assets/sprites/avengers_logo.png';

// Pre-extracted transparent full-body PNG sprites from user's Avengers sheet (12 heroes!)
const DIRECT_HERO_SPRITES: Partial<Record<HeroId, DirectSpriteEntry>> = {
  thor: { src: '/assets/sprites/thor.png', facing: 1, portraitFocusTop: 0.48 },
  captain_america: { src: '/assets/sprites/captain_america.png', facing: 1, portraitFocusTop: 0.48 },
  iron_man: { src: '/assets/sprites/iron_man.png', facing: 1, portraitFocusTop: 0.46 },
  black_panther: { src: '/assets/sprites/black_panther.png', facing: 1, portraitFocusTop: 0.46 },
  captain_marvel: { src: '/assets/sprites/captain_marvel.png', facing: 1, portraitFocusTop: 0.48 },
  vision: { src: '/assets/sprites/vision.png', facing: 1, portraitFocusTop: 0.46 },
  scarlet_witch: { src: '/assets/sprites/scarlet_witch.png', facing: 1, portraitFocusTop: 0.48 },
  black_widow: { src: '/assets/sprites/black_widow.png', facing: 1, portraitFocusTop: 0.46 },
  hawkeye: { src: '/assets/sprites/hawkeye.png', facing: -1, portraitFocusTop: 0.48 },
  ant_man: { src: '/assets/sprites/ant_man.png', facing: 1, portraitFocusTop: 0.46 },
  war_machine: { src: '/assets/sprites/war_machine.png', facing: -1, portraitFocusTop: 0.46 },
  hulk: { src: '/assets/sprites/hulk.png', facing: 1, portraitFocusTop: 0.56 },
};

// Enemy cutouts from photorealistic 2x2 sheet
const SPRITE_CROPS: Partial<Record<SpriteKey, SheetCrop>> = {
  chitauri: { src: HEAVY_MINIONS_SHEET, qx: 0, qy: 1, padPx: 10, facing: 1 },
  outrider: { src: HEAVY_MINIONS_SHEET, qx: 1, qy: 1, padPx: 10, facing: 1 },
};

// High-impact slanted portrait close-ups from user's first Avengers lineup attachment
const USER_PORTRAIT_CROPS: Partial<Record<HeroId, PolygonPortraitCrop>> = {
  iron_man: {
    src: USER_AVENGERS_ART,
    sx: 0.05,
    sy: 0.19,
    sw: 0.25,
    sh: 0.56,
    poly: [
      [0.14, 0.0],
      [1.0, 0.0],
      [0.84, 1.0],
      [0.0, 1.0],
    ],
  },
  captain_america: {
    src: USER_AVENGERS_ART,
    sx: 0.24,
    sy: 0.16,
    sw: 0.21,
    sh: 0.56,
    poly: [
      [0.14, 0.0],
      [1.0, 0.0],
      [0.86, 1.0],
      [0.0, 1.0],
    ],
  },
  spider_man: {
    src: USER_AVENGERS_ART,
    sx: 0.39,
    sy: 0.14,
    sw: 0.22,
    sh: 0.56,
    poly: [
      [0.14, 0.0],
      [1.0, 0.0],
      [0.84, 1.0],
      [0.0, 1.0],
    ],
  },
  black_panther: {
    src: USER_AVENGERS_ART,
    sx: 0.54,
    sy: 0.12,
    sw: 0.23,
    sh: 0.56,
    poly: [
      [0.12, 0.0],
      [1.0, 0.0],
      [0.82, 1.0],
      [0.0, 1.0],
    ],
  },
  hulk: {
    src: USER_AVENGERS_ART,
    sx: 0.69,
    sy: 0.1,
    sw: 0.27,
    sh: 0.58,
    poly: [
      [0.12, 0.0],
      [1.0, 0.0],
      [0.86, 1.0],
      [0.0, 1.0],
    ],
  },
};

// Head cutout used for Spider-Man (the only hero among those 5 not on the full-body sheet)
const USER_HEAD_CROPS: Partial<Record<HeroId, HeadCutoutCrop>> = {
  spider_man: {
    src: USER_AVENGERS_ART,
    sx: 0.43,
    sy: 0.17,
    sw: 0.16,
    sh: 0.245,
    cx: 0.5,
    cy: 0.5,
    rx: 0.47,
    ry: 0.49,
    aspect: 0.74,
  },
};

const spriteCache = new Map<SpriteKey, CutoutSprite>();
const portraitCache = new Map<HeroId, HTMLCanvasElement>();
const headCache = new Map<HeroId, CutoutSprite>();
const sheetPromiseCache = new Map<string, Promise<HTMLImageElement>>();
const loadedListeners = new Set<() => void>();
let initStarted = false;

function loadImage(src: string): Promise<HTMLImageElement> {
  const existing = sheetPromiseCache.get(src);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
  sheetPromiseCache.set(src, p);
  return p;
}

function notifyLoaded(): void {
  loadedListeners.forEach((fn) => fn());
}

function imageToCutout(img: HTMLImageElement, facing: 1 | -1): CutoutSprite {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0);
  }
  return {
    canvas,
    width: canvas.width,
    height: canvas.height,
    aspect: canvas.width / Math.max(1, canvas.height),
    nativeFacing: facing,
  };
}

function buildCutoutFromQuadrant(img: HTMLImageElement, crop: SheetCrop): CutoutSprite | null {
  const halfW = Math.floor(img.naturalWidth / 2);
  const halfH = Math.floor(img.naturalHeight / 2);
  const sx = crop.qx * halfW + crop.padPx;
  const sy = crop.qy * halfH + crop.padPx;
  const sw = Math.max(16, halfW - crop.padPx * 2);
  const sh = Math.max(16, halfH - crop.padPx * 2);

  const scale = Math.min(1, 420 / sh);
  const tw = Math.max(16, Math.round(sw * scale));
  const th = Math.max(16, Math.round(sh * scale));

  const work = document.createElement('canvas');
  work.width = tw;
  work.height = th;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  if (!wctx) return null;

  wctx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
  const imgData = wctx.getImageData(0, 0, tw, th);
  const data = imgData.data;

  const visited = new Uint8Array(tw * th);
  const isBg = new Uint8Array(tw * th);
  const queue: number[] = [];

  const isNearWhite = (idx: number): boolean => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    return Math.min(r, g, b) > 224 && Math.max(r, g, b) - Math.min(r, g, b) < 28;
  };

  const pushIfBg = (x: number, y: number) => {
    const idx = y * tw + x;
    if (visited[idx]) return;
    if (isNearWhite(idx)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue.push(idx);
    }
  };

  for (let x = 0; x < tw; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, th - 1);
  }
  for (let y = 0; y < th; y++) {
    pushIfBg(0, y);
    pushIfBg(tw - 1, y);
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const cx = cur % tw;
    const cy = Math.floor(cur / tw);
    if (cx > 0) pushIfBg(cx - 1, cy);
    if (cx < tw - 1) pushIfBg(cx + 1, cy);
    if (cy > 0) pushIfBg(cx, cy - 1);
    if (cy < th - 1) pushIfBg(cx, cy + 1);
  }

  let minX = tw;
  let minY = th;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const idx = y * tw + x;
      const o = idx * 4;
      if (isBg[idx]) {
        data[o + 3] = 0;
      } else {
        const touchesBg =
          (x > 0 && isBg[idx - 1]) ||
          (x < tw - 1 && isBg[idx + 1]) ||
          (y > 0 && isBg[idx - tw]) ||
          (y < th - 1 && isBg[idx + tw]);
        if (touchesBg) {
          const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
          if (lum > 185) {
            data[o + 3] = Math.round(data[o + 3] * Math.max(0.18, 1 - (lum - 185) / 85));
          }
        }
        if (data[o + 3] > 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  wctx.putImageData(imgData, 0, 0);
  if (maxX <= minX || maxY <= minY) return null;

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const octx = out.getContext('2d');
  if (!octx) return null;
  octx.drawImage(work, minX, minY, cw, ch, 0, 0, cw, ch);

  return { canvas: out, width: cw, height: ch, aspect: cw / ch, nativeFacing: crop.facing };
}

function buildPolygonPortrait(img: HTMLImageElement, crop: PolygonPortraitCrop): HTMLCanvasElement | null {
  const outSize = 128;
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const sx = crop.sx * img.naturalWidth;
  const sy = crop.sy * img.naturalHeight;
  const sw = crop.sw * img.naturalWidth;
  const sh = crop.sh * img.naturalHeight;

  const focusH = sh * 0.76;
  const scale = Math.max(outSize / sw, outSize / focusH) * 1.06;
  const dw = sw * scale;
  const dh = focusH * scale;
  const dx = (outSize - dw) * 0.5;
  const dy = 0;

  ctx.save();
  ctx.beginPath();
  crop.poly.forEach(([px, py], i) => {
    const x = dx + px * dw;
    const y = dy + py * dh;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, focusH, dx, dy, dw, dh);
  ctx.restore();
  return canvas;
}

function buildHeadCutout(img: HTMLImageElement, crop: HeadCutoutCrop): CutoutSprite | null {
  const size = 96;
  const w = Math.round(size * crop.aspect);
  const h = size;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const sx = crop.sx * img.naturalWidth;
  const sy = crop.sy * img.naturalHeight;
  const sw = crop.sw * img.naturalWidth;
  const sh = crop.sh * img.naturalHeight;

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w * crop.cx, h * crop.cy, w * crop.rx, h * crop.ry, 0, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  ctx.restore();

  return { canvas, width: w, height: h, aspect: w / h, nativeFacing: 1 };
}

export function initCharacterSprites(): void {
  if (initStarted || typeof document === 'undefined') return;
  initStarted = true;

  // 1. Pre-extracted transparent full-body Avengers sprites from user's sheet (12 heroes!)
  for (const [heroId, entry] of Object.entries(DIRECT_HERO_SPRITES) as Array<[HeroId, DirectSpriteEntry]>) {
    loadImage(entry.src)
      .then((img) => {
        spriteCache.set(heroId, imageToCutout(img, entry.facing));
        notifyLoaded();
      })
      .catch(() => {});
  }

  // 2. Photorealistic enemy cutouts (Chitauri Soldier, Outrider)
  for (const [key, crop] of Object.entries(SPRITE_CROPS) as Array<[SpriteKey, SheetCrop]>) {
    loadImage(crop.src)
      .then((img) => {
        const cutout = buildCutoutFromQuadrant(img, crop);
        if (cutout) {
          spriteCache.set(key, cutout);
          notifyLoaded();
        }
      })
      .catch(() => {});
  }

  // 3. Sharp close-up portraits & Spider-Man head from user's first Avengers lineup attachment
  loadImage(USER_AVENGERS_ART)
    .then((img) => {
      for (const [heroId, crop] of Object.entries(USER_PORTRAIT_CROPS) as Array<[HeroId, PolygonPortraitCrop]>) {
        const p = buildPolygonPortrait(img, crop);
        if (p) portraitCache.set(heroId, p);
      }
      for (const [heroId, crop] of Object.entries(USER_HEAD_CROPS) as Array<[HeroId, HeadCutoutCrop]>) {
        const h = buildHeadCutout(img, crop);
        if (h) headCache.set(heroId, h);
      }
      notifyLoaded();
    })
    .catch(() => {});
}

export function getCharacterSprite(key: SpriteKey): CutoutSprite | null {
  if (!initStarted) initCharacterSprites();
  return spriteCache.get(key) ?? null;
}

export function getHeroPortraitFocus(heroId: HeroId): number {
  return DIRECT_HERO_SPRITES[heroId]?.portraitFocusTop ?? 0.5;
}

export function getHeroCustomPortrait(heroId: HeroId): HTMLCanvasElement | null {
  if (!initStarted) initCharacterSprites();
  return portraitCache.get(heroId) ?? null;
}

export function getHeroCustomHead(heroId: HeroId): CutoutSprite | null {
  if (!initStarted) initCharacterSprites();
  return headCache.get(heroId) ?? null;
}

export function subscribeSpritesLoaded(cb: () => void): () => void {
  loadedListeners.add(cb);
  return () => {
    loadedListeners.delete(cb);
  };
}
