import { useEffect, useRef } from 'react';

// Fixed-size artwork caps the drawing cost on high-density phones. Sample the
// existing Live meter without setting React state or opening another audio node.
const circle = Math.PI * 2;
const steps = Array.from({length: 129}, (_, i) => {
  const angle = circle * i / 128;
  return {x: Math.cos(angle), y: Math.sin(angle), angle};
});

function paint(ctx, time, energy) {
  ctx.clearRect(-205, -156, 410, 312);
  for (let i = 0; i < 32; i++) {
    const u = i / 31;
    ctx.beginPath();
    for (const {x, y, angle} of steps) {
      const r = 88 + u * 24 + energy * (
        Math.sin(angle * 3 + time + u * 3) * 11 +
        Math.cos(angle * 2 - time * 1.6 + u * 4) * 6 +
        Math.sin(angle * 5 + u * 6 + time) * 4
      );
      ctx.lineTo(x * r, y * r);
    }
    ctx.strokeStyle = i % 8 === 0 ? '#fffbd766' : '#e3ff8c35';
    ctx.lineWidth = i % 8 === 0 ? .85 : .55;
    ctx.stroke();
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const u = i / 15;
      ctx.beginPath();
      ctx.moveTo(65 * sign, 10);
      ctx.bezierCurveTo(120 * sign, (-40 + u * 73) * energy,
        148 * sign, (66 * Math.cos(time + u * 2) - 18) * energy,
        213 * sign, (-4 + u * 24) * sign);
      ctx.strokeStyle = i === 6 ? '#fff6beaf' : '#e3ff8c40';
      ctx.lineWidth = .72;
      ctx.stroke();
    }
  }
  for (let i = 0; i < 96; i++) {
    const major = i % 12 === 0;
    ctx.rotate(circle / 96);
    ctx.fillStyle = major ? '#ffffddce' : '#f1ffd25c';
    ctx.fillRect(0, -141, 1, major ? 7 : 2.5);
  }
  ctx.shadowColor = '#e3ff8c';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#fffee6';
  for (let i = 0; i < 4; i++) {
    const a = time * (i % 2 ? .42 : -.3) + i * 1.73;
    const r = 125 + i * 4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, i ? 1.5 : 2.6, 0, circle);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

export default function CoachHalo({presenceRef, mode}) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const voice = mode === 'speaking' || mode === 'hearing';
    let frame, last = -Infinity;
    function draw(now) {
      if (now - last >= (voice ? 32 : 60)) {
        const level = Number(presenceRef?.current?.style.getPropertyValue('--voice-energy')) || 0;
        const energy = voice ? 1.1 + level * .72 : mode === 'muted' ? .35 : 1;
        ctx.setTransform(2, 0, 0, 2, 410, 312);
        ctx.globalCompositeOperation = 'lighter';
        paint(ctx, reduced.matches ? 0 : now / 1500, energy);
        last = now;
      }
      if (!reduced.matches && mode !== 'muted') frame = requestAnimationFrame(draw);
    }
    function restart() {
      cancelAnimationFrame(frame);
      last = -Infinity;
      draw(performance.now());
    }
    restart();
    reduced.addEventListener('change', restart);
    return () => {
      reduced.removeEventListener('change', restart);
      cancelAnimationFrame(frame);
    };
  }, [presenceRef, mode]);
  return <canvas className="live-halo" width="820" height="624" aria-hidden="true" ref={canvas}/>;
}
