/**
 * Engine-side types: the 3D stage (three.js renderer + Rapier physics) and the
 * plain data that crosses from the simulation controller into it.
 */
import type { BallMaterial, EnvironmentName, MaterialName, Quality } from './config';

export type BallType = 'normal' | 'sticky' | 'bouncy' | 'heavy' | 'light';
export type BallTypeMode = 'normal' | 'mixed' | 'random';
export type LayoutName = 'circle' | 'grid' | 'pyramid' | 'explosion';
export type ToolName = 'trampoline' | 'pocket' | 'obstacle';

/** Physics settings in SI-ish units (metres, seconds). */
export interface PhysicsParams {
  /** Downward acceleration, m/s². */
  gravity: number;
  /** Restitution 0..~1. */
  bounce: number;
  /** Random impulse strength 0..1 (already damped by reduced motion). */
  jiggle: number;
  /** Coulomb friction coefficient. */
  friction: number;
  /** Sideways wind acceleration, m/s². */
  wind: number;
  /** Noise-field acceleration, m/s². */
  turbulence: number;
  timeScale: number;
  sticky: boolean;
  split: boolean;
  /** 0 = every ball the same density; up to ~1.8 = wide spread. */
  massVary: number;
  personality: boolean;
  ballTypeMode: BallTypeMode;
  /** Collect impacts for sound. */
  sound: boolean;
}

export interface BallStyle {
  color: string;
  rainbow: boolean;
  material: MaterialName;
}

/** Everything that changes how the box looks but not how it moves. */
export interface LookParams {
  /** Wall paint, `#rrggbb`. */
  wall: string;
  grid: boolean;
  environment: EnvironmentName;
  /** Degrees. */
  azimuth: number;
  /** Degrees. */
  elevation: number;
  /** 0..1. */
  intensity: number;
  kelvin: number;
  /** 0..1. */
  ambient: number;
  /** 0..1. */
  softness: number;
  shadows: boolean;
  quality: Quality;
  /** Pointer parallax on/off (off under reduced motion). */
  parallax: boolean;
}

/**
 * World objects in box-relative units so plans stay independent of the box
 * size: `u` runs 0..1 across the width, `v` 0..1 from the glass to the back
 * wall, `y` 0..1 from the floor to the ceiling. Sizes use the same fractions.
 */
export interface PadPlan {
  u: number;
  v: number;
  /** Width fraction. */
  w: number;
  /** Depth fraction. */
  d: number;
  /** Launch strength multiplier, ~1.4..2. */
  power: number;
}

export interface VortexPlan {
  u: number;
  y: number;
  v: number;
  /** Radius as a fraction of the box height. */
  radius: number;
  /** 0..1. */
  strength: number;
}

export interface BlockPlan {
  u: number;
  v: number;
  w: number;
  d: number;
  /** Height fraction of the box height. */
  h: number;
}

export interface Impact {
  /** 0..1 loudness. */
  inten: number;
}

export interface FrameTimes {
  physics: number;
  render: number;
}

/** Screen-space point relative to the scene element, CSS pixels. */
export interface ScreenPoint {
  x: number;
  y: number;
}

export type ToolResult = 'pad' | 'vortex' | 'block' | null;

/** The 3D scene: renderer, physics world and the pointer-driven tools. */
export interface Stage {
  readonly ballCount: number;
  setParams: (p: PhysicsParams) => void;
  setStyle: (s: BallStyle) => void;
  /** Ball radius slider value (4..60). */
  setSize: (size: number) => void;
  setCount: (n: number) => void;
  setLook: (look: LookParams) => void;

  hop: (strength: number) => void;
  slowHop: (strength: number) => void;
  /** Swipe in screen pixels (dx right, dy down). */
  fling: (dx: number, dy: number) => void;
  poke: (p: ScreenPoint) => void;
  spawnAt: (p: ScreenPoint) => boolean;
  /** Removes the ball or drawn object under the point. Returns what was removed. */
  removeAt: (p: ScreenPoint) => 'ball' | 'object' | null;
  grab: (p: ScreenPoint) => boolean;
  moveGrab: (p: ScreenPoint) => void;
  releaseGrab: () => boolean;
  readonly grabbing: boolean;

  beginTool: (tool: ToolName, p: ScreenPoint) => void;
  moveTool: (p: ScreenPoint) => void;
  endTool: () => ToolResult;
  cancelTool: () => void;

  addPad: (p: PadPlan) => void;
  addVortex: (v: VortexPlan) => void;
  addBlock: (b: BlockPlan) => void;
  clearWorld: () => void;
  layout: (name: LayoutName) => void;

  /** Viewer head offset for parallax, -1..1 on both axes. */
  setHead: (x: number, y: number) => void;
  /** Advance physics by `dt` seconds (0 = paused) and draw. */
  frame: (dt: number, paused: boolean) => FrameTimes;
  consumeImpacts: () => Impact[];
  /** Renders a fresh frame and encodes it. */
  toBlob: () => Promise<Blob | null>;
  dispose: () => void;
}

/** Why the 3D stage could not start; shown calmly in the scene area. */
export interface StageFailure {
  title: string;
  detail: string;
}

export type BallMaterialKind = BallMaterial;
