import React, { useEffect, useRef } from 'react';

interface Specimen3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  vRotX: number;
  vRotY: number;
  radius: number;
  scale?: number;
  kind: 'capsule' | 'sphere' | 'cross';
  palette: 'cyan' | 'emerald' | 'teal';
}

export default function MedicalAmbientBg() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let tick = 0;
    const pointer = { tx: 0, ty: 0, cx: 0, cy: 0 };

    function resize() {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }

    function onMouseMove(e: MouseEvent) {
      if (!canvas) return;
      pointer.tx = (e.clientX / Math.max(1, canvas.width) - 0.5) * 0.45;
      pointer.ty = (e.clientY / Math.max(1, canvas.height) - 0.5) * 0.32;
    }

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove);

    const kinds: Array<'capsule' | 'sphere' | 'cross'> = ['capsule', 'sphere', 'cross'];
    const palettes: Array<'cyan' | 'emerald' | 'teal'> = ['cyan', 'emerald', 'teal'];

    const specimens: Specimen3D[] = Array.from({ length: 30 }, (_, i) => ({
      x: ((i * 197) % 1040) - 520,
      y: ((i * 149) % 600) - 300,
      z: ((i * 127) % 640) - 280,
      vx: ((i % 2 === 0 ? 1 : -1) * (0.22 + (i % 4) * 0.05)),
      vy: Math.sin(i * 1.1) * 0.16,
      vz: Math.cos(i * 0.8) * 0.18,
      rotX: (i * 0.5) % (Math.PI * 2),
      rotY: (i * 0.8) % (Math.PI * 2),
      vRotX: 0.009 + (i % 3) * 0.004,
      vRotY: 0.012 + (i % 4) * 0.004,
      radius: i % 3 === 0 ? 13 : 9,
      scale: 1,
      kind: kinds[i % kinds.length],
      palette: palettes[i % palettes.length],
    }));

    function getTone(palette: 'cyan' | 'emerald' | 'teal', alpha: number) {
      if (palette === 'cyan') return `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
      if (palette === 'emerald') return `rgba(52, 211, 153, ${alpha.toFixed(3)})`;
      return `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
    }

    function project3D(
      x: number,
      y: number,
      z: number,
      camRx: number,
      camRy: number,
      cx: number,
      cy: number
    ) {
      const cosY = Math.cos(camRy);
      const sinY = Math.sin(camRy);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(camRx);
      const sinX = Math.sin(camRx);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const fov = 560;
      const scale = Math.max(0.25, fov / Math.max(95, fov + z2 + 320));
      return {
        px: cx + x1 * scale,
        py: cy + y2 * scale,
        scale,
        z2,
      };
    }

    function rotVec(x: number, y: number, z: number, rx: number, ry: number) {
      const cy = Math.cos(ry);
      const sy = Math.sin(ry);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;

      const cx = Math.cos(rx);
      const sx = Math.sin(rx);
      const y2 = y * cx - z1 * sx;
      const z2 = y * sx + z1 * cx;
      return { x: x1, y: y2, z: z2 };
    }

    function drawShadedCapsule(
      s: Specimen3D,
      camRx: number,
      camRy: number,
      cx: number,
      cy: number,
      alpha: number
    ) {
      if (!ctx) return;
      const sc = s.scale ?? 1;
      const r = Math.max(4, s.radius * sc * 1.15);
      const halfLen = r * 2.1;

      const leftLocal = rotVec(-halfLen, 0, 0, s.rotX, s.rotY);
      const centerLocal = rotVec(0, 0, 0, s.rotX, s.rotY);
      const rightLocal = rotVec(halfLen, 0, 0, s.rotX, s.rotY);

      const pL = project3D(
        s.x + leftLocal.x,
        s.y + leftLocal.y,
        s.z + leftLocal.z,
        camRx,
        camRy,
        cx,
        cy
      );
      const pC = project3D(
        s.x + centerLocal.x,
        s.y + centerLocal.y,
        s.z + centerLocal.z,
        camRx,
        camRy,
        cx,
        cy
      );
      const pR = project3D(
        s.x + rightLocal.x,
        s.y + rightLocal.y,
        s.z + rightLocal.z,
        camRx,
        camRy,
        cx,
        cy
      );

      ctx.lineCap = 'round';

      ctx.save();
      ctx.shadowColor = getTone(s.palette, Math.min(0.65, alpha * 1.4));
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(pL.px, pL.py);
      ctx.lineTo(pC.px, pC.py);
      ctx.strokeStyle = getTone(s.palette, Math.min(0.75, alpha * 1.5));
      ctx.lineWidth = r * 1.85;
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(pC.px, pC.py);
      ctx.lineTo(pR.px, pR.py);
      ctx.strokeStyle = `rgba(241, 245, 249, ${Math.min(0.62, alpha * 1.25).toFixed(3)})`;
      ctx.lineWidth = r * 1.85;
      ctx.stroke();
    }

    function drawShadedSphere(
      s: Specimen3D,
      camRx: number,
      camRy: number,
      cx: number,
      cy: number,
      alpha: number
    ) {
      if (!ctx) return;
      const sc = s.scale ?? 1;
      const p = project3D(s.x, s.y, s.z, camRx, camRy, cx, cy);
      const r = Math.max(4, s.radius * sc * 1.15);

      const grad = ctx.createRadialGradient(
        p.px - r * 0.35,
        p.py - r * 0.35,
        r * 0.1,
        p.px,
        p.py,
        r
      );
      grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.75, alpha * 1.6).toFixed(3)})`);
      grad.addColorStop(0.5, getTone(s.palette, Math.min(0.65, alpha * 1.35)));
      grad.addColorStop(1, 'rgba(6, 21, 38, 0.05)');

      ctx.beginPath();
      ctx.arc(p.px, p.py, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    function draw3DCross(
      s: Specimen3D,
      camRx: number,
      camRy: number,
      cx: number,
      cy: number,
      alpha: number
    ) {
      if (!ctx) return;
      const sc = s.scale ?? 1;
      const arm = Math.max(5, s.radius * sc * 1.2);
      const pts = [
        rotVec(0, -arm, 0, s.rotX, s.rotY),
        rotVec(0, arm, 0, s.rotX, s.rotY),
        rotVec(-arm, 0, 0, s.rotX, s.rotY),
        rotVec(arm, 0, 0, s.rotX, s.rotY),
      ].map((lp) => project3D(s.x + lp.x, s.y + lp.y, s.z + lp.z, camRx, camRy, cx, cy));

      ctx.save();
      ctx.shadowColor = getTone(s.palette, Math.min(0.6, alpha * 1.3));
      ctx.shadowBlur = 10;
      ctx.strokeStyle = getTone(s.palette, Math.min(0.72, alpha * 1.45));
      ctx.lineWidth = Math.max(2.5, arm * 0.36);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].px, pts[0].py);
      ctx.lineTo(pts[1].px, pts[1].py);
      ctx.moveTo(pts[2].px, pts[2].py);
      ctx.lineTo(pts[3].px, pts[3].py);
      ctx.stroke();
      ctx.restore();
    }

    function drawHelixColumn(
      offsetX: number,
      camRx: number,
      camRy: number,
      cx: number,
      cy: number
    ) {
      if (!ctx) return;
      const count = 18;
      const rad = 64;
      const spanY = 380;
      const phase = tick * 0.02;

      const leftPts: Array<{ px: number; py: number }> = [];
      const rightPts: Array<{ px: number; py: number }> = [];

      for (let i = 0; i < count; i++) {
        const y = (i / (count - 1) - 0.5) * spanY;
        const a = i * 0.52 + phase;

        const p1 = project3D(
          offsetX + Math.cos(a) * rad,
          y,
          Math.sin(a) * rad,
          camRx,
          camRy,
          cx,
          cy
        );
        const p2 = project3D(
          offsetX + Math.cos(a + Math.PI) * rad,
          y,
          Math.sin(a + Math.PI) * rad,
          camRx,
          camRy,
          cx,
          cy
        );

        leftPts.push({ px: p1.px, py: p1.py });
        rightPts.push({ px: p2.px, py: p2.py });

        ctx.beginPath();
        ctx.moveTo(p1.px, p1.py);
        ctx.lineTo(p2.px, p2.py);
        ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(p1.px, p1.py, Math.max(2.5, 4.4 * p1.scale), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(45, 212, 191, 0.55)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p2.px, p2.py, Math.max(2.5, 4.4 * p2.scale), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.fill();
      }

      ctx.beginPath();
      leftPts.forEach((pt, idx) =>
        idx === 0 ? ctx.moveTo(pt.px, pt.py) : ctx.lineTo(pt.px, pt.py)
      );
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.34)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      rightPts.forEach((pt, idx) =>
        idx === 0 ? ctx.moveTo(pt.px, pt.py) : ctx.lineTo(pt.px, pt.py)
      );
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    function draw3DFloorAndPulse(
      camRx: number,
      camRy: number,
      cx: number,
      cy: number
    ) {
      if (!ctx) return;
      const floorY = 195;
      const span = 580;
      const step = 76;
      const driftZ = (tick * 0.95) % step;

      ctx.strokeStyle = 'rgba(45, 212, 191, 0.13)';
      ctx.lineWidth = 1.1;

      for (let gx = -span; gx <= span; gx += step) {
        const a = project3D(gx, floorY, -300, camRx, camRy, cx, cy);
        const b = project3D(gx, floorY, 260, camRx, camRy, cx, cy);
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.stroke();
      }

      for (let gz = -300 + driftZ; gz <= 260; gz += step) {
        const l = project3D(-span, floorY, gz, camRx, camRy, cx, cy);
        const r = project3D(span, floorY, gz, camRx, camRy, cx, cy);
        ctx.beginPath();
        ctx.moveTo(l.px, l.py);
        ctx.lineTo(r.px, r.py);
        ctx.stroke();
      }

      for (let k = 0; k < 3; k++) {
        const progress = (tick * 0.008 + k * 0.33) % 1;
        const ringR = 45 + progress * 250;
        const ringAlpha = (1 - progress) * 0.22;
        const pts: Array<{ px: number; py: number }> = [];
        for (let seg = 0; seg <= 36; seg++) {
          const th = (seg / 36) * Math.PI * 2;
          const pt = project3D(
            Math.cos(th) * ringR,
            floorY - 2,
            Math.sin(th) * ringR,
            camRx,
            camRy,
            cx,
            cy
          );
          pts.push({ px: pt.px, py: pt.py });
        }
        ctx.beginPath();
        pts.forEach((pt, idx) =>
          idx === 0 ? ctx.moveTo(pt.px, pt.py) : ctx.lineTo(pt.px, pt.py)
        );
        ctx.strokeStyle = `rgba(52, 211, 153, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    function render() {
      if (!ctx || !canvas) return;
      tick += 1;
      pointer.cx += (pointer.tx - pointer.cx) * 0.05;
      pointer.cy += (pointer.ty - pointer.cy) * 0.05;

      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.48;

      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#020711');
      grad.addColorStop(0.5, '#06182c');
      grad.addColorStop(1, '#030d1a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const g1x = w * (0.25 + Math.sin(tick * 0.004) * 0.08);
      const g1y = h * (0.25 + Math.cos(tick * 0.003) * 0.06);
      const g1 = ctx.createRadialGradient(g1x, g1y, 18, g1x, g1y, Math.max(w, h) * 0.44);
      g1.addColorStop(0, 'rgba(20, 184, 166, 0.22)');
      g1.addColorStop(1, 'rgba(20, 184, 166, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const g2x = w * (0.76 + Math.cos(tick * 0.0035) * 0.08);
      const g2y = h * (0.68 + Math.sin(tick * 0.004) * 0.06);
      const g2 = ctx.createRadialGradient(g2x, g2y, 18, g2x, g2y, Math.max(w, h) * 0.42);
      g2.addColorStop(0, 'rgba(56, 189, 248, 0.19)');
      g2.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);

      const camRy = Math.sin(tick * 0.0045) * 0.28 + pointer.cx;
      const camRx = 0.24 + Math.cos(tick * 0.0035) * 0.06 + pointer.cy;

      draw3DFloorAndPulse(camRx, camRy, cx, cy);
      drawHelixColumn(-310, camRx, camRy, cx, cy);
      drawHelixColumn(310, camRx, camRy, cx, cy);

      const drawQueue = specimens
        .map((s) => {
          s.x += s.vx;
          s.y += s.vy;
          s.z += s.vz;
          s.rotX += s.vRotX;
          s.rotY += s.vRotY;

          if (s.x > 540) s.x = -540;
          if (s.x < -540) s.x = 540;
          if (s.y > 310) s.y = -310;
          if (s.y < -310) s.y = 310;
          if (s.z > 280) s.z = -280;
          if (s.z < -280) s.z = 280;

          const p = project3D(s.x, s.y, s.z, camRx, camRy, cx, cy);
          s.scale = p.scale;
          return { s, p };
        })
        .sort((a, b) => b.p.z2 - a.p.z2);

      for (const { s, p } of drawQueue) {
        const alpha = Math.max(0.18, Math.min(0.55, p.scale * 0.38));
        if (s.kind === 'capsule') {
          drawShadedCapsule(s, camRx, camRy, cx, cy, alpha);
        } else if (s.kind === 'sphere') {
          drawShadedSphere(s, camRx, camRy, cx, cy, alpha);
        } else {
          draw3DCross(s, camRx, camRy, cx, cy, alpha);
        }
      }

      rafId = requestAnimationFrame(render);
    }

    render();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 0,
        pointerEvents: 'none',
      }}
    />
  );
}