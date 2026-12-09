/** Per-frame canvas drawing for the world objects, the balls and the throw preview. */
import type { Ball, PhysicsEngine } from '../types/engine';
import { parseColor } from './ball';

export interface DragRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, bg: string, trails: boolean): void {
  if (trails) {
    const [r, g, b] = parseColor(bg);
    ctx.fillStyle = `rgba(${r},${g},${b},0.18)`;
  } else {
    ctx.fillStyle = bg;
  }
  ctx.fillRect(0, 0, w, h);
}

export function drawWorld(ctx: CanvasRenderingContext2D, engine: PhysicsEngine, toolDrag: DragRect | null): void {
  for (const o of engine.obstacles) {
    ctx.fillStyle = 'rgba(90,120,150,0.35)';
    ctx.strokeStyle = 'rgba(130,170,200,0.8)';
    ctx.lineWidth = 2;
    ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.strokeRect(o.x, o.y, o.w, o.h);
  }
  for (const t of engine.trampolines) {
    ctx.fillStyle = 'rgba(255,170,60,0.3)';
    ctx.strokeStyle = 'rgba(255,190,90,0.9)';
    ctx.lineWidth = 2;
    ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.strokeRect(t.x, t.y, t.w, t.h);
  }
  for (const p of engine.pockets) {
    const strong = p.strength < 0;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = strong ? 'rgba(120,80,220,0.25)' : 'rgba(60,200,255,0.25)';
    ctx.fill();
    ctx.strokeStyle = strong ? 'rgba(160,120,255,0.9)' : 'rgba(90,220,255,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const r2 = p.radius * 0.35;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r2, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (toolDrag) {
    const x = Math.min(toolDrag.x0, toolDrag.x1);
    const y = Math.min(toolDrag.y0, toolDrag.y1);
    const w = Math.abs(toolDrag.x1 - toolDrag.x0);
    const h = Math.abs(toolDrag.y1 - toolDrag.y0);
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, Math.max(w, 4), Math.max(h, 4));
    ctx.setLineDash([]);
  }
}

export function drawBalls(ctx: CanvasRenderingContext2D, engine: PhysicsEngine, spin: boolean): void {
  for (const b of engine.balls) {
    const sprite = engine.spriteFor(b);
    const sx = 1 + b.s;
    const sy = 1 - b.s;
    const d = b.r * 2;
    if (spin) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin);
      ctx.drawImage(sprite, -b.r * sx, -b.r * sy, d * sx, d * sy);
      ctx.restore();
    } else {
      ctx.drawImage(sprite, b.x - b.r * sx, b.y - b.r * sy, d * sx, d * sy);
    }
  }
}

/** Arrow from the grab point showing the current throw velocity. */
export function drawThrowPreview(ctx: CanvasRenderingContext2D, ball: Ball, x: number, y: number): void {
  const vx = ball.vx;
  const vy = ball.vy;
  const len = Math.min(140, Math.hypot(vx, vy) * 0.15);
  if (len <= 4) return;
  const ux = vx / (Math.hypot(vx, vy) || 1);
  const uy = vy / (Math.hypot(vx, vy) || 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + ux * len, y + uy * len);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(x + ux * len, y + uy * len, 4, 0, Math.PI * 2);
  ctx.fill();
}
