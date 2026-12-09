/** Engine-side types: balls, world objects and the physics API. */

export type BallType = 'normal' | 'sticky' | 'bouncy' | 'heavy' | 'light';
export type BallTypeMode = 'normal' | 'mixed' | 'random';
export type LayoutName = 'circle' | 'grid' | 'pyramid' | 'explosion';
export type ToolName = 'trampoline' | 'pocket' | 'obstacle';
export type EnginePresetName = 'moon' | 'slime' | 'pinball';

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  mass: number;
  color: string;
  /** Set when the ball got a random rainbow hue. */
  hue: number | undefined;
  /** Squash amount and its velocity (spring). */
  s: number;
  sv: number;
  contact: boolean;
  type: BallType;
  massF: number;
  spin: number;
  spinV: number;
  wobble: number;
  charSeed: number;
  /** Flat [x0, y0, x1, y1, …] list of recent positions. */
  trail: number[];
}

export interface BallTypeMod {
  mass: number;
  bounce: number;
  sticky: boolean;
}

export interface PhysicsParams {
  gravity: number;
  bounce: number;
  jiggle: number;
  friction: number;
  drag: number;
  floorFriction: number;
  /** 0..1, reduced-motion damping of jiggle. */
  calm: number;
  wind: number;
  turbulence: number;
  timeScale: number;
  sticky: boolean;
  split: boolean;
  massVary: number;
  trails: boolean;
  personality: boolean;
  ballTypeMode: BallTypeMode;
  /** Impact volume 0..1; 0 disables impact collection. */
  sound: number;
}

export interface BallStyle {
  color: string;
  rainbow: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Trampoline extends Rect {
  power: number;
}

export type Obstacle = Rect;

export interface Pocket {
  x: number;
  y: number;
  strength: number;
  radius: number;
}

export interface Impact {
  sp: number;
  x: number;
  y: number;
  /** 0..1 loudness. */
  inten: number;
}

export interface Bounds {
  w: number;
  h: number;
}

export interface PhysicsEngine {
  readonly balls: Ball[];
  readonly params: PhysicsParams;
  readonly trampolines: readonly Trampoline[];
  readonly pockets: readonly Pocket[];
  readonly obstacles: readonly Obstacle[];
  readonly style: BallStyle;
  readonly radius: number;
  readonly count: number;
  readonly grabbedBall: Ball | null;

  resize(w: number, h: number): void;
  setParams(p: Partial<PhysicsParams>): void;
  setStyle(s: Partial<BallStyle>): void;
  setRadius(r: number): void;
  setCount(n: number): void;
  hop(strength: number): void;
  slowHop(strength: number): void;
  fling(vx: number, vy: number): void;
  poke(x: number, y: number, radius: number, force: number): void;
  spawnAt(x: number, y: number): Ball | null;
  removeAt(x: number, y: number): boolean;
  grab(x: number, y: number): Ball | null;
  moveGrab(x: number, y: number): void;
  releaseGrab(): Ball | null;
  addTrampoline(rect: Rect & { power?: number }): number;
  addPocket(p: Pocket): number;
  addObstacle(rect: Obstacle): number;
  clearWorld(): void;
  removeWorldAt(x: number, y: number): void;
  layout(name: LayoutName): void;
  applyPreset(name: EnginePresetName): Partial<PhysicsParams> | undefined;
  consumeImpacts(): Impact[];
  spriteFor(b: Ball): HTMLCanvasElement;
  step(dt: number): void;
}
