// Čárový graf s dotykem. Jedna řada, jedna osa.
import { fmt } from './logic.js';
const store = new Map(); let seq = 0;
const MONTHS = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
export const shortDate = (t) => { const d = new Date(t); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; };

function ticks(min, max, n = 4) {
  const span = max - min || 1; const raw = span / n; const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  const out = []; for (let v = Math.floor(min / step) * step; v <= max + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
/** pts: [{t, v, label}] seřazené podle času; mark = index zvýrazněného bodu */
export function lineChart(pts, { width, height = 200, mark = -1, markText = '', label }) {
  store.clear();
  const id = `c${++seq}`;
  const L = 36; const R = 14; const T = 22; const B = 24;
  const vs = pts.map((p) => p.v);
  const yt = ticks(Math.min(...vs), Math.max(...vs));
  const y0 = yt[0]; const y1 = yt[yt.length - 1] === y0 ? y0 + 1 : yt[yt.length - 1];
  const t0 = pts[0].t; const t1 = pts[pts.length - 1].t;
  const x = (t) => (t1 === t0 ? (L + width - R) / 2 : L + ((t - t0) / (t1 - t0)) * (width - L - R));
  const y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (height - T - B);
  const P = pts.map((p) => ({ ...p, x: x(p.t), y: y(p.v) }));
  const grid = yt.map((v) => `<line x1="${L}" x2="${width - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join('');
  // popisky osy x
  const span = (t1 - t0) / 86400000; let xt = [];
  if (span > 0) {
    const d = new Date(t0); const stepM = span > 900 ? 12 : span > 400 ? 6 : span > 200 ? 3 : span > 75 ? 1 : 0;
    if (stepM) {
      let m = new Date(d.getFullYear(), Math.ceil((d.getMonth() + (d.getDate() > 1 ? 1 : 0)) / stepM) * stepM, 1);
      while (m.getTime() <= t1) {
        xt.push([m.getTime(), stepM === 12 || (m.getMonth() === 0 && stepM > 1) ? String(m.getFullYear()) : MONTHS[m.getMonth()]]);
        m = new Date(m.getFullYear(), m.getMonth() + stepM, 1);
      }
    }
    if (xt.length < 2) xt = [[t0, shortDate(t0).replace(/ \d{4}$/, '')], [t1, shortDate(t1).replace(/ \d{4}$/, '')]];
  } else xt = [[t0, shortDate(t0)]];
  const xl = xt.map(([t, s]) => { const px = x(t); const a = px > width - 34 ? 'end' : px < L + 14 ? 'start' : 'middle'; return `<text x="${px}" y="${height - 6}" text-anchor="${a}">${s}</text>`; }).join('');
  const path = P.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  const m = P[mark];
  const mk = m ? `<circle cx="${m.x}" cy="${m.y}" r="5.5" class="mark"/><text class="marktext" x="${m.x}" y="${m.y - 11}" text-anchor="${m.x > width - 60 ? 'end' : m.x < 80 ? 'start' : 'middle'}">${markText}</text>` : '';
  const dots = P.length <= 24 ? P.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="3" class="dot"/>`).join('') : '';
  store.set(id, P);
  return `<div class="chart" data-chart="${id}" style="height:${height}px"><svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">${grid}${xl}<path d="${path}" class="line"/>${dots}${mk}<g class="cross" hidden><line y1="${T}" y2="${height - B}"/><circle r="5"/></g></svg><div class="tip" hidden></div></div>`;
}
function move(e) {
  const el = e.target.closest?.('[data-chart]'); if (!el) return;
  const P = store.get(el.dataset.chart); if (!P) return;
  const box = el.getBoundingClientRect(); const px = e.clientX - box.left;
  const p = P.reduce((a, b) => (Math.abs(b.x - px) < Math.abs(a.x - px) ? b : a));
  const g = el.querySelector('.cross'); g.removeAttribute('hidden');
  g.querySelector('line').setAttribute('x1', p.x); g.querySelector('line').setAttribute('x2', p.x);
  g.querySelector('circle').setAttribute('cx', p.x); g.querySelector('circle').setAttribute('cy', p.y);
  const tip = el.querySelector('.tip'); tip.hidden = false; tip.innerHTML = `<b>${p.label}</b> ${shortDate(p.t)}`;
  tip.style.left = `${Math.min(Math.max(0, p.x - tip.offsetWidth / 2), box.width - tip.offsetWidth)}px`;
}
addEventListener('pointerdown', move); addEventListener('pointermove', move);
