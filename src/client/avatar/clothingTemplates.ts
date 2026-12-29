import * as THREE from 'three';

export const CLASSIC_SHEET_WIDTH = 585;
export const CLASSIC_SHEET_HEIGHT = 559;
export const TSHIRT_CANVAS_SIZE = 512;

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SixFaceRects {
  front: PixelRect;
  back: PixelRect;
  left: PixelRect;
  right: PixelRect;
  top: PixelRect;
  bottom: PixelRect;
}

/**
 * Standard classic 585×559 clothing template UV coordinates (top-left origin in pixels).
 * Non-overlapping regions verified by unit tests.
 */
export const CLASSIC_TORSO_RECTS: SixFaceRects = {
  top: { x: 231, y: 8, w: 128, h: 64 },
  bottom: { x: 231, y: 204, w: 128, h: 64 },
  right: { x: 165, y: 74, w: 64, h: 128 },
  front: { x: 231, y: 74, w: 128, h: 128 },
  left: { x: 361, y: 74, w: 64, h: 128 },
  back: { x: 427, y: 74, w: 128, h: 128 },
};

export const CLASSIC_RIGHT_LIMB_RECTS: SixFaceRects = {
  top: { x: 217, y: 289, w: 64, h: 64 },
  bottom: { x: 217, y: 485, w: 64, h: 64 },
  right: { x: 151, y: 355, w: 64, h: 128 },
  front: { x: 217, y: 355, w: 64, h: 128 },
  left: { x: 85, y: 355, w: 64, h: 128 },
  back: { x: 19, y: 355, w: 64, h: 128 },
};

export const CLASSIC_LEFT_LIMB_RECTS: SixFaceRects = {
  top: { x: 308, y: 289, w: 64, h: 64 },
  bottom: { x: 308, y: 485, w: 64, h: 64 },
  right: { x: 374, y: 355, w: 64, h: 128 },
  front: { x: 308, y: 355, w: 64, h: 128 },
  left: { x: 440, y: 355, w: 64, h: 128 },
  back: { x: 506, y: 355, w: 64, h: 128 },
};

export function sliceRectVertical(rect: PixelRect, vStart: number, vEnd: number): PixelRect {
  return {
    x: rect.x,
    y: rect.y + rect.h * vStart,
    w: rect.w,
    h: rect.h * (vEnd - vStart),
  };
}

export function sliceSixFaceRects(
  rects: SixFaceRects,
  vStart: number,
  vEnd: number,
): SixFaceRects {
  return {
    front: sliceRectVertical(rects.front, vStart, vEnd),
    back: sliceRectVertical(rects.back, vStart, vEnd),
    left: sliceRectVertical(rects.left, vStart, vEnd),
    right: sliceRectVertical(rects.right, vStart, vEnd),
    top: rects.top,
    bottom: rects.bottom,
  };
}

/**
 * Remaps Three.js BoxGeometry UVs so each face reads its exact sub-rect
 * from a 585×559 classic clothing template.
 * Note: character forward is -Z, so face order in Three.js BoxGeometry is:
 * 0:+X (character left), 1:-X (character right), 2:+Y (top), 3:-Y (bottom), 4:+Z (back), 5:-Z (front).
 */
export function applyClassicFaceUVs(
  geometry: THREE.BoxGeometry,
  rects: SixFaceRects,
  sheetW = CLASSIC_SHEET_WIDTH,
  sheetH = CLASSIC_SHEET_HEIGHT,
): void {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const faceOrder: PixelRect[] = [
    rects.left,   // +X
    rects.right,  // -X
    rects.top,    // +Y
    rects.bottom, // -Y
    rects.back,   // +Z
    rects.front,  // -Z (faces forward)
  ];

  const inset = 0.75;
  for (let faceIdx = 0; faceIdx < 6; faceIdx++) {
    const r = faceOrder[faceIdx];
    const u0 = (r.x + inset) / sheetW;
    const u1 = (r.x + r.w - inset) / sheetW;
    // Flip Y because Canvas top-left (y=0) maps to UV v=1 in WebGL
    const vTop = 1 - (r.y + inset) / sheetH;
    const vBot = 1 - (r.y + r.h - inset) / sheetH;

    const base = faceIdx * 4;
    uv.setXY(base + 0, u0, vTop);
    uv.setXY(base + 1, u1, vTop);
    uv.setXY(base + 2, u0, vBot);
    uv.setXY(base + 3, u1, vBot);
  }
  uv.needsUpdate = true;
}

export interface ClothingPresetMeta {
  id: string;
  labelAr: string;
}

export const SHIRT_PRESETS: ClothingPresetMeta[] = [
  { id: 'none', labelAr: 'بدون قميص' },
  { id: 'explorer_jacket', labelAr: 'سترة المستكشف' },
  { id: 'cobalt_hoodie', labelAr: 'هودي أزرق' },
  { id: 'cray_varsity', labelAr: 'جاكيت كراي' },
  { id: 'desert_tunic', labelAr: 'قميص رملي' },
];

export const PANTS_PRESETS: ClothingPresetMeta[] = [
  { id: 'none', labelAr: 'بدون بنطال' },
  { id: 'slate_jeans', labelAr: 'جينز داكن' },
  { id: 'cargo_olive', labelAr: 'كارغو زيتي' },
  { id: 'runner_track', labelAr: 'رياضي مخطط' },
  { id: 'denim_blue', labelAr: 'دينم أزرق' },
];

export const TSHIRT_PRESETS: ClothingPresetMeta[] = [
  { id: 'none', labelAr: 'بدون شعار' },
  { id: 'cray_emblem', labelAr: 'شعار Cray Box' },
  { id: 'sun_compass', labelAr: 'بوصلة الشمس' },
  { id: 'pixel_heart', labelAr: 'قلب بكسل' },
];

function createSheetCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = CLASSIC_SHEET_WIDTH;
  c.height = CLASSIC_SHEET_HEIGHT;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D context for classic clothing atlas');
  return [c, ctx];
}

function fillRect(ctx: CanvasRenderingContext2D, r: PixelRect, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

function drawLimbSleeve(
  ctx: CanvasRenderingContext2D,
  limb: SixFaceRects,
  color: string,
  cuffColor: string,
  lengthFrac: number,
): void {
  const faces = [limb.front, limb.back, limb.left, limb.right];
  for (const f of faces) {
    const h = Math.round(f.h * lengthFrac);
    ctx.fillStyle = color;
    ctx.fillRect(f.x, f.y, f.w, h);
    ctx.fillStyle = cuffColor;
    ctx.fillRect(f.x, f.y + h - 10, f.w, 10);
  }
  fillRect(ctx, limb.top, color);
}

export function generateShirtCanvas(presetId: string): HTMLCanvasElement {
  const [canvas, ctx] = createSheetCanvas();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (presetId === 'none') return canvas;

  const palettes: Record<string, { main: string; accent: string; trim: string; sleeveFrac: number }> = {
    explorer_jacket: { main: '#2f78d6', accent: '#f59e0b', trim: '#1d4ed8', sleeveFrac: 0.72 },
    cobalt_hoodie: { main: '#1e3a5f', accent: '#38bdf8', trim: '#0f233d', sleeveFrac: 0.78 },
    cray_varsity: { main: '#df5a47', accent: '#fff4d1', trim: '#1e293b', sleeveFrac: 0.74 },
    desert_tunic: { main: '#d4a373', accent: '#8c5a3c', trim: '#faedcd', sleeveFrac: 0.56 },
  };
  const pal = palettes[presetId] ?? palettes.explorer_jacket;

  // Torso faces
  const tf = CLASSIC_TORSO_RECTS;
  fillRect(ctx, tf.front, pal.main);
  fillRect(ctx, tf.back, pal.main);
  fillRect(ctx, tf.left, pal.main);
  fillRect(ctx, tf.right, pal.main);
  fillRect(ctx, tf.top, pal.trim);
  fillRect(ctx, tf.bottom, pal.trim);

  // Chest stripe / zipper / collar details
  ctx.fillStyle = pal.accent;
  if (presetId === 'explorer_jacket') {
    ctx.fillRect(tf.front.x, tf.front.y + 42, tf.front.w, 18);
    ctx.fillRect(tf.back.x, tf.back.y + 42, tf.back.w, 18);
    ctx.fillStyle = pal.trim;
    ctx.fillRect(tf.front.x + 60, tf.front.y, 8, tf.front.h);
    // Pocket flaps
    ctx.fillStyle = pal.accent;
    ctx.fillRect(tf.front.x + 16, tf.front.y + 76, 30, 10);
    ctx.fillRect(tf.front.x + 82, tf.front.y + 76, 30, 10);
  } else if (presetId === 'cray_varsity') {
    ctx.fillStyle = pal.trim;
    ctx.fillRect(tf.front.x + 58, tf.front.y, 12, tf.front.h);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(tf.front.x, tf.front.y + 114, tf.front.w, 14);
    ctx.fillRect(tf.back.x, tf.back.y + 114, tf.back.w, 14);
    // Varsity emblem block
    ctx.fillRect(tf.front.x + 22, tf.front.y + 26, 26, 26);
  } else if (presetId === 'cobalt_hoodie') {
    ctx.fillStyle = pal.accent;
    ctx.fillRect(tf.front.x + 48, tf.front.y + 6, 6, 36);
    ctx.fillRect(tf.front.x + 74, tf.front.y + 6, 6, 36);
    ctx.fillStyle = pal.trim;
    ctx.fillRect(tf.front.x + 22, tf.front.y + 78, 84, 34);
  } else {
    ctx.fillRect(tf.front.x, tf.front.y + 92, tf.front.w, 16);
    ctx.fillRect(tf.front.x + 58, tf.front.y, 12, 52);
  }

  // Sleeves on classic limb UV blocks
  const sleeveColor = presetId === 'cray_varsity' ? '#fff4d1' : pal.main;
  drawLimbSleeve(ctx, CLASSIC_RIGHT_LIMB_RECTS, sleeveColor, pal.trim, pal.sleeveFrac);
  drawLimbSleeve(ctx, CLASSIC_LEFT_LIMB_RECTS, sleeveColor, pal.trim, pal.sleeveFrac);

  return canvas;
}

export function generatePantsCanvas(presetId: string): HTMLCanvasElement {
  const [canvas, ctx] = createSheetCanvas();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (presetId === 'none') return canvas;

  const palettes: Record<string, { main: string; belt: string; stripe: string; shoe: string }> = {
    slate_jeans: { main: '#334155', belt: '#1e293b', stripe: '#475569', shoe: '#0f172a' },
    cargo_olive: { main: '#556b4e', belt: '#3f3021', stripe: '#708766', shoe: '#2c2219' },
    runner_track: { main: '#1f2937', belt: '#f59e0b', stripe: '#f59e0b', shoe: '#e2e8f0' },
    denim_blue: { main: '#3b649c', belt: '#6f4c2f', stripe: '#93c5fd', shoe: '#f8fafc' },
  };
  const pal = palettes[presetId] ?? palettes.slate_jeans;

  // Waistband at bottom of torso block
  const tf = CLASSIC_TORSO_RECTS;
  for (const face of [tf.front, tf.back, tf.left, tf.right]) {
    ctx.fillStyle = pal.belt;
    ctx.fillRect(face.x, face.y + face.h - 22, face.w, 22);
  }
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(tf.front.x + 54, tf.front.y + tf.front.h - 20, 20, 16);

  // Legs + shoes
  for (const limb of [CLASSIC_RIGHT_LIMB_RECTS, CLASSIC_LEFT_LIMB_RECTS]) {
    for (const face of [limb.front, limb.back, limb.left, limb.right]) {
      ctx.fillStyle = pal.main;
      ctx.fillRect(face.x, face.y, face.w, face.h - 24);
      ctx.fillStyle = pal.shoe;
      ctx.fillRect(face.x, face.y + face.h - 24, face.w, 24);
    }
    fillRect(ctx, limb.top, pal.main);
    fillRect(ctx, limb.bottom, pal.shoe);

    if (presetId === 'runner_track') {
      ctx.fillStyle = pal.stripe;
      ctx.fillRect(limb.right.x + 26, limb.right.y, 12, limb.right.h - 24);
      ctx.fillRect(limb.left.x + 26, limb.left.y, 12, limb.left.h - 24);
    } else if (presetId === 'cargo_olive') {
      ctx.fillStyle = pal.stripe;
      ctx.fillRect(limb.right.x + 10, limb.right.y + 38, 44, 34);
      ctx.fillRect(limb.left.x + 10, limb.left.y + 38, 44, 34);
    }
  }

  return canvas;
}

export function generateTShirtCanvas(presetId: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TSHIRT_CANVAS_SIZE;
  canvas.height = TSHIRT_CANVAS_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create 2D context for 512x512 T-shirt');
  ctx.clearRect(0, 0, TSHIRT_CANVAS_SIZE, TSHIRT_CANVAS_SIZE);

  if (presetId === 'none') return canvas;

  if (presetId === 'cray_emblem') {
    ctx.fillStyle = '#102033';
    ctx.beginPath();
    ctx.arc(256, 256, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();

    // Stylized geometric cube
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(256, 148);
    ctx.lineTo(352, 202);
    ctx.lineTo(256, 256);
    ctx.lineTo(160, 202);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2f78d6';
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(352, 202);
    ctx.lineTo(352, 310);
    ctx.lineTo(256, 364);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#df5a47';
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(160, 202);
    ctx.lineTo(160, 310);
    ctx.lineTo(256, 364);
    ctx.closePath();
    ctx.fill();
  } else if (presetId === 'sun_compass') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(256, 256, 132, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#102033';
    ctx.beginPath();
    ctx.moveTo(256, 98);
    ctx.lineTo(298, 256);
    ctx.lineTo(256, 414);
    ctx.lineTo(214, 256);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff4d1';
    ctx.beginPath();
    ctx.arc(256, 256, 34, 0, Math.PI * 2);
    ctx.fill();
  } else if (presetId === 'pixel_heart') {
    const pattern = [
      '01100110',
      '11111111',
      '11111111',
      '11111111',
      '01111110',
      '00111100',
      '00011000',
    ];
    const cell = 42;
    const x0 = (TSHIRT_CANVAS_SIZE - pattern[0].length * cell) / 2;
    const y0 = (TSHIRT_CANVAS_SIZE - pattern.length * cell) / 2;
    pattern.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === '1') {
          ctx.fillStyle = ry === 1 && rx === 2 ? '#fda4af' : '#ef4444';
          ctx.fillRect(x0 + rx * cell, y0 + ry * cell, cell, cell);
        }
      }
    });
  }

  return canvas;
}

/**
 * Composites skin/base color + classic 585×559 pants + shirt + 512×512 T-shirt
 * into a single sRGB CanvasTexture ready for BoxGeometry face UV mapping.
 */
export function compositeClothingTexture(
  baseColorHex: string,
  layerCanvases: Array<HTMLImageElement | HTMLCanvasElement | null>,
  tshirtOverlay: HTMLImageElement | HTMLCanvasElement | null,
  includeTShirt: boolean,
): THREE.CanvasTexture {
  const [canvas, ctx] = createSheetCanvas();
  ctx.fillStyle = baseColorHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const layer of layerCanvases) {
    if (!layer) continue;
    ctx.drawImage(layer, 0, 0, CLASSIC_SHEET_WIDTH, CLASSIC_SHEET_HEIGHT);
  }

  if (includeTShirt && tshirtOverlay) {
    const front = CLASSIC_TORSO_RECTS.front;
    const pad = 12;
    ctx.drawImage(
      tshirtOverlay,
      front.x + pad,
      front.y + pad,
      front.w - pad * 2,
      front.h - pad * 2,
    );
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
