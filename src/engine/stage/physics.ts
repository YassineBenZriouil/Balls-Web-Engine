/**
 * Rapier world for the box: dynamic spheres, thick wall slabs (the front one is
 * the glass), bounce pads, blocks, vortex fields and the pointer interactions.
 * Units are metres and seconds; the box interior spans x in [-w/2, w/2],
 * y in [0, h] and z in [-d, 0] (the glass is the z = 0 plane).
 * Framework-free and three.js-free: the view reads `balls` and `world` each frame.
 */
import RAPIER from '@dimforge/rapier3d';
import { BALL_MATERIALS } from '../../config/defaults';
import type { BallMaterial } from '../../types/config';
import type {
  BallStyle,
  BallType,
  BlockPlan,
  Impact,
  LayoutName,
  PadPlan,
  PhysicsParams,
  VortexPlan,
} from '../../types/engine';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BoxSize {
  w: number;
  h: number;
  d: number;
}

export interface PBall {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  /** Current radius in metres. */
  r: number;
  /** Radius relative to the base radius (split balls are smaller). */
  scale: number;
  type: BallType;
  /** Density multiplier (type x mass variation). */
  density: number;
  /** Albedo, `#rrggbb`. */
  color: string;
  material: BallMaterial;
  /** 0..1, per-ball character (spin rate, axis). */
  seed: number;
  spinAxis: Vec3;
  /** Live contact count from collision events (sticky behaviour). */
  contacts: number;
  /** Velocity at the start of the frame, for impact strength. */
  v0: Vec3;
  /** Set when a collision started this frame. */
  hit: boolean;
  /** Position/rotation cache for the view, refreshed after each step. */
  p: Vec3;
  q: { x: number; y: number; z: number; w: number };
}

export interface Pad {
  collider: RAPIER.Collider;
  x: number;
  z: number;
  w: number;
  d: number;
  power: number;
}

export interface Block {
  collider: RAPIER.Collider;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

export interface Vortex {
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
}

/** Drawn objects; `version` bumps whenever the set changes so the view can rebuild. */
export interface WorldObjects {
  pads: Pad[];
  blocks: Block[];
  vortices: Vortex[];
  version: number;
}

export interface Ray3 {
  origin: Vec3;
  dir: Vec3;
}

interface TypeMod {
  density: number;
  bounce: number;
  sticky: boolean;
}

const TYPE_MODS: Readonly<Record<BallType, TypeMod>> = {
  normal: { density: 1, bounce: 1, sticky: false },
  sticky: { density: 1, bounce: 0.15, sticky: true },
  bouncy: { density: 0.8, bounce: 1.3, sticky: false },
  heavy: { density: 3, bounce: 0.8, sticky: false },
  light: { density: 0.35, bounce: 1.1, sticky: false },
};
const TYPE_NAMES = Object.keys(TYPE_MODS) as BallType[];

/** Base density, kg/m³ (a solid rubber ball). */
const DENSITY = 1100;
/** Wall slab thickness: thick enough that no ball tunnels through at the clamped speeds. */
const SLAB = 1;
/** Physics substep target (120 Hz) and the most substeps per frame. */
const SUBSTEP = 1 / 120;
const MAX_SUBSTEPS = 4;
const MAX_SPEED = 14;
const MAX_BALLS = 600;
/** Fraction of the box volume the balls may fill before their radius is capped. */
const FILL_LIMIT = 0.15;
/** Largest ball radius as a fraction of the box's smallest interior dimension. */
const MAX_RADIUS_FRACTION = 0.09;
/** Size slider value to metres. */
const SIZE_TO_M = 0.0032;
/** Velocity change (m/s) that counts as an audible impact, and one that splits a ball. */
const IMPACT_DV = 0.45;
const SPLIT_DV = 4.2;

const DEFAULT_PARAMS: PhysicsParams = {
  gravity: 9.81,
  bounce: 0.7,
  jiggle: 0.25,
  friction: 0.3,
  wind: 0,
  turbulence: 0,
  timeScale: 1,
  sticky: false,
  split: false,
  massVary: 0,
  personality: false,
  ballTypeMode: 'normal',
  sound: false,
};

function hslHex(h: number, s: number, l: number): string {
  const ss = s / 100;
  const ll = l / 100;
  const a = ss * Math.min(ll, 1 - ll);
  const f = (n: number): string => {
    const k = (n + h / 30) % 12;
    const c = ll - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
}

function noise3(x: number, y: number, z: number, t: number): number {
  return Math.sin(x * 3.1 + t * 1.3) + Math.sin(y * 3.7 - t * 1.1) + Math.sin((x + z) * 2.3 + t * 1.7);
}

function randomUnit(): Vec3 {
  const u = Math.random() * 2 - 1;
  const a = Math.random() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return { x: s * Math.cos(a), y: u, z: s * Math.sin(a) };
}

export interface Physics {
  readonly balls: readonly PBall[];
  readonly world: WorldObjects;
  readonly box: Readonly<BoxSize>;
  readonly baseRadius: number;
  /** Bumps when ball materials/colours/radii change in bulk (the view re-uploads colours). */
  readonly styleVersion: number;
  readonly grabbed: PBall | null;
  setBox: (size: BoxSize) => void;
  setParams: (p: PhysicsParams) => void;
  setStyle: (s: BallStyle) => void;
  setSize: (size: number) => void;
  setCount: (n: number) => void;
  hop: (mult: number) => void;
  slowHop: (mult: number) => void;
  shove: (dv: Vec3) => void;
  poke: (ray: Ray3) => void;
  spawn: (at: Vec3) => boolean;
  castRay: (ray: Ray3) => { ball: PBall | null; pad: Pad | null; block: Block | null; toi: number } | null;
  removeBall: (b: PBall) => void;
  removePad: (p: Pad) => void;
  removeBlock: (b: Block) => void;
  removeVortex: (v: Vortex) => void;
  grab: (b: PBall) => void;
  setGrabTarget: (t: Vec3) => void;
  releaseGrab: () => void;
  addPad: (x: number, z: number, w: number, d: number, power: number) => void;
  addBlock: (x: number, z: number, w: number, d: number, h: number) => void;
  addVortex: (v: Vortex) => void;
  addPadPlan: (p: PadPlan) => void;
  addBlockPlan: (p: BlockPlan) => void;
  addVortexPlan: (p: VortexPlan) => void;
  clearWorld: () => void;
  layout: (name: LayoutName) => void;
  step: (dt: number) => void;
  consumeImpacts: () => Impact[];
  dispose: () => void;
}

export function createPhysics(initialBox: BoxSize): Physics {
  const world = new RAPIER.World({ x: 0, y: -DEFAULT_PARAMS.gravity, z: 0 });
  world.timestep = SUBSTEP;
  const queue = new RAPIER.EventQueue(true);

  let box: BoxSize = { ...initialBox };
  const params: PhysicsParams = { ...DEFAULT_PARAMS };
  let style: BallStyle = { color: '#f5f5f7', rainbow: false, material: 'plastic' };
  let sizeSetting = 16;
  let baseRadius = sizeSetting * SIZE_TO_M;
  let targetCount = 0;
  let styleVersion = 0;
  let simTime = 0;
  let typeSeq = 0;

  const balls: PBall[] = [];
  const byCollider = new Map<number, PBall>();
  const padByCollider = new Map<number, Pad>();
  const blockByCollider = new Map<number, Block>();
  const objects: WorldObjects = { pads: [], blocks: [], vortices: [], version: 0 };
  const impacts: Impact[] = [];
  let walls: RAPIER.Collider[] = [];
  const wallBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

  let grabbed: PBall | null = null;
  let grabTarget: Vec3 | null = null;
  const grabTrail: { p: Vec3; t: number }[] = [];

  let slowmoT = 0;
  let slowmoLaunch: (() => void) | null = null;

  const tmpV: Vec3 = { x: 0, y: 0, z: 0 };

  // ---- walls ----
  function buildWalls(): void {
    for (const c of walls) world.removeCollider(c, false);
    const { w, h, d } = box;
    const T = SLAB;
    const half = (x: number, y: number, z: number): RAPIER.ColliderDesc =>
      RAPIER.ColliderDesc.cuboid(x, y, z).setRestitution(params.bounce).setFriction(params.friction);
    const descs: RAPIER.ColliderDesc[] = [
      // floor, ceiling
      half(w / 2 + T, T / 2, d / 2 + T).setTranslation(0, -T / 2, -d / 2),
      half(w / 2 + T, T / 2, d / 2 + T).setTranslation(0, h + T / 2, -d / 2),
      // left, right
      half(T / 2, h / 2 + T, d / 2 + T).setTranslation(-w / 2 - T / 2, h / 2, -d / 2),
      half(T / 2, h / 2 + T, d / 2 + T).setTranslation(w / 2 + T / 2, h / 2, -d / 2),
      // back, glass
      half(w / 2 + T, h / 2 + T, T / 2).setTranslation(0, h / 2, -d - T / 2),
      half(w / 2 + T, h / 2 + T, T / 2).setTranslation(0, h / 2, T / 2),
    ];
    walls = descs.map((desc) => world.createCollider(desc, wallBody));
  }

  function wakeAll(): void {
    for (const b of balls) b.body.wakeUp();
  }

  /** Radius cap so the balls never overfill the box (which would make the solver explode). */
  function effectiveRadius(): number {
    // The slider is linear up to the default range, then eases into a ceiling of
    // 9% of the box's smallest interior dimension: a ball never grows past about a
    // fifth of the box, whatever the slider or the randomizer asks for.
    const rMax = MAX_RADIUS_FRACTION * Math.min(box.w, box.h, box.d);
    const knee = rMax * 0.7;
    const raw = sizeSetting * SIZE_TO_M;
    const want = raw <= knee ? raw : knee + (rMax - knee) * Math.tanh((raw - knee) / (rMax - knee));
    const n = Math.max(1, targetCount);
    const cap = Math.cbrt((FILL_LIMIT * box.w * box.h * box.d) / (n * (4 / 3) * Math.PI));
    return Math.max(0.008, Math.min(want, cap));
  }

  function clampInside(b: PBall): void {
    const t = b.body.translation();
    const r = b.r;
    const x = Math.min(Math.max(t.x, -box.w / 2 + r), box.w / 2 - r);
    const y = Math.min(Math.max(t.y, r), box.h - r);
    const z = Math.min(Math.max(t.z, -box.d + r), -r);
    if (x !== t.x || y !== t.y || z !== t.z) b.body.setTranslation({ x, y, z }, true);
  }

  // ---- balls ----
  function pickType(): BallType {
    const mode = params.ballTypeMode;
    if (mode === 'normal') return 'normal';
    if (mode === 'random') return TYPE_NAMES[Math.floor(Math.random() * TYPE_NAMES.length)] ?? 'normal';
    return TYPE_NAMES[typeSeq++ % TYPE_NAMES.length] ?? 'normal';
  }

  function pickColor(): string {
    if (style.rainbow) return hslHex(Math.floor(Math.random() * 360), 78, 56);
    return style.color;
  }

  function pickMaterial(): BallMaterial {
    if (style.material !== 'mixed') return style.material;
    return BALL_MATERIALS[Math.floor(Math.random() * BALL_MATERIALS.length)] ?? 'plastic';
  }

  function restitutionFor(b: { type: BallType }): number {
    const sticky = params.sticky || TYPE_MODS[b.type].sticky;
    return sticky ? 0.02 : Math.min(0.97, params.bounce * TYPE_MODS[b.type].bounce);
  }

  function densityFor(type: BallType): number {
    const vary = params.massVary > 0 ? 1 + (Math.random() - 0.5) * params.massVary : 1;
    return TYPE_MODS[type].density * Math.max(0.1, vary);
  }

  function makeBall(p: Vec3, v: Vec3, scale = 1, from?: PBall): PBall | null {
    if (balls.length >= MAX_BALLS) return null;
    const type = from?.type ?? pickType();
    const r = baseRadius * scale;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setLinvel(v.x, v.y, v.z)
        .setLinearDamping(0.04)
        .setAngularDamping(0.35),
    );
    const density = from?.density ?? densityFor(type);
    const collider = world.createCollider(
      RAPIER.ColliderDesc.ball(r)
        .setDensity(DENSITY * density)
        .setRestitution(restitutionFor({ type }))
        .setFriction(params.friction)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    const ball: PBall = {
      body,
      collider,
      r,
      scale,
      type,
      density,
      color: from?.color ?? pickColor(),
      material: from?.material ?? pickMaterial(),
      seed: Math.random(),
      spinAxis: randomUnit(),
      contacts: 0,
      v0: { x: 0, y: 0, z: 0 },
      hit: false,
      p: { ...p },
      q: { x: 0, y: 0, z: 0, w: 1 },
    };
    balls.push(ball);
    byCollider.set(collider.handle, ball);
    return ball;
  }

  function freeSpot(r: number, yMin: number, yMax: number): Vec3 {
    let best: Vec3 = { x: 0, y: (yMin + yMax) / 2, z: -box.d / 2 };
    for (let attempt = 0; attempt < 24; attempt++) {
      const p = {
        x: (Math.random() - 0.5) * (box.w - 2 * r),
        y: yMin + Math.random() * (yMax - yMin),
        z: -r - Math.random() * (box.d - 2 * r),
      };
      best = p;
      let clear = true;
      for (const b of balls) {
        const dx = b.p.x - p.x;
        const dy = b.p.y - p.y;
        const dz = b.p.z - p.z;
        const rr = b.r + r;
        if (dx * dx + dy * dy + dz * dz < rr * rr) {
          clear = false;
          break;
        }
      }
      if (clear) break;
    }
    return best;
  }

  function spawnRandom(): void {
    const r = baseRadius;
    const p = freeSpot(r, box.h * 0.35, box.h - r);
    makeBall(p, { x: (Math.random() - 0.5) * 2, y: -Math.random(), z: (Math.random() - 0.5) * 1.5 });
  }

  function removeBallAt(i: number): void {
    const b = balls[i];
    if (!b) return;
    if (b === grabbed) {
      grabbed = null;
      grabTarget = null;
    }
    byCollider.delete(b.collider.handle);
    world.removeRigidBody(b.body);
    balls.splice(i, 1);
  }

  function applyRadius(): void {
    const r = effectiveRadius();
    if (Math.abs(r - baseRadius) < 1e-6) return;
    baseRadius = r;
    for (const b of balls) {
      b.r = r * b.scale;
      b.collider.setRadius(b.r);
      // setRadius keeps the old mass; recompute it from the density.
      b.collider.setDensity(DENSITY * b.density);
      clampInside(b);
    }
    styleVersion++;
    wakeAll();
  }

  function syncCount(): void {
    const n = Math.min(MAX_BALLS, Math.max(0, Math.floor(targetCount)));
    while (balls.length > n) removeBallAt(balls.length - 1);
    while (balls.length < n) spawnRandom();
  }

  function updatePose(b: PBall): void {
    const t = b.body.translation();
    b.p.x = t.x;
    b.p.y = t.y;
    b.p.z = t.z;
    const q = b.body.rotation();
    b.q.x = q.x;
    b.q.y = q.y;
    b.q.z = q.z;
    b.q.w = q.w;
  }

  // ---- forces (velocity changes applied once per frame) ----
  function applyFields(dt: number): void {
    const P = params;
    const jiggleRate = P.jiggle * P.jiggle * 1.6;
    for (const b of balls) {
      if (b === grabbed) continue;
      const body = b.body;
      const m = body.mass();
      let ax = P.wind;
      let ay = 0;
      let az = 0;
      const p = b.p;
      if (P.turbulence > 0) {
        ax += noise3(p.x, p.y, p.z, simTime) * P.turbulence * 0.4;
        az += noise3(p.z + 7, p.x, p.y, simTime * 1.1) * P.turbulence * 0.4;
        ay += Math.sin(simTime * 2.4 + b.seed * 9) * P.turbulence * 0.35;
      }
      for (const v of objects.vortices) {
        const dx = v.x - p.x;
        const dy = v.y - p.y;
        const dz = v.z - p.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < v.radius && dist > 1e-3) {
          const fall = 1 - dist / v.radius;
          const pull = v.strength * P.gravity * 2.2 * fall + P.gravity * 0.9 * fall;
          ax += (dx / dist) * pull;
          ay += (dy / dist) * pull;
          az += (dz / dist) * pull;
          // Swirl around the vertical axis through the centre.
          const hd = Math.hypot(dx, dz) || 1;
          const swirl = v.strength * P.gravity * 1.4 * fall;
          ax += (-dz / hd) * swirl;
          az += (dx / hd) * swirl;
        }
      }
      // Sticky balls cling to whatever wall they touch.
      const sticky = P.sticky || TYPE_MODS[b.type].sticky;
      if (sticky) {
        const r = b.r + 0.004;
        const cling = P.gravity * 1.15;
        if (p.y > box.h - r) ay += cling;
        if (p.x < -box.w / 2 + r) ax -= cling;
        if (p.x > box.w / 2 - r) ax += cling;
        if (p.z < -box.d + r) az -= cling;
        body.setLinearDamping(b.contacts > 0 ? 7 : 0.04);
      }
      if (ax !== 0 || ay !== 0 || az !== 0) {
        tmpV.x = ax * m * dt;
        tmpV.y = ay * m * dt;
        tmpV.z = az * m * dt;
        body.applyImpulse(tmpV, true);
      }
      // Jiggle: now and then a small random kick, so the pile never quite settles.
      if (jiggleRate > 0 && Math.random() < jiggleRate * dt) {
        const k = randomUnit();
        const s = P.jiggle * 0.9;
        tmpV.x = k.x * s * m;
        tmpV.y = (Math.abs(k.y) * 0.8 + 0.2) * s * m;
        tmpV.z = k.z * s * m;
        body.applyImpulse(tmpV, true);
      }
      // Personality: each ball spins up about its own axis at its own rate, so it rolls off on its own.
      if (P.personality) {
        const w = body.angvel();
        const target = (2 + b.seed * 10) * (b.seed > 0.5 ? 1 : -1);
        const a = b.spinAxis;
        const cur = w.x * a.x + w.y * a.y + w.z * a.z;
        const k = (target - cur) * 0.08 * Math.min(1, dt * 60);
        const inertia = 0.4 * m * b.r * b.r;
        tmpV.x = a.x * k * inertia;
        tmpV.y = a.y * k * inertia;
        tmpV.z = a.z * k * inertia;
        body.applyTorqueImpulse(tmpV, true);
      }
    }

    if (grabbed && grabTarget) {
      const p = grabbed.body.translation();
      const k = 18;
      let vx = (grabTarget.x - p.x) * k;
      let vy = (grabTarget.y - p.y) * k;
      let vz = (grabTarget.z - p.z) * k;
      const sp = Math.hypot(vx, vy, vz);
      if (sp > MAX_SPEED) {
        vx *= MAX_SPEED / sp;
        vy *= MAX_SPEED / sp;
        vz *= MAX_SPEED / sp;
      }
      grabbed.body.setLinvel({ x: vx, y: vy, z: vz }, true);
    }
  }

  // ---- events ----
  interface PendingSplit {
    b: PBall;
  }
  interface PendingMerge {
    a: PBall;
    b: PBall;
  }

  function launchFromPad(b: PBall, pad: Pad): void {
    const v = b.body.linvel();
    const rise = box.h * 0.32 * pad.power;
    const up = Math.sqrt(2 * params.gravity * rise);
    b.body.setLinvel({ x: v.x * 0.8, y: Math.max(v.y, up), z: v.z * 0.8 }, true);
    if (params.sound) impacts.push({ inten: Math.min(1, 0.35 + up / 10) });
  }

  function drainEvents(splits: PendingSplit[], merges: PendingMerge[]): void {
    queue.drainCollisionEvents((h1, h2, started) => {
      const a = byCollider.get(h1);
      const b = byCollider.get(h2);
      if (!started) {
        if (a) a.contacts = Math.max(0, a.contacts - 1);
        if (b) b.contacts = Math.max(0, b.contacts - 1);
        return;
      }
      if (a) {
        a.contacts++;
        a.hit = true;
      }
      if (b) {
        b.contacts++;
        b.hit = true;
      }
      const pad = padByCollider.get(a ? h2 : h1);
      if (pad) {
        const ball = a ?? b;
        if (ball) launchFromPad(ball, pad);
        return;
      }
      if (params.split && a && b && a.scale < 0.95 && b.scale < 0.95) {
        const va = a.body.linvel();
        const vb = b.body.linvel();
        const rel = Math.hypot(va.x - vb.x, va.y - vb.y, va.z - vb.z);
        if (rel < 0.6 && a !== grabbed && b !== grabbed && a.type !== 'sticky' && b.type !== 'sticky') merges.push({ a, b });
      }
    });

    // Impact strength from each touched ball's velocity change over the frame.
    for (const b of balls) {
      if (!b.hit) continue;
      b.hit = false;
      if (b === grabbed) continue;
      const v = b.body.linvel();
      const dv = Math.hypot(v.x - b.v0.x, v.y - b.v0.y, v.z - b.v0.z);
      if (params.sound && dv > IMPACT_DV) impacts.push({ inten: Math.min(1, (dv - IMPACT_DV) / 4) });
      if (params.split && dv > SPLIT_DV && b.scale > 0.55 && b.type !== 'sticky') splits.push({ b });
    }
  }

  function applySplitsAndMerges(splits: PendingSplit[], merges: PendingMerge[]): void {
    const dead = new Set<PBall>();
    for (const { b } of splits) {
      if (dead.has(b) || balls.length + 1 > MAX_BALLS) continue;
      dead.add(b);
      const s = b.scale / Math.cbrt(2);
      const p = b.body.translation();
      const v = b.body.linvel();
      const n = randomUnit();
      const off = baseRadius * s * 1.02;
      const kick = 0.8;
      for (const sign of [1, -1]) {
        makeBall(
          { x: p.x + n.x * off * sign, y: Math.max(baseRadius * s, p.y + n.y * off * sign), z: p.z + n.z * off * sign },
          { x: v.x + n.x * kick * sign, y: v.y + n.y * kick * sign, z: v.z + n.z * kick * sign },
          s,
          b,
        );
      }
    }
    for (const { a, b } of merges) {
      if (dead.has(a) || dead.has(b)) continue;
      dead.add(a);
      dead.add(b);
      const s = Math.min(1, Math.cbrt(a.scale ** 3 + b.scale ** 3));
      const pa = a.body.translation();
      const pb = b.body.translation();
      const va = a.body.linvel();
      const vb = b.body.linvel();
      makeBall(
        { x: (pa.x + pb.x) / 2, y: Math.max(baseRadius * s, (pa.y + pb.y) / 2), z: (pa.z + pb.z) / 2 },
        { x: (va.x + vb.x) / 2, y: (va.y + vb.y) / 2, z: (va.z + vb.z) / 2 },
        s,
        a,
      );
    }
    if (!dead.size) return;
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      if (b && dead.has(b)) removeBallAt(i);
    }
    for (const b of balls) clampInside(b);
    styleVersion++;
  }

  // ---- layouts ----
  function placeAll(points: Vec3[], vel?: (i: number) => Vec3): void {
    balls.forEach((b, i) => {
      const p = points[i] ?? freeSpot(b.r, box.h * 0.4, box.h - b.r);
      b.body.setTranslation(p, true);
      b.body.setLinvel(vel ? vel(i) : { x: 0, y: 0, z: 0 }, true);
      b.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      clampInside(b);
      updatePose(b);
    });
  }

  function layoutPoints(name: LayoutName): Vec3[] {
    const n = balls.length;
    const r = baseRadius;
    const gap = r * 2.08;
    const cx = 0;
    const cy = box.h / 2;
    const cz = -box.d / 2;
    const pts: Vec3[] = [];
    if (name === 'circle') {
      // Rings facing the viewer, stacked front to back when one ring cannot hold them all.
      const R = Math.min(box.w, box.h) * 0.34;
      const perRing = Math.max(6, Math.floor((2 * Math.PI * R) / gap));
      const rings = Math.ceil(n / perRing);
      const depthGap = Math.min(gap, (box.d - 2 * r) / Math.max(1, rings));
      for (let i = 0; i < n; i++) {
        const ring = Math.floor(i / perRing);
        const inRing = Math.min(perRing, n - ring * perRing);
        const a = ((i % perRing) / inRing) * Math.PI * 2 + ring * 0.3;
        pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, z: cz + (ring - (rings - 1) / 2) * depthGap });
      }
    } else if (name === 'grid') {
      const layers = Math.max(1, Math.min(Math.floor((box.d - 2 * r) / gap) + 1, Math.ceil(Math.cbrt(n * 0.5))));
      const perLayer = Math.ceil(n / layers);
      const cols = Math.ceil(Math.sqrt(perLayer * (box.w / box.h)));
      const rows = Math.ceil(perLayer / cols);
      for (let i = 0; i < n; i++) {
        const layer = Math.floor(i / perLayer);
        const j = i % perLayer;
        const c = j % cols;
        const rr = Math.floor(j / cols);
        pts.push({
          x: cx + (c - (cols - 1) / 2) * gap,
          y: cy + ((rows - 1) / 2 - rr) * gap,
          z: cz + (layer - (layers - 1) / 2) * gap,
        });
      }
    } else if (name === 'pyramid') {
      // Square layers, each nested in the hollows of the one below.
      let base = 1;
      let total = 1;
      while (total < n) {
        base++;
        total += base * base;
      }
      const maxBase = Math.max(1, Math.floor(Math.min(box.w, box.d) / gap));
      base = Math.min(base, maxBase);
      const layerH = gap * Math.SQRT1_2;
      let i = 0;
      for (let layer = 0; i < n; layer++) {
        const side = Math.max(1, base - layer);
        for (let a = 0; a < side && i < n; a++) {
          for (let c = 0; c < side && i < n; c++, i++) {
            pts.push({
              x: cx + (a - (side - 1) / 2) * gap,
              y: r + layer * layerH,
              z: cz + (c - (side - 1) / 2) * gap,
            });
          }
        }
      }
    } else {
      // explosion: a tight cluster in the middle (velocities set by the caller)
      const R = Math.cbrt(n) * r * 1.3;
      for (let i = 0; i < n; i++) {
        const u = randomUnit();
        const d = Math.cbrt(Math.random()) * R;
        pts.push({ x: cx + u.x * d, y: cy + u.y * d, z: cz + u.z * Math.min(d, box.d / 2 - r) });
      }
    }
    return pts;
  }

  function addPadAt(x: number, z: number, w: number, d: number, power: number): void {
    const hh = 0.006;
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, hh, d / 2).setTranslation(x, hh, z).setRestitution(0.9).setFriction(0.8),
      wallBody,
    );
    const pad: Pad = { collider, x, z, w, d, power };
    objects.pads.push(pad);
    padByCollider.set(collider.handle, pad);
    objects.version++;
  }

  function addBlockAt(x: number, z: number, w: number, d: number, h: number): void {
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, h / 2, z).setRestitution(params.bounce).setFriction(params.friction),
      wallBody,
    );
    const block: Block = { collider, x, z, w, d, h };
    objects.blocks.push(block);
    blockByCollider.set(collider.handle, block);
    objects.version++;
    wakeAll();
  }

  buildWalls();

  const physics: Physics = {
    balls,
    world: objects,
    get box() {
      return box;
    },
    get baseRadius() {
      return baseRadius;
    },
    get styleVersion() {
      return styleVersion;
    },
    get grabbed() {
      return grabbed;
    },

    setBox(size) {
      box = { ...size };
      buildWalls();
      applyRadius();
      for (const b of balls) clampInside(b);
      for (const v of objects.vortices) {
        v.x = Math.min(Math.max(v.x, -box.w / 2), box.w / 2);
      }
      wakeAll();
    },

    setParams(p) {
      const prev = { ...params };
      Object.assign(params, p);
      if (prev.gravity !== params.gravity) world.gravity = { x: 0, y: -params.gravity, z: 0 };
      if (prev.bounce !== params.bounce || prev.friction !== params.friction || prev.sticky !== params.sticky) {
        for (const c of walls) {
          c.setRestitution(params.bounce);
          c.setFriction(params.friction);
        }
        for (const bl of objects.blocks) {
          bl.collider.setRestitution(params.bounce);
          bl.collider.setFriction(params.friction);
        }
        for (const b of balls) {
          b.collider.setRestitution(restitutionFor(b));
          b.collider.setFriction(params.friction);
          if (!params.sticky && !TYPE_MODS[b.type].sticky) b.body.setLinearDamping(0.04);
        }
      }
      if (prev.ballTypeMode !== params.ballTypeMode || prev.massVary !== params.massVary) {
        typeSeq = 0;
        for (const b of balls) {
          b.type = pickType();
          b.density = densityFor(b.type);
          b.collider.setDensity(DENSITY * b.density);
          b.collider.setRestitution(restitutionFor(b));
          b.body.setLinearDamping(0.04);
        }
      }
      wakeAll();
    },

    setStyle(s) {
      const recolor = s.color !== style.color || s.rainbow !== style.rainbow;
      const rematerial = s.material !== style.material;
      style = { ...s };
      for (const b of balls) {
        if (recolor) b.color = pickColor();
        if (rematerial) b.material = pickMaterial();
      }
      styleVersion++;
    },

    setSize(size) {
      sizeSetting = size;
      applyRadius();
    },

    setCount(n) {
      targetCount = n;
      applyRadius();
      syncCount();
      styleVersion++;
    },

    hop(mult) {
      const up = Math.sqrt(2 * params.gravity * box.h * 0.55) * mult;
      for (const b of balls) {
        if (b === grabbed) continue;
        const v = b.body.linvel();
        b.body.setLinvel(
          { x: v.x + (Math.random() - 0.5) * 1.2, y: up * (0.75 + Math.random() * 0.5), z: v.z + (Math.random() - 0.5) * 1.2 },
          true,
        );
      }
    },

    slowHop(mult) {
      slowmoT = 0.5;
      slowmoLaunch = () => {
        physics.hop(mult);
      };
    },

    shove(dv) {
      for (const b of balls) {
        if (b === grabbed) continue;
        const v = b.body.linvel();
        b.body.setLinvel({ x: v.x + dv.x, y: v.y + dv.y, z: v.z + dv.z }, true);
      }
    },

    poke(ray) {
      const R = Math.max(0.16, baseRadius * 4);
      const o = ray.origin;
      const d = ray.dir;
      for (const b of balls) {
        if (b === grabbed) continue;
        const px = b.p.x - o.x;
        const py = b.p.y - o.y;
        const pz = b.p.z - o.z;
        const t = px * d.x + py * d.y + pz * d.z;
        const qx = px - d.x * t;
        const qy = py - d.y * t;
        const qz = pz - d.z * t;
        const dist = Math.hypot(qx, qy, qz);
        if (dist >= R) continue;
        const f = (1 - dist / R) * 2.6;
        const inv = dist > 1e-4 ? 1 / dist : 0;
        const v = b.body.linvel();
        b.body.setLinvel({ x: v.x + qx * inv * f, y: v.y + qy * inv * f + f * 0.45, z: v.z + qz * inv * f * 0.6 }, true);
      }
    },

    spawn(at) {
      const r = baseRadius;
      const p = {
        x: Math.min(Math.max(at.x, -box.w / 2 + r), box.w / 2 - r),
        y: Math.min(Math.max(at.y, r), box.h - r),
        z: Math.min(Math.max(at.z, -box.d + r), -r),
      };
      const b = makeBall(p, { x: (Math.random() - 0.5) * 0.6, y: 0, z: (Math.random() - 0.5) * 0.6 });
      if (b) styleVersion++;
      return !!b;
    },

    castRay(ray) {
      const hit = world.castRay(new RAPIER.Ray(ray.origin, ray.dir), 20, true);
      if (!hit) return null;
      const h = hit.collider.handle;
      return {
        ball: byCollider.get(h) ?? null,
        pad: padByCollider.get(h) ?? null,
        block: blockByCollider.get(h) ?? null,
        toi: hit.timeOfImpact,
      };
    },

    removeBall(b) {
      const i = balls.indexOf(b);
      if (i >= 0) removeBallAt(i);
      styleVersion++;
    },

    removePad(p) {
      const i = objects.pads.indexOf(p);
      if (i < 0) return;
      objects.pads.splice(i, 1);
      padByCollider.delete(p.collider.handle);
      world.removeCollider(p.collider, true);
      objects.version++;
    },

    removeBlock(b) {
      const i = objects.blocks.indexOf(b);
      if (i < 0) return;
      objects.blocks.splice(i, 1);
      blockByCollider.delete(b.collider.handle);
      world.removeCollider(b.collider, true);
      objects.version++;
      wakeAll();
    },

    removeVortex(v) {
      const i = objects.vortices.indexOf(v);
      if (i < 0) return;
      objects.vortices.splice(i, 1);
      objects.version++;
      wakeAll();
    },

    grab(b) {
      grabbed = b;
      grabTarget = { ...b.p };
      grabTrail.length = 0;
      b.body.setGravityScale(0, true);
      b.body.setAngularDamping(4);
    },

    setGrabTarget(t) {
      if (!grabbed) return;
      const r = grabbed.r;
      grabTarget = {
        x: Math.min(Math.max(t.x, -box.w / 2 + r), box.w / 2 - r),
        y: Math.min(Math.max(t.y, r), box.h - r),
        z: Math.min(Math.max(t.z, -box.d + r), -r),
      };
      const now = performance.now();
      grabTrail.push({ p: { ...grabTarget }, t: now });
      while (grabTrail.length > 2 && now - (grabTrail[0]?.t ?? now) > 90) grabTrail.shift();
    },

    releaseGrab() {
      const b = grabbed;
      if (!b) return;
      grabbed = null;
      grabTarget = null;
      b.body.setGravityScale(1, true);
      b.body.setAngularDamping(0.35);
      const first = grabTrail[0];
      const last = grabTrail[grabTrail.length - 1];
      grabTrail.length = 0;
      if (first && last && last.t - first.t > 8 && performance.now() - last.t < 120) {
        const dt = (last.t - first.t) / 1000;
        let vx = (last.p.x - first.p.x) / dt;
        let vy = (last.p.y - first.p.y) / dt;
        let vz = (last.p.z - first.p.z) / dt;
        const sp = Math.hypot(vx, vy, vz);
        if (sp > MAX_SPEED) {
          vx *= MAX_SPEED / sp;
          vy *= MAX_SPEED / sp;
          vz *= MAX_SPEED / sp;
        }
        b.body.setLinvel({ x: vx, y: vy, z: vz }, true);
      } else {
        b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    },

    addPad(x, z, w, d, power) {
      addPadAt(x, z, w, d, power);
    },

    addBlock(x, z, w, d, h) {
      addBlockAt(x, z, w, d, h);
    },

    addVortex(v) {
      objects.vortices.push({ ...v });
      objects.version++;
      wakeAll();
    },

    addPadPlan(p) {
      addPadAt((p.u - 0.5) * box.w, -p.v * box.d, p.w * box.w, p.d * box.d, p.power);
    },

    addBlockPlan(p) {
      addBlockAt((p.u - 0.5) * box.w, -p.v * box.d, p.w * box.w, p.d * box.d, p.h * box.h);
    },

    addVortexPlan(p) {
      physics.addVortex({ x: (p.u - 0.5) * box.w, y: p.y * box.h, z: -p.v * box.d, radius: p.radius * box.h, strength: p.strength });
    },

    clearWorld() {
      for (const p of objects.pads) world.removeCollider(p.collider, false);
      for (const b of objects.blocks) world.removeCollider(b.collider, false);
      objects.pads.length = 0;
      objects.blocks.length = 0;
      objects.vortices.length = 0;
      padByCollider.clear();
      blockByCollider.clear();
      objects.version++;
      wakeAll();
    },

    layout(name) {
      if (!balls.length) return;
      const pts = layoutPoints(name);
      if (name === 'explosion') {
        const c = { x: 0, y: box.h / 2, z: -box.d / 2 };
        placeAll(pts, (i) => {
          const p = pts[i] ?? c;
          const dx = p.x - c.x;
          const dy = p.y - c.y;
          const dz = p.z - c.z;
          const len = Math.hypot(dx, dy, dz) || 1;
          const s = 3 + Math.random() * 4;
          return { x: (dx / len) * s, y: (dy / len) * s + 1, z: (dz / len) * s * 0.6 };
        });
      } else placeAll(pts);
    },

    step(dt) {
      let effDt = dt * params.timeScale;
      if (slowmoT > 0) {
        slowmoT -= dt;
        effDt = dt * 0.1;
        if (slowmoT <= 0 && slowmoLaunch) {
          const fn = slowmoLaunch;
          slowmoLaunch = null;
          fn();
        }
      }
      if (effDt <= 0) return;
      simTime += effDt;

      for (const b of balls) {
        const v = b.body.linvel();
        b.v0.x = v.x;
        b.v0.y = v.y - params.gravity * effDt;
        b.v0.z = v.z;
      }
      applyFields(effDt);

      const n = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(effDt / SUBSTEP - 1e-6)));
      world.timestep = effDt / n;
      const splits: PendingSplit[] = [];
      const merges: PendingMerge[] = [];
      for (let i = 0; i < n; i++) world.step(queue);
      drainEvents(splits, merges);
      if (splits.length || merges.length) applySplitsAndMerges(splits, merges);

      for (const b of balls) {
        // Speed clamp: keeps thrown and exploded balls inside the slabs.
        const v = b.body.linvel();
        const sp = Math.hypot(v.x, v.y, v.z);
        if (sp > MAX_SPEED) b.body.setLinvel({ x: (v.x * MAX_SPEED) / sp, y: (v.y * MAX_SPEED) / sp, z: (v.z * MAX_SPEED) / sp }, true);
        updatePose(b);
      }
    },

    consumeImpacts() {
      const out = impacts.slice();
      impacts.length = 0;
      return out;
    },

    dispose() {
      queue.free();
      world.free();
      balls.length = 0;
      byCollider.clear();
    },
  };

  return physics;
}
