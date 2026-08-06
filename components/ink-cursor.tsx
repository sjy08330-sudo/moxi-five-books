"use client";

import { useEffect, useRef } from "react";

type InkPoint = { x: number; y: number; px: number; py: number; life: number; width: number };

export function InkCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = canvas.getContext("2d"); if (!context) return;
    const points: InkPoint[] = [];
    let frame = 0; let previous: { x: number; y: number } | null = null;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * ratio); canvas.height = Math.floor(window.innerHeight * ratio);
      canvas.style.width = `${window.innerWidth}px`; canvas.style.height = `${window.innerHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      const next = { x: event.clientX, y: event.clientY };
      const prior = previous ?? next; const speed = Math.hypot(next.x - prior.x, next.y - prior.y);
      points.push({ x: next.x, y: next.y, px: prior.x, py: prior.y, life: 1, width: Math.max(1.2, 7 - speed * .1) });
      if (speed > 18) points.push({ x: next.x + (Math.random() - .5) * 9, y: next.y + (Math.random() - .5) * 9, px: next.x, py: next.y, life: .55, width: Math.random() * 2 + .7 });
      if (points.length > 72) points.splice(0, points.length - 72); previous = next;
    };
    const leave = () => { previous = null; };
    const draw = () => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight); context.lineCap = "round"; context.lineJoin = "round";
      for (let index = points.length - 1; index >= 0; index--) {
        const point = points[index]!; point.life -= .025;
        if (point.life <= 0) { points.splice(index, 1); continue; }
        context.strokeStyle = `rgba(28, 25, 21, ${point.life * .22})`; context.lineWidth = point.width * (0.45 + point.life * .55);
        context.beginPath(); context.moveTo(point.px, point.py); context.quadraticCurveTo((point.px + point.x) / 2, (point.py + point.y) / 2, point.x, point.y); context.stroke();
        context.fillStyle = `rgba(34, 29, 23, ${point.life * .12})`; context.beginPath(); context.arc(point.x, point.y, point.width * point.life * .42, 0, Math.PI * 2); context.fill();
      }
      frame = window.requestAnimationFrame(draw);
    };
    resize(); window.addEventListener("resize", resize); window.addEventListener("pointermove", move, { passive: true }); window.addEventListener("pointerleave", leave); frame = window.requestAnimationFrame(draw);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("resize", resize); window.removeEventListener("pointermove", move); window.removeEventListener("pointerleave", leave); };
  }, []);

  return <canvas ref={canvasRef} className="ink-cursor-canvas" aria-hidden="true"/>;
}
