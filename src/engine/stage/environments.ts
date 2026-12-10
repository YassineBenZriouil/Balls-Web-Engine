/**
 * Image-based lighting presets, built procedurally and prefiltered with PMREM
 * (no HDR files to download). Each preset is a small emissive scene: what the
 * balls and the glass reflect, and the soft fill light in the box. The lower
 * hemisphere takes the wall paint, so reflections of the floor match the box.
 */
import {
  BackSide,
  BoxGeometry,
  Color,
  FrontSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  type BufferGeometry,
  type Material,
  type PMREMGenerator,
  type Texture,
  type WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { EnvironmentName } from '../../types/config';

/** Overall strength of each preset's image-based light (multiplied by the ambient slider). */
export const ENV_STRENGTH: Readonly<Record<EnvironmentName, number>> = {
  studio: 1,
  daylight: 1.15,
  dusk: 0.75,
  night: 0.42,
};

interface Built {
  scene: Scene;
  dispose: () => void;
}

function tracker(): { geo: <G extends BufferGeometry>(g: G) => G; mat: <M extends Material>(m: M) => M; dispose: () => void } {
  const geos: BufferGeometry[] = [];
  const mats: Material[] = [];
  return {
    geo: (g) => {
      geos.push(g);
      return g;
    },
    mat: (m) => {
      mats.push(m);
      return m;
    },
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

function emissive(t: ReturnType<typeof tracker>, color: Color, intensity: number, inside = false): MeshBasicMaterial {
  return t.mat(new MeshBasicMaterial({ color: color.clone().multiplyScalar(intensity), side: inside ? BackSide : FrontSide }));
}

/** A floor disc under everything, in the wall paint, lit to `level`. */
function addFloor(scene: Scene, t: ReturnType<typeof tracker>, wall: Color, level: number): void {
  const floor = new Mesh(t.geo(new PlaneGeometry(40, 40)), emissive(t, wall, level));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.2;
  scene.add(floor);
}

function studio(wall: Color): Built {
  const room = new RoomEnvironment();
  const t = tracker();
  addFloor(room, t, wall, 0.55);
  return {
    scene: room,
    dispose: () => {
      t.dispose();
      room.dispose();
    },
  };
}

/** A pale room with a tall window on one side and the sky behind the viewer. */
function daylight(wall: Color): Built {
  const scene = new Scene();
  const t = tracker();
  const shell = new Mesh(t.geo(new BoxGeometry(14, 8, 14)), emissive(t, new Color('#d9dde3'), 0.55, true));
  shell.position.y = 2.5;
  scene.add(shell);
  addFloor(scene, t, wall, 0.5);
  const sky = new Color('#cfe3ff');
  const win = new Mesh(t.geo(new PlaneGeometry(5, 4.5)), emissive(t, sky, 7));
  win.position.set(6.9, 2.6, -1);
  win.rotation.y = -Math.PI / 2;
  scene.add(win);
  const back = new Mesh(t.geo(new PlaneGeometry(6, 3)), emissive(t, sky, 3.2));
  back.position.set(-1, 3, 6.9);
  back.rotation.y = Math.PI;
  scene.add(back);
  const sun = new Mesh(t.geo(new PlaneGeometry(2.2, 1.6)), emissive(t, new Color('#fff1dc'), 18));
  sun.position.set(6.85, 3.6, -1.6);
  sun.rotation.y = -Math.PI / 2;
  scene.add(sun);
  return { scene, dispose: t.dispose };
}

/** Low warm sun at the horizon, a blue sky dome above. */
function dusk(wall: Color): Built {
  const scene = new Scene();
  const t = tracker();
  const dome = new Mesh(t.geo(new SphereGeometry(12, 32, 16)), emissive(t, new Color('#3c4a78'), 0.55, true));
  scene.add(dome);
  addFloor(scene, t, wall, 0.22);
  const band = new Mesh(t.geo(new PlaneGeometry(22, 2.2)), emissive(t, new Color('#ff9a5a'), 3.2));
  band.position.set(0, 0.2, -9);
  scene.add(band);
  const glow = new Mesh(t.geo(new PlaneGeometry(14, 1.2)), emissive(t, new Color('#ff6f61'), 2));
  glow.position.set(0, 1.6, -9.2);
  scene.add(glow);
  const sun = new Mesh(t.geo(new SphereGeometry(0.7, 16, 8)), emissive(t, new Color('#ffc58a'), 26));
  sun.position.set(-4.5, 0.6, -8.5);
  scene.add(sun);
  const back = new Mesh(t.geo(new PlaneGeometry(10, 3)), emissive(t, new Color('#6b6fa8'), 0.9));
  back.position.set(0, 2, 9);
  back.rotation.y = Math.PI;
  scene.add(back);
  return { scene, dispose: t.dispose };
}

/** A dark room lit by one warm lamp, with a faint blue window. */
function night(wall: Color): Built {
  const scene = new Scene();
  const t = tracker();
  const shell = new Mesh(t.geo(new BoxGeometry(12, 7, 12)), emissive(t, new Color('#1a1c22'), 0.35, true));
  shell.position.y = 2;
  scene.add(shell);
  addFloor(scene, t, wall, 0.07);
  const shade = new Mesh(t.geo(new SphereGeometry(0.55, 24, 12)), emissive(t, new Color('#ffb46b'), 22));
  shade.position.set(2.4, 3.2, 2.2);
  scene.add(shade);
  const pool = new Mesh(t.geo(new PlaneGeometry(3, 3)), emissive(t, new Color('#ffb46b'), 0.6));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(2.4, -1.15, 2.2);
  scene.add(pool);
  const win = new Mesh(t.geo(new PlaneGeometry(3, 2.4)), emissive(t, new Color('#5d7bb3'), 0.9));
  win.position.set(-5.9, 2.4, -1);
  win.rotation.y = Math.PI / 2;
  scene.add(win);
  return { scene, dispose: t.dispose };
}

const BUILDERS: Readonly<Record<EnvironmentName, (wall: Color) => Built>> = { studio, daylight, dusk, night };

/** Renders the preset into a prefiltered environment map. The caller disposes the target. */
export function buildEnvironment(pmrem: PMREMGenerator, name: EnvironmentName, wall: Color): { target: WebGLRenderTarget; texture: Texture } {
  const built = BUILDERS[name](wall);
  const target = pmrem.fromScene(built.scene, 0.035);
  built.dispose();
  return { target, texture: target.texture };
}
