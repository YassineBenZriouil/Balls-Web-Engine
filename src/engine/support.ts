/**
 * Checks for what the 3D stage needs before any of it is downloaded: WebGL2 for
 * the renderer and WebAssembly for the Rapier physics. Returns null when both
 * are there, else a calm explanation for the scene area.
 */
import type { StageFailure } from '../types/engine';

export function probeSupport(): StageFailure | null {
  // Old or locked-down browsers (and some privacy modes) have no WebAssembly.
  if (typeof WebAssembly !== 'object' || typeof WebAssembly.instantiate !== 'function') {
    return {
      title: 'Physics is unavailable here',
      detail: 'Balls runs its physics in WebAssembly, which this browser has turned off. Try a current Chrome, Edge, Firefox or Safari.',
    };
  }
  let gl: WebGL2RenderingContext | null;
  try {
    gl = document.createElement('canvas').getContext('webgl2');
  } catch {
    gl = null;
  }
  if (!gl) {
    return {
      title: '3D is unavailable here',
      detail: 'Balls draws with WebGL 2, which this browser or graphics driver does not offer. Turning on hardware acceleration usually fixes it.',
    };
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return null;
}

/** Turns a thrown startup error into the same calm message shape. */
export function failureFrom(err: unknown): StageFailure {
  const msg = err instanceof Error ? err.message : String(err);
  return {
    title: 'The 3D box could not start',
    detail: 'Something went wrong while setting up the renderer or the physics (' + msg + '). Reloading usually helps.',
  };
}
