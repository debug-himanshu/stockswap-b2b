import React, { useEffect, useRef } from "react";

interface Node3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export const Medical3DBackground: React.FC<{ variant?: "LIGHT" | "DARK" }> = ({
  variant = "LIGHT",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    const count = 28;
    const nodes: Node3D[] = Array.from({ length: count }, (_, idx) => {
      const angle = (idx / count) * Math.PI * 2;
      const radius = 0.35 + (idx % 4) * 0.16;
      return {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle * 1.5) * 0.65,
        z: Math.sin(angle) * radius,
        vx: Math.sin(idx * 1.7) * 0.0014 || 0.0008,
        vy: Math.cos(idx * 2.1) * 0.0012 || -0.0007,
        vz: Math.cos(idx * 1.3) * 0.0014 || 0.0009,
      };
    });

    let rotY = 0;
    let rotX = 0.25;

    const project = (x: number, y: number, z: number) => {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const fov = 2.4;
      const scale = fov / Math.max(0.6, fov + z2);
      const cx = width * 0.5 + x1 * Math.min(width, height) * 0.46 * scale;
      const cy = height * 0.5 + y2 * Math.min(width, height) * 0.46 * scale;
      return { cx, cy, scale };
    };

    const drawMedical3DCross = (
      cx: number,
      cy: number,
      size: number,
      tilt: number,
      alpha: number
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.globalAlpha = alpha;
      const arm = size * 0.34;
      const len = size;
      ctx.fillStyle = variant === "LIGHT" ? "#0d9488" : "#2dd4bf";
      ctx.beginPath();
      ctx.roundRect(-arm / 2, -len / 2, arm, len, 4);
      ctx.roundRect(-len / 2, -arm / 2, len, arm, 4);
      ctx.fill();
      ctx.restore();
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      if (!prefersReduced) {
        rotY += 0.0045;
        rotX = 0.22 + Math.sin(rotY * 0.8) * 0.14;
        for (const n of nodes) {
          n.x += n.vx;
          n.y += n.vy;
          n.z += n.vz;
          if (Math.abs(n.x) > 0.85) n.vx *= -1;
          if (Math.abs(n.y) > 0.75) n.vy *= -1;
          if (Math.abs(n.z) > 0.85) n.vz *= -1;
        }
      }

      drawMedical3DCross(
        width * 0.12,
        height * 0.24 + Math.sin(rotY * 2) * 10,
        24,
        rotY * 0.6,
        variant === "LIGHT" ? 0.12 : 0.14
      );
      drawMedical3DCross(
        width * 0.88,
        height * 0.72 + Math.cos(rotY * 2) * 10,
        28,
        -rotY * 0.5,
        variant === "LIGHT" ? 0.12 : 0.14
      );

      const projected = nodes.map((n) => project(n.x, n.y, n.z));

      for (let i = 0; i < projected.length; i++) {
        for (let j = i + 1; j < projected.length; j++) {
          const dx = projected[i].cx - projected[j].cx;
          const dy = projected[i].cy - projected[j].cy;
          const dist = Math.hypot(dx, dy);
          if (dist < 155) {
            const alpha = (1 - dist / 155) * (variant === "LIGHT" ? 0.16 : 0.18);
            ctx.strokeStyle =
              variant === "LIGHT"
                ? `rgba(13, 148, 136, ${alpha.toFixed(3)})`
                : `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(projected[i].cx, projected[i].cy);
            ctx.lineTo(projected[j].cx, projected[j].cy);
            ctx.stroke();
          }
        }
      }

      for (const p of projected) {
        const radius = Math.max(1.5, 3.2 * p.scale);
        ctx.fillStyle =
          variant === "LIGHT"
            ? `rgba(15, 118, 110, ${(0.22 + p.scale * 0.25).toFixed(3)})`
            : `rgba(94, 234, 212, ${(0.22 + p.scale * 0.25).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        animId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
};
