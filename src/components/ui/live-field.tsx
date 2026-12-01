"use client";

import { useEffect, useRef } from "react";

const GLYPHS = "01<>[]{}/=+*#@λΣΩαβγδnexusAI∞░▒▓█│─┐└┌┘┼╬╩╦╠╣";

/**
 * Live fluctuating coder-style background canvas.
 */
export function LiveField({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    type Particle = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      ch: string;
      alpha: number;
      size: number;
    };

    let particles: Particle[] = [];

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = w * dpr;
      canvas!.height = h * dpr;
      canvas!.style.width = `${w}px`;
      canvas!.style.height = `${h}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(90, Math.floor((w * h) / 18000));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.45 - 0.15,
        ch: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        alpha: 0.15 + Math.random() * 0.45,
        size: 10 + Math.random() * 14,
      }));
    }

    function tick() {
      ctx!.fillStyle = "rgba(7, 11, 20, 0.22)";
      ctx!.fillRect(0, 0, w, h);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -20) p.y = h + 20;
        if (p.y > h + 20) p.y = -20;
        if (p.x < -20) p.x = w + 20;
        if (p.x > w + 20) p.x = -20;

        if (Math.random() < 0.008) {
          p.ch = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }

        ctx!.font = `${p.size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx!.fillStyle = `rgba(124, 107, 242, ${p.alpha})`;
        ctx!.fillText(p.ch, p.x, p.y);
      }

      const t = Date.now() / 1000;
      for (let i = 0; i < 3; i++) {
        const ox = w * (0.2 + 0.3 * i) + Math.sin(t * 0.3 + i) * 80;
        const oy = h * 0.4 + Math.cos(t * 0.25 + i * 1.2) * 60;
        const g = ctx!.createRadialGradient(ox, oy, 0, ox, oy, 180);
        g.addColorStop(0, "rgba(124, 107, 242, 0.07)");
        g.addColorStop(1, "rgba(124, 107, 242, 0)");
        ctx!.fillStyle = g;
        ctx!.beginPath();
        ctx!.arc(ox, oy, 180, 0, Math.PI * 2);
        ctx!.fill();
      }

      raf = requestAnimationFrame(tick);
    }

    resize();
    tick();
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-0 ${className}`}
    />
  );
}
