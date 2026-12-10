/**
 * The three.js side of the stage: a painted box seen through a glass pane, PBR
 * balls (one InstancedMesh per material), a shadow-casting key light, image-based
 * fill, analytic contact occlusion and an off-axis "window" camera with head
 * parallax. Reads positions from the physics module each frame.
 */
import {
  AdditiveBlending,
  AgXToneMapping,
  BoxGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  Scene,
  ShaderMaterial,
  SpotLight,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { BallMaterial, Quality } from '../../types/config';
import type { LookParams } from '../../types/engine';
import { kelvinToRgb } from './color';
import { ENV_STRENGTH, buildEnvironment } from './environments';
import { createBallMaterials } from './materials';
import type { BoxSize, Physics, Ray3 } from './physics';
import { glareTexture, grainNormalTexture } from './textures';

/** Box interior height (metres); width follows the scene aspect, depth is fixed. */
export const BOX_H = 1;
export const BOX_D = 0.78;
/** Viewer distance from the glass, as a multiple of the box height (a ~32 degree lens). */
const EYE_DIST = 1.75;
/** Default eye height: a little above the middle, so the floor reads. */
const EYE_Y = 0.6;
/** Head parallax range in metres. */
const HEAD_X = 0.09;
const HEAD_Y = 0.05;

const QUALITY: Readonly<Record<Quality, { dpr: number; shadow: number; segments: [number, number] }>> = {
  low: { dpr: 1, shadow: 1024, segments: [24, 16] },
  medium: { dpr: 1.5, shadow: 1536, segments: [32, 22] },
  high: { dpr: 2, shadow: 2048, segments: [48, 32] },
};

export type PreviewKind = 'pad' | 'block' | 'vortex';
export interface Preview {
  kind: PreviewKind;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

export interface View {
  readonly canvas: HTMLCanvasElement;
  /** Resizes the drawing buffer; returns the box that fills the new aspect. */
  setSize(cssW: number, cssH: number): BoxSize;
  setLook(look: LookParams): void;
  setHead(x: number, y: number): void;
  ray(sx: number, sy: number): Ray3;
  setPreview(p: Preview | null): void;
  render(dt: number): void;
  toBlob(): Promise<Blob | null>;
  dispose(): void;
}

// ---- shaders ----
const GLASS_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const GLASS_FRAG = /* glsl */ `
uniform vec3 uEye;
uniform float uStrength;
uniform vec3 uTint;
varying vec3 vWorldPos;
void main() {
  vec3 v = normalize(vWorldPos - uEye);
  float c = abs(v.z);
  // Schlick, F0 = 0.04 (float glass).
  float F = 0.04 + 0.96 * pow(1.0 - c, 5.0);
  // The reflected ray looks back into the room: darker floor, brighter ceiling and windows.
  vec3 r = vec3(v.x, v.y, -v.z);
  float room = 0.25 + 0.75 * smoothstep(-0.35, 0.7, r.y) + 0.25 * smoothstep(0.2, 0.9, abs(r.x));
  gl_FragColor = vec4(uTint * room * F * uStrength, 1.0);
}`;

const CONTACT_VERT = /* glsl */ `
attribute float aHeight;
attribute float aStrength;
varying vec2 vUv;
varying float vHeight;
varying float vStrength;
void main() {
  vUv = uv;
  vHeight = aHeight;
  vStrength = aStrength;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;

/**
 * Occlusion of a plane by a sphere of radius 1 whose centre is `h` above it, at
 * horizontal distance x (both in radii): cos-weighted solid angle h / (x² + h²)^1.5.
 * The quad spans x in [-3, 3].
 */
const CONTACT_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
varying float vHeight;
varying float vStrength;
void main() {
  vec2 p = (vUv - 0.5) * 6.0;
  float x2 = dot(p, p);
  float h = vHeight;
  float ao = h / pow(x2 + h * h, 1.5);
  // Fade to exactly zero at the quad edge.
  ao *= 1.0 - smoothstep(2.2, 3.0, sqrt(x2));
  gl_FragColor = vec4(0.0, 0.0, 0.0, clamp(ao * vStrength * uOpacity, 0.0, 0.92));
}`;

function srgb(hex: string): Color {
  return new Color(hex);
}

export function createView(canvas: HTMLCanvasElement, physics: Physics, initialLook: LookParams): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;

  let look: LookParams = { ...initialLook };
  let quality = QUALITY[look.quality];
  let pixelRatio = 1;
  const perf = { time: 0, frames: 0 };

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.05, 12);
  scene.add(camera);
  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  let box: BoxSize = { w: BOX_H * 1.6, h: BOX_H, d: BOX_D };
  let cssW = 1;
  let cssH = 1;
  const head = new Vector2();
  const headTarget = new Vector2();

  // ---- the box ----
  const wallGrain = grainNormalTexture(256, 0.8);
  // Matte emulsion: barely any sheen (a low specular keeps grazing walls from glowing).
  const wallMat = new MeshPhysicalMaterial({
    color: srgb(look.wall),
    roughness: 0.92,
    metalness: 0,
    specularIntensity: 0.18,
    normalMap: wallGrain,
    normalScale: new Vector2(0.05, 0.05),
  });
  const wallUniforms = {
    uBox: { value: new Vector3(box.w, box.h, box.d) },
    uGrid: { value: 0 },
    uGridColor: { value: new Color() },
  };
  wallMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wallUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;\nvarying vec3 vWorldNormal;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWorldNormal = normalize(mat3(modelMatrix) * objectNormal);',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
uniform vec3 uBox;
uniform float uGrid;
uniform vec3 uGridColor;
// Darkening towards the inside corners: each other wall within reach occludes the sky.
float cornerTerm(float d) { return 1.0 - 0.55 * exp(-d / 0.07) - 0.25 * exp(-d / 0.22); }
float cornerAO(vec3 p) {
  float ao = 1.0;
  float dl = p.x + uBox.x * 0.5;
  float dr = uBox.x * 0.5 - p.x;
  float df = p.y;
  float dc = uBox.y - p.y;
  float db = p.z + uBox.z;
  if (dl > 0.002) ao *= cornerTerm(dl);
  if (dr > 0.002) ao *= cornerTerm(dr);
  if (df > 0.002) ao *= cornerTerm(df);
  if (dc > 0.002) ao *= cornerTerm(dc);
  if (db > 0.002) ao *= cornerTerm(db);
  return ao;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (uGrid > 0.5) {
  vec3 g = vWorldPos / 0.1;
  vec3 fw = max(fwidth(g), vec3(1e-4));
  vec3 lines = abs(fract(g - 0.5) - 0.5) / fw;
  vec3 axis = 1.0 - step(0.5, abs(vWorldNormal));
  float l = 1.0;
  if (axis.x > 0.5) l = min(l, lines.x);
  if (axis.y > 0.5) l = min(l, lines.y);
  if (axis.z > 0.5) l = min(l, lines.z);
  float line = 1.0 - min(l, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGridColor, line * 0.22);
}`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
float cao = cornerAO(vWorldPos);
reflectedLight.indirectDiffuse *= cao;
reflectedLight.indirectSpecular *= cao;
reflectedLight.directDiffuse *= mix(1.0, cao, 0.3);`,
      );
  };

  const plane = new PlaneGeometry(1, 1);
  const room = new Group();
  const floor = new Mesh(plane, wallMat);
  floor.rotation.x = -Math.PI / 2;
  const ceiling = new Mesh(plane, wallMat);
  ceiling.rotation.x = Math.PI / 2;
  const back = new Mesh(plane, wallMat);
  const left = new Mesh(plane, wallMat);
  left.rotation.y = Math.PI / 2;
  const right = new Mesh(plane, wallMat);
  right.rotation.y = -Math.PI / 2;
  for (const m of [floor, ceiling, back, left, right]) {
    m.receiveShadow = true;
    m.castShadow = false;
    room.add(m);
  }
  scene.add(room);

  // ---- key light: a spot at a finite distance, so light falls off across the box like a real lamp ----
  const KEY_DIST = 2.6;
  const key = new SpotLight(0xffffff, 10, 0, Math.PI / 5, 0.85, 2);
  key.castShadow = true;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.003;
  key.shadow.blurSamples = 16;
  scene.add(key);
  scene.add(key.target);
  let keyLux = 3;
  let keyIlluminance = KEY_DIST * KEY_DIST;

  // ---- bounce: the key light reflected off the painted floor and walls ----
  // The environment map is the room outside the box, so without this the ceiling
  // and the shaded sides only see that room and go black under a single lamp.
  // A hemisphere light stands in for one bounce: from below (the lit floor) in
  // the wall paint times the key colour, weaker from above.
  const bounce = new HemisphereLight(0xffffff, 0xffffff, 0);
  scene.add(bounce);

  // ---- balls ----
  const materials = createBallMaterials(look.quality);
  let sphere = new SphereGeometry(1, ...quality.segments);
  const meshes = new Map<BallMaterial, InstancedMesh>();
  const colorCache = new Map<string, Color>();
  const m4 = new Matrix4();
  const pos = new Vector3();
  const quat = new Quaternion();
  const scl = new Vector3();

  function meshFor(kind: BallMaterial, needed: number): InstancedMesh {
    let mesh = meshes.get(kind);
    const mat = materials.get(kind);
    if (mesh && mesh.instanceMatrix.count < needed) {
      scene.remove(mesh);
      mesh.dispose();
      mesh = undefined;
    }
    if (!mesh) {
      let cap = 64;
      while (cap < needed) cap *= 2;
      mesh = new InstancedMesh(sphere, mat, cap);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.setColorAt(0, new Color());
      mesh.instanceColor?.setUsage(DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Instances move every frame; a stale bounding sphere would cull them.
      mesh.frustumCulled = false;
      meshes.set(kind, mesh);
      scene.add(mesh);
    }
    if (mesh.material !== mat) mesh.material = mat;
    return mesh;
  }

  /**
   * The instance colour per material. Plastic and rubber take the colour as paint.
   * Metal, glass and marble take it as a tint: a grey or black pick would make a
   * dead black mirror or opaque glass, so the less saturated the colour, the more
   * it is lifted towards white (grey chrome, clear glass); saturated picks stay
   * coloured (gold, tinted glass).
   */
  const TINT_LIFT: Readonly<Record<BallMaterial, number>> = { plastic: 0, rubber: 0, metal: 0.9, brushed: 0.9, glass: 0.95, marble: 0.6 };
  const hsl = { h: 0, s: 0, l: 0 };
  const white = new Color(1, 1, 1);
  function colorOf(hex: string, kind: BallMaterial): Color {
    const keyStr = kind + hex;
    let c = colorCache.get(keyStr);
    if (!c) {
      c = new Color(hex);
      const lift = TINT_LIFT[kind];
      if (lift > 0) {
        c.getHSL(hsl);
        c.lerp(white, lift * (1 - hsl.s * 0.75));
      }
      colorCache.set(keyStr, c);
      if (colorCache.size > 4096) colorCache.clear();
    }
    return c;
  }

  // ---- contact occlusion under and beside the balls ----
  const contactCap = 1024;
  const contactGeo = new PlaneGeometry(1, 1);
  const contactMat = new ShaderMaterial({
    vertexShader: CONTACT_VERT,
    fragmentShader: CONTACT_FRAG,
    uniforms: { uOpacity: { value: 0.62 } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const contacts = makeContacts(contactCap);
  function makeContacts(cap: number): InstancedMesh {
    const mesh = new InstancedMesh(contactGeo, contactMat, cap);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.geometry = contactGeo;
    const hAttr = new InstancedBufferAttribute(new Float32Array(cap), 1);
    const sAttr = new InstancedBufferAttribute(new Float32Array(cap), 1);
    hAttr.setUsage(DynamicDrawUsage);
    sAttr.setUsage(DynamicDrawUsage);
    mesh.userData = { h: hAttr, s: sAttr };
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    return mesh;
  }
  // Per-instance attributes live on a geometry clone so each InstancedMesh owns them.
  function bindContactAttrs(mesh: InstancedMesh): void {
    const g = contactGeo.clone();
    g.setAttribute('aHeight', mesh.userData.h as InstancedBufferAttribute);
    g.setAttribute('aStrength', mesh.userData.s as InstancedBufferAttribute);
    mesh.geometry = g;
  }
  bindContactAttrs(contacts);
  scene.add(contacts);

  const contactDummy = new Object3D();
  function writeContacts(): void {
    const { w, h, d } = box;
    const hAttr = contacts.userData.h as InstancedBufferAttribute;
    const sAttr = contacts.userData.s as InstancedBufferAttribute;
    let n = 0;
    const cap = contacts.instanceMatrix.count;
    const add = (x: number, y: number, z: number, rx: number, ry: number, r: number, gap: number): void => {
      if (n >= cap) return;
      const hN = gap / r;
      if (hN > 3.2) return;
      contactDummy.position.set(x, y, z);
      contactDummy.rotation.set(rx, ry, 0);
      contactDummy.scale.setScalar(r * 6);
      contactDummy.updateMatrix();
      contacts.setMatrixAt(n, contactDummy.matrix);
      hAttr.setX(n, Math.max(1, hN));
      // Fade the far ones out smoothly instead of popping.
      sAttr.setX(n, 1 - Math.max(0, (hN - 2.2) / 1));
      n++;
    };
    for (const b of physics.balls) {
      const p = b.p;
      const r = b.r;
      add(p.x, 0.0005, p.z, -Math.PI / 2, 0, r, p.y);
      add(p.x, p.y, -d + 0.0005, 0, 0, r, p.z + d);
      if (p.x < 0) add(-w / 2 + 0.0005, p.y, p.z, 0, Math.PI / 2, r, p.x + w / 2);
      else add(w / 2 - 0.0005, p.y, p.z, 0, -Math.PI / 2, r, w / 2 - p.x);
      if (p.y > h - r * 3.2) add(p.x, h - 0.0005, p.z, Math.PI / 2, 0, r, h - p.y);
    }
    // Blocks sit on the floor: a soft skirt of occlusion around their base.
    contacts.count = n;
    contacts.instanceMatrix.needsUpdate = true;
    hAttr.needsUpdate = true;
    sAttr.needsUpdate = true;
  }

  // ---- glass pane ----
  // The front pane: a faint Fresnel reflection of the (unseen) room behind the viewer,
  // brighter towards the edges where the view meets the glass at a steeper angle,
  // plus the glare texture. Additive and depth-write off, drawn after everything.
  const glassUniforms = {
    uEye: { value: new Vector3() },
    uStrength: { value: 0.5 },
    uTint: { value: new Color(1, 1, 1) },
  };
  const glassMat = new ShaderMaterial({
    uniforms: glassUniforms,
    vertexShader: GLASS_VERT,
    fragmentShader: GLASS_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const glass = new Mesh(plane, glassMat);
  glass.renderOrder = 10;
  scene.add(glass);
  const glareTex = glareTexture();
  const glareMat = new MeshBasicMaterial({ map: glareTex, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.035, toneMapped: false });
  const glare = new Mesh(plane, glareMat);
  glare.renderOrder = 11;
  scene.add(glare);

  // ---- drawn objects ----
  const objectGroup = new Group();
  scene.add(objectGroup);
  let objectsVersion = -1;
  const roundedCache: RoundedBoxGeometry[] = [];
  const padMat = new MeshPhysicalMaterial({ color: new Color('#161616'), roughness: 0.55, metalness: 0, sheen: 0.3, sheenRoughness: 0.6, sheenColor: new Color(0.25, 0.25, 0.25) });
  const padRimMat = new MeshPhysicalMaterial({ color: new Color('#b8b8b8'), roughness: 0.25, metalness: 1 });
  const blockMat = new MeshPhysicalMaterial({ color: new Color('#9a968f'), roughness: 0.55, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const vortexRingGeo = new TorusGeometry(1, 0.008, 12, 96);
  // Mid-grey polished wire: reads against a dark and a light wall alike.
  const vortexRingMat = new MeshPhysicalMaterial({ color: new Color('#8a8a8a'), roughness: 0.2, metalness: 0.85, transparent: true, opacity: 0.75, depthWrite: false });
  const vortexCoreGeo = new SphereGeometry(1, 32, 16);
  const vortexCoreMat = new MeshPhysicalMaterial({ color: new Color('#0d0d0d'), roughness: 0.08, metalness: 0.9, clearcoat: 1 });
  const vortexRings: Group[] = [];

  function rebuildObjects(): void {
    for (const g of roundedCache) g.dispose();
    roundedCache.length = 0;
    objectGroup.clear();
    vortexRings.length = 0;
    for (const p of physics.world.pads) {
      const frameGeo = new RoundedBoxGeometry(p.w, 0.014, p.d, 2, 0.005);
      roundedCache.push(frameGeo);
      const frame = new Mesh(frameGeo, padRimMat);
      frame.position.set(p.x, 0.007, p.z);
      frame.receiveShadow = true;
      frame.castShadow = true;
      const inset = Math.min(0.02, p.w * 0.12, p.d * 0.12);
      const matGeo = new RoundedBoxGeometry(Math.max(0.01, p.w - inset * 2), 0.016, Math.max(0.01, p.d - inset * 2), 2, 0.004);
      roundedCache.push(matGeo);
      const mat = new Mesh(matGeo, padMat);
      mat.position.set(p.x, 0.008, p.z);
      mat.receiveShadow = true;
      objectGroup.add(frame, mat);
    }
    for (const b of physics.world.blocks) {
      const geo = new RoundedBoxGeometry(b.w, b.h, b.d, 3, Math.min(0.008, b.w / 4, b.h / 4, b.d / 4));
      roundedCache.push(geo);
      const m = new Mesh(geo, blockMat);
      m.position.set(b.x, b.h / 2, b.z);
      m.castShadow = true;
      m.receiveShadow = true;
      objectGroup.add(m);
    }
    for (const v of physics.world.vortices) {
      const g = new Group();
      g.position.set(v.x, v.y, v.z);
      const core = new Mesh(vortexCoreGeo, vortexCoreMat);
      core.scale.setScalar(0.018);
      core.castShadow = true;
      g.add(core);
      // Three orbits at different tilts, like a gyroscope: a flat ring at eye
      // height would be seen edge-on through the glass and read as a line.
      for (const [k, tilt] of [[1, 0], [0.7, (Math.PI * 2) / 3], [0.42, (Math.PI * 4) / 3]] as const) {
        const ring = new Mesh(vortexRingGeo, vortexRingMat);
        ring.scale.setScalar(v.radius * k);
        ring.rotation.set(Math.PI / 2 - 0.55, tilt, 0, 'YXZ');
        ring.renderOrder = 2;
        g.add(ring);
      }
      vortexRings.push(g);
      objectGroup.add(g);
    }
    objectsVersion = physics.world.version;
  }

  // ---- tool preview ----
  const previewMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide });
  const previewBox = new Mesh(new BoxGeometry(1, 1, 1), previewMat);
  previewBox.visible = false;
  previewBox.renderOrder = 5;
  const previewRing = new Mesh(new TorusGeometry(1, 0.004, 8, 96), previewMat);
  previewRing.rotation.x = Math.PI / 2 - 0.55;
  previewRing.visible = false;
  scene.add(previewBox, previewRing);

  // ---- environment ----
  let envTarget: WebGLRenderTarget | null = null;
  let envKey = '';
  let envTimer: ReturnType<typeof setTimeout> | undefined;
  function rebuildEnv(): void {
    const keyNow = look.environment + look.wall;
    if (keyNow === envKey) return;
    envKey = keyNow;
    const prev = envTarget;
    const built = buildEnvironment(pmrem, look.environment, srgb(look.wall));
    envTarget = built.target;
    scene.environment = built.texture;
    prev?.dispose();
  }
  function scheduleEnv(immediate: boolean): void {
    clearTimeout(envTimer);
    if (immediate || !envTarget) rebuildEnv();
    else envTimer = setTimeout(rebuildEnv, 140);
  }

  // ---- look ----
  function layoutBox(): void {
    const { w, h, d } = box;
    floor.scale.set(w, d, 1);
    floor.position.set(0, 0, -d / 2);
    ceiling.scale.set(w, d, 1);
    ceiling.position.set(0, h, -d / 2);
    back.scale.set(w, h, 1);
    back.position.set(0, h / 2, -d);
    left.scale.set(d, h, 1);
    left.position.set(-w / 2, h / 2, -d / 2);
    right.scale.set(d, h, 1);
    right.position.set(w / 2, h / 2, -d / 2);
    glass.scale.set(w, h, 1);
    glass.position.set(0, h / 2, 0.0005);
    glare.scale.set(w, h, 1);
    glare.position.set(0, h / 2, 0.001);
    wallUniforms.uBox.value.set(w, h, d);
    wallGrain.repeat.set(w * 6, h * 6);
    placeKey();
  }

  function placeKey(): void {
    const { w, h, d } = box;
    const az = (look.azimuth * Math.PI) / 180;
    const el = (look.elevation * Math.PI) / 180;
    const dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    // Aim a little below the middle: the balls live near the floor.
    const centre = new Vector3(0, h * 0.4, -d / 2);
    const diag = Math.hypot(w, h, d);
    const dist = KEY_DIST * Math.max(1, diag / 2);
    key.position.copy(centre).addScaledVector(dir, dist);
    key.target.position.copy(centre);
    // Cone wide enough for the whole box; the penumbra gives the soft pool of light.
    key.angle = Math.min(Math.PI / 2.2, Math.atan((diag * 0.62) / dist) * 1.35);
    key.distance = 0;
    key.decay = 2;
    keyIlluminance = dist * dist;
    const cam = key.shadow.camera;
    cam.near = Math.max(0.05, dist - diag);
    cam.far = dist + diag;
    // Softness = the light's apparent size: a world-space blur radius in shadow-map texels.
    const span = 2 * dist * Math.tan(key.angle);
    const blurWorld = 0.002 + look.softness * 0.026;
    key.shadow.radius = Math.max(1, (blurWorld / span) * quality.shadow);
    key.intensity = keyLux * keyIlluminance;
  }

  function applyLook(prev: LookParams | null): void {
    quality = QUALITY[look.quality];
    if (prev?.quality !== look.quality) {
      pixelRatio = Math.min(window.devicePixelRatio || 1, quality.dpr);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(cssW, cssH, false);
      perf.time = 0;
      perf.frames = 0;
      if (key.shadow.mapSize.x !== quality.shadow) {
        key.shadow.mapSize.set(quality.shadow, quality.shadow);
        key.shadow.map?.dispose();
        key.shadow.map = null;
      }
      const old = sphere;
      sphere = new SphereGeometry(1, ...quality.segments);
      for (const m of meshes.values()) m.geometry = sphere;
      old.dispose();
      materials.setQuality(look.quality);
    }
    wallMat.color.set(look.wall);
    wallUniforms.uGrid.value = look.grid ? 1 : 0;
    // Grid lines a step darker on light walls, lighter on dark ones.
    const lum = wallMat.color.r * 0.2126 + wallMat.color.g * 0.7152 + wallMat.color.b * 0.0722;
    wallUniforms.uGridColor.value.copy(wallMat.color).multiplyScalar(lum > 0.18 ? 0.45 : 2.6).addScalar(lum > 0.18 ? 0 : 0.02);
    const [r, g, b] = kelvinToRgb(look.kelvin);
    key.color.setRGB(r, g, b, SRGBColorSpace);
    // Illuminance at the box centre (lux-like units); the spot's candela follow from its distance.
    keyLux = 0.15 + look.intensity * 5.5;
    key.intensity = keyLux * keyIlluminance;
    key.castShadow = look.shadows;
    // One bounce off the floor reaches the ceiling with roughly albedo x 0.3 of the
    // key's illuminance; a dark box stays dark, a white one glows. The sky term is
    // weaker so the floor's contact shadows keep their depth.
    const paint = wallMat.color.clone().multiply(key.color);
    bounce.groundColor.copy(paint);
    bounce.color.copy(paint).multiplyScalar(0.15);
    bounce.intensity = keyLux * 0.3;
    renderer.shadowMap.enabled = look.shadows;
    scene.environmentIntensity = (0.06 + look.ambient * 0.95) * ENV_STRENGTH[look.environment];
    glassUniforms.uStrength.value = 0.35 + scene.environmentIntensity * 0.45;
    glareMat.opacity = 0.012 + scene.environmentIntensity * 0.02;
    // Night is a lamp-lit room; keep the exposure from crushing it to black.
    renderer.toneMappingExposure = look.environment === 'night' ? 1.25 : look.environment === 'dusk' ? 1.12 : 1.05;
    renderer.toneMapping = AgXToneMapping;
    if (!look.parallax) headTarget.set(0, 0);
    placeKey();
    // A new preset swaps at once; wall-colour drags (the colour picker) settle first.
    if (prev?.environment !== look.environment) scheduleEnv(true);
    else if (prev.wall !== look.wall) scheduleEnv(false);
  }

  // ---- camera: an off-axis frustum through the glass rectangle ----
  function updateCamera(): void {
    const { w, h } = box;
    const ex = head.x * HEAD_X;
    const ey = h * EYE_Y + head.y * HEAD_Y;
    const ez = h * EYE_DIST;
    camera.position.set(ex, ey, ez);
    camera.quaternion.identity();
    camera.updateMatrixWorld(true);
    const near = camera.near;
    const k = near / ez;
    camera.projectionMatrix.makePerspective((-w / 2 - ex) * k, (w / 2 - ex) * k, (h - ey) * k, (0 - ey) * k, near, camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    glassUniforms.uEye.value.copy(camera.position);
  }

  const raycaster = new Raycaster();
  const ndc = new Vector2();

  layoutBox();
  applyLook(null);
  rebuildEnv();

  // ---- context loss: wait for the restore, then rebuild what lived on the GPU ----
  let contextLost = false;
  const onLost = (e: Event): void => {
    e.preventDefault();
    contextLost = true;
  };
  const onRestored = (): void => {
    contextLost = false;
    envKey = '';
    rebuildEnv();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  let clock = 0;
  /**
   * Adaptive resolution: if the frame rate stays under ~50 fps for two seconds, the
   * pixel ratio steps down by a quarter (never below 1x). A quality change resets it.
   */
  function adapt(dt: number): void {
    if (dt <= 0 || dt > 0.25) return;
    perf.time += dt;
    perf.frames++;
    if (perf.time < 2) return;
    const fps = perf.frames / perf.time;
    perf.time = 0;
    perf.frames = 0;
    if (fps < 50 && pixelRatio > 1) {
      pixelRatio = Math.max(1, pixelRatio - 0.25);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(cssW, cssH, false);
    }
  }

  function drawBalls(): void {
    const counts = new Map<BallMaterial, number>();
    for (const b of physics.balls) counts.set(b.material, (counts.get(b.material) ?? 0) + 1);
    const used = new Map<BallMaterial, InstancedMesh>();
    for (const [kind, n] of counts) used.set(kind, meshFor(kind, n));
    for (const [kind, mesh] of meshes) {
      mesh.count = 0;
      mesh.visible = used.has(kind);
    }
    for (const b of physics.balls) {
      const mesh = used.get(b.material);
      if (!mesh) continue;
      const i = mesh.count++;
      pos.set(b.p.x, b.p.y, b.p.z);
      quat.set(b.q.x, b.q.y, b.q.z, b.q.w);
      scl.setScalar(b.r);
      m4.compose(pos, quat, scl);
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, colorOf(b.color, b.material));
    }
    for (const mesh of used.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    materials.setRadius(physics.baseRadius);
  }

  return {
    canvas,
    setSize(w, h) {
      cssW = Math.max(1, w);
      cssH = Math.max(1, h);
      renderer.setSize(cssW, cssH, false);
      box = { w: BOX_H * (cssW / cssH), h: BOX_H, d: BOX_D };
      layoutBox();
      updateCamera();
      return box;
    },
    setLook(next) {
      const prev = look;
      look = { ...next };
      applyLook(prev);
    },
    setHead(x, y) {
      if (look.parallax) headTarget.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
    },
    ray(sx, sy) {
      updateCamera();
      ndc.set((sx / cssW) * 2 - 1, -(sy / cssH) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin;
      const d = raycaster.ray.direction;
      // Start the ray just behind the glass, so picking never hits the pane's own collider.
      const t = d.z < -1e-6 ? (o.z + 1e-4) / -d.z : 0;
      return { origin: { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, dir: { x: d.x, y: d.y, z: d.z } };
    },
    setPreview(p) {
      previewBox.visible = false;
      previewRing.visible = false;
      if (!p) return;
      if (p.kind === 'vortex') {
        previewRing.visible = true;
        previewRing.position.set(p.x, p.y, p.z);
        previewRing.scale.setScalar(Math.max(0.01, p.w));
      } else {
        previewBox.visible = true;
        previewBox.position.set(p.x, p.h / 2, p.z);
        previewBox.scale.set(Math.max(0.005, p.w), Math.max(0.004, p.h), Math.max(0.005, p.d));
      }
    },
    render(dt) {
      if (contextLost) return;
      clock += dt;
      adapt(dt);
      // Head follows the pointer with a short ease (~150 ms).
      head.lerp(headTarget, Math.min(1, dt * 7));
      updateCamera();
      if (objectsVersion !== physics.world.version) rebuildObjects();
      if (look.parallax) for (const g of vortexRings) g.rotation.y = clock * 0.8;
      drawBalls();
      writeContacts();
      renderer.render(scene, camera);
    },
    toBlob() {
      return new Promise((resolve) => {
        if (contextLost) {
          resolve(null);
          return;
        }
        // Render and encode in the same task, so the drawing buffer is still intact.
        renderer.render(scene, camera);
        canvas.toBlob((b) => {
          resolve(b);
        }, 'image/png');
      });
    },
    dispose() {
      clearTimeout(envTimer);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      for (const m of meshes.values()) m.dispose();
      meshes.clear();
      contacts.geometry.dispose();
      contacts.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      sphere.dispose();
      plane.dispose();
      materials.dispose();
      wallMat.dispose();
      wallGrain.dispose();
      glassMat.dispose();
      glareMat.dispose();
      glareTex.dispose();
      for (const g of roundedCache) g.dispose();
      padMat.dispose();
      padRimMat.dispose();
      blockMat.dispose();
      vortexRingGeo.dispose();
      vortexRingMat.dispose();
      vortexCoreGeo.dispose();
      vortexCoreMat.dispose();
      previewMat.dispose();
      previewBox.geometry.dispose();
      previewRing.geometry.dispose();
      key.shadow.map?.dispose();
      envTarget?.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

