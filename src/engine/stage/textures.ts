/**
 * Procedural textures (no image files): marble veins, rubber grain, brushed-metal
 * streaks and the glass glare. Each one is generated once, on first use.
 */
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  type Texture,
} from 'three';

// ---- value noise ----
function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const zf = smooth(z - zi);
  const c = (dx: number, dy: number, dz: number): number => hash3(xi + dx, yi + dy, zi + dz);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), xf), lerp(c(0, 1, 0), c(1, 1, 0), xf), yf),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), xf), lerp(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  );
}

function fbm(x: number, y: number, z: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * f, y * f, z * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function canvas2d(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable for textures.');
  return { canvas, ctx };
}

/**
 * Carrara-style marble as an equirectangular map for the sphere UVs. Noise is
 * sampled on the sphere itself, so there is no seam and no pole pinch.
 */
export function marbleTexture(): Texture {
  const W = 512;
  const H = 256;
  const data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) {
    const theta = ((j + 0.5) / H) * Math.PI;
    const st = Math.sin(theta);
    const y = Math.cos(theta);
    for (let i = 0; i < W; i++) {
      const phi = ((i + 0.5) / W) * Math.PI * 2;
      const x = st * Math.cos(phi);
      const z = st * Math.sin(phi);
      // Domain-warped bands: long, wandering main veins that fade in and out, plus hairline ones.
      const warp = fbm(x * 1.6 + 3, y * 1.6, z * 1.6, 5);
      const v = Math.sin((x * 0.9 + y * 1.7 + z * 0.5) * 2.4 + warp * 9);
      const presence = Math.min(1, Math.max(0, (fbm(x * 1.2 + 9, y * 1.2, z * 1.2 + 4, 3) - 0.38) * 4));
      const vein = Math.pow(1 - Math.abs(v), 14) * presence;
      const hair = Math.pow(1 - Math.abs(Math.sin((x * 2.5 - z * 1.7 + y * 0.8) * 3.2 + fbm(z * 3, x * 3, y * 3, 5) * 13)), 34);
      const cloud = fbm(x * 3 + 11, y * 3, z * 3, 4);
      const base = 0.91 + (cloud - 0.5) * 0.1;
      const shade = Math.max(0, base - vein * 0.45 - hair * 0.18 - Math.pow(Math.abs(v), 0.5) * 0.02);
      const k = (j * W + i) * 4;
      // Faint warm-grey veins on a near-white ground.
      data[k] = Math.round(Math.min(1, shade * 1.0) * 255);
      data[k + 1] = Math.round(Math.min(1, shade * 0.985) * 255);
      data[k + 2] = Math.round(Math.min(1, shade * 0.97) * 255);
      data[k + 3] = 255;
    }
  }
  const tex = new DataTexture(data, W, H, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Tileable fine grain as a tangent-space normal map (matte rubber, painted walls). */
export function grainNormalTexture(size = 256, strength = 1.6): Texture {
  const h = new Float32Array(size * size);
  // Periodic value noise: lattice coordinates wrap at the period, so the tile repeats seamlessly.
  const periodic = (x: number, y: number, period: number): number => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = smooth(x - xi);
    const yf = smooth(y - yi);
    const c = (dx: number, dy: number): number => hash3((xi + dx) % period, (yi + dy) % period, period);
    return lerp(lerp(c(0, 0), c(1, 0), xf), lerp(c(0, 1), c(1, 1), xf), yf);
  };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let v = 0;
      let amp = 0.5;
      for (const period of [16, 32, 64, 128]) {
        v += amp * periodic((i / size) * period, (j / size) * period, period);
        amp *= 0.55;
      }
      h[j * size + i] = v;
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const at = (x: number, y: number): number => h[((y + size) % size) * size + ((x + size) % size)] ?? 0;
      const dx = (at(i + 1, j) - at(i - 1, j)) * strength * 8;
      const dy = (at(i, j + 1) - at(i, j - 1)) * strength * 8;
      const len = Math.hypot(dx, dy, 1);
      const k = (j * size + i) * 4;
      data[k] = Math.round((-dx / len) * 127.5 + 127.5);
      data[k + 1] = Math.round((-dy / len) * 127.5 + 127.5);
      data[k + 2] = Math.round((1 / len) * 127.5 + 127.5);
      data[k + 3] = 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.colorSpace = NoColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Brushed-metal roughness streaks running along U (around the ball). */
export function brushedRoughnessTexture(): Texture {
  // Fine brush marks: thin hairlines running along U (around the ball), each row
  // with its own slight roughness, plus a faint long-wave drift. The amplitude is
  // small so the metal reads as satin steel, not as stripes.
  const W = 256;
  const H = 1024;
  const data = new Uint8Array(W * H * 4);
  const rows = new Float32Array(H);
  for (let j = 0; j < H; j++) {
    // Per-row hairline value: white noise softened by its neighbours' share.
    rows[j] = hash3(j * 1.37, 11.1, 3.7) * 0.6 + hash3(Math.floor(j / 3) * 2.11, 5.3, 9.9) * 0.4;
  }
  for (let j = 0; j < H; j++) {
    const line = rows[j] ?? 0.5;
    for (let i = 0; i < W; i++) {
      const a = (i / W) * Math.PI * 2;
      // Marks fade in and out along their length (seamless around U).
      const along = noise3(Math.cos(a) * 3 + 2, Math.sin(a) * 3, j * 0.05);
      const rough = 0.36 + (line - 0.5) * 0.09 + (along - 0.5) * 0.05;
      const g = Math.round(Math.min(1, Math.max(0, rough)) * 255);
      const k = (j * W + i) * 4;
      // Roughness is read from G, metalness from B.
      data[k] = 255;
      data[k + 1] = g;
      data[k + 2] = 255;
      data[k + 3] = 255;
    }
  }
  const tex = new DataTexture(data, W, H, RGBAFormat, UnsignedByteType);
  tex.colorSpace = NoColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** A soft diagonal sheen for the front glass: two broad bands, very faint. */
export function glareTexture(): Texture {
  const { canvas, ctx } = canvas2d(512, 512);
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.18, 'rgba(255,255,255,0)');
  g.addColorStop(0.26, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.36, 'rgba(255,255,255,0.12)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.4)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
