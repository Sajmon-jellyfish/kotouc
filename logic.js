// Čisté výpočty bez vazby na obrazovku: doporučení váhy, rekordy, skládání tréninku, data.
import { MOVES, GROUP_MOVES, SLOTS } from './exercises.js';

export const DAY = 86400000;
const p2 = (n) => String(n).padStart(2, '0');
export const dkey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
export const daysBetween = (a, b) => Math.round((fromKey(dkey(b)) - fromKey(dkey(a))) / DAY);
export const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
export const fmt = (n) => (n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ','));
export const plural = (n, one, few, many) => {
  if (!Number.isInteger(n)) return few === many ? many : few;
  return n === 1 ? one : n >= 2 && n <= 4 ? few : many;
};

/** Opakování, která zvedl sám. Série s neznámou dopomocí (x) se nepočítá vůbec. */
export const ownReps = (s) => (s.x ? 0 : Math.max(0, (s.r || 0) - (s.help || 0)));
export const counts = (s) => ownReps(s) > 0;
/** Pracovní série. Dropset platí svojí první vahou, jen lehčí dojezd po těžší sérii se vynechá. */
export function workSets(sets) {
  const ok = sets.filter(counts);
  const top = Math.max(...ok.filter((s) => !s.drop).map((s) => s.w));
  return ok.filter((s) => !s.drop || s.w >= top);
}
export const e1rm = (w, r) => (r <= 0 ? 0 : r <= 1 ? w : w * (1 + r / 30));

export function bodyweightAt(state, t) {
  const k = dkey(t);
  const list = [...(state.body || [])].sort((a, b) => (a.d < b.d ? -1 : 1));
  let best = null;
  for (const b of list) if (b.d <= k) best = b.w;
  return best ?? list[0]?.w ?? state.profile?.weight ?? 0;
}
const loadOf = (state, ex, w, t) => (ex.load === 'body' ? w + bodyweightAt(state, t) : w);

/** Všechny záznamy cviku od nejstaršího. Ručně zadaná výchozí váha se počítá jako záznam. */
export function sessionsOf(state, exId, { baseline = true, skipId = null } = {}) {
  const out = [];
  for (const w of state.workouts) {
    if (w.id === skipId) continue;
    for (const it of w.items) {
      if (it.ex !== exId) continue;
      const sets = workSets(it.sets);
      if (sets.length) out.push({ t: w.start, sets, imported: !!w.imported, energy: w.energy, rating: w.rating, id: w.id });
    }
  }
  const b = state.baselines?.[exId];
  if (baseline && b) {
    out.push({ t: b.t, baseline: true, sets: Array.from({ length: b.sets || 1 }, () => ({ w: b.w, r: b.r })) });
  }
  return out.sort((a, b2) => a.t - b2.t);
}

export function topSet(sets) {
  let best = null;
  for (const s of sets) {
    if (!counts(s)) continue;
    if (!best || s.w > best.w || (s.w === best.w && ownReps(s) > ownReps(best))) best = s;
  }
  return best;
}
export function recordOf(state, exId, opt) {
  let best = null;
  for (const s of sessionsOf(state, exId, { baseline: false, ...opt })) {
    const top = topSet(s.sets);
    if (top && (!best || top.w > best.w || (top.w === best.w && ownReps(top) > best.r))) best = { w: top.w, r: ownReps(top), t: s.t };
  }
  return best;
}

// ---------- kroky váhy ----------
export function nextWeight(ex, w, dumbbells) {
  if (ex.load === 'db' && dumbbells?.length) {
    const up = dumbbells.find((d) => d > w + 0.01);
    if (up) return up;
  }
  return round(w + (ex.step || 2.5));
}
export function prevWeight(ex, w, dumbbells) {
  if (ex.load === 'db' && dumbbells?.length) {
    const down = [...dumbbells].reverse().find((d) => d < w - 0.01);
    return down ?? 0;
  }
  return Math.max(0, round(w - (ex.step || 2.5)));
}
/** Nejvyšší dostupná váha, která nepřekročí cíl. */
export function lowerTo(ex, from, target, dumbbells) {
  let w = from;
  for (let i = 0; i < 400 && w > target + 0.01 && w > 0; i++) w = prevWeight(ex, w, dumbbells);
  return w;
}
/** Rozcvičovací série: zhruba 60 % pracovní váhy. Null, když ji nejde spočítat. */
export function warmup(ex, w, dumbbells) {
  if (!(w > 0) || ex.load === 'body') return null;
  const t = Math.max(ex.load === 'bar' ? 20 : 0, lowerTo(ex, w, w * 0.6, dumbbells));
  return t > 0 && t < w ? { w: t, r: ex.repMax <= 6 ? 8 : ex.repMax <= 8 ? 10 : 12 } : null;
}
const round = (n) => Math.round(n * 100) / 100;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/**
 * Nejdelší pauza partie od posledního záznamu cviku. Počítá se jen pauza,
 * která ještě trvá nebo skončila v posledních 60 dnech.
 */
function groupBreak(state, ex, since, now, skipId) {
  const ids = new Set(state.exercises.filter((e) => e.group === ex.group).map((e) => e.id));
  const days = [since, now];
  for (const w of state.workouts) {
    if (w.id === skipId || w.start <= since || w.start > now) continue;
    if (w.items.some((it) => ids.has(it.ex) && it.sets.length)) days.push(w.start);
  }
  for (const id of ids) { const b = state.baselines?.[id]; if (b && b.t > since && b.t <= now) days.push(b.t); }
  days.sort((a, b) => a - b);
  let max = 0;
  for (let i = 1; i < days.length; i++) if (daysBetween(days[i], now) <= 60) max = Math.max(max, daysBetween(days[i - 1], days[i]));
  return max;
}

const strength = (state, ex, s) => Math.max(...s.sets.map((x) => e1rm(loadOf(state, ex, x.w, s.t), ownReps(x))));

/**
 * Doporučení na dnešek.
 * Vrací { sets:[{w,r}], kind, why, last } nebo null, když o cviku nic nevíme.
 */
export function recommend(state, ex, now = Date.now(), skipId = null) {
  const db = state.settings?.dumbbells;
  const all = sessionsOf(state, ex.id, { skipId }).filter((s) => s.t <= now);
  if (!all.length) return null;
  const last = all[all.length - 1];
  const top = topSet(last.sets);
  const W = top.w;
  const topSets = last.sets.filter((s) => s.w === W);

  // Kolik pracovních sérií, určuje nastavení cviku. Když jich minule bylo víc, zůstanou ty nejtěžší.
  const n = ex.sets || 2;
  const keep = last.sets.map((s, i) => [s, i]).sort((a, b) => b[0].w - a[0].w || a[1] - b[1]).slice(0, n).sort((a, b) => a[1] - b[1]);
  const plan = keep.map(([s]) => ({ w: s.w, r: Math.floor(ownReps(s)) || 1 }));
  while (plan.length < n) plan.push({ ...plan[plan.length - 1] });

  const out = (kind, why, sets) => ({ kind, why, sets, last, top: { w: W, r: ownReps(top) } });
  const same = () => plan.map((s) => ({ ...s }));

  // 1) Delší pauza celé partie, nebo cvik déle než půl roku nedělaný
  const exGap = daysBetween(last.t, now);
  const gap = groupBreak(state, ex, last.t, now, skipId);
  if (!last.baseline && (gap >= 21 || exGap > 180)) {
    const cut = gap >= 84 || (gap >= 21 && exGap > 180) ? 0.85 : gap >= 42 || exGap > 180 ? 0.9 : 0.95;
    const bw = ex.load === 'body' ? bodyweightAt(state, now) : 0;
    const sets = plan.map((s) => {
      const r = Math.max(s.r, ex.repMin);
      // Ubírá se z odhadu maxima, aby z těžkého pokusu na 1 nevznikla stejně těžká série na 4.
      const max = e1rm(loadOf(state, ex, s.w, last.t), s.r);
      return { w: lowerTo(ex, s.w, Math.max(0, max * cut / (r <= 1 ? 1 : 1 + r / 30) - bw), db), r };
    });
    return out('down', gap >= 21 ? `Po ${gap} dnech bez zápisu téhle partie začni lehčeji.` : `Tenhle cvik jsi nedělal ${exGap} dní, začni lehčeji.`, sets);
  }

  // 2) Dvakrát po sobě slabší výkon. Dny s nízkou energií se nepočítají.
  // Po ručně zadané výchozí váze nebo delší pauze se počítá znovu.
  const from = all.map((s, i) => !!s.baseline || (i > 0 && daysBetween(all[i - 1].t, s.t) >= 21)).lastIndexOf(true);
  const fair = all.slice(Math.max(0, from)).filter((s) => s.energy !== 1);
  if (!last.baseline && fair.length >= 3 && fair[fair.length - 1] === last) {
    const [a, b, c] = fair.slice(-3).map((s) => strength(state, ex, s));
    const recent = daysBetween(fair[fair.length - 3].t, last.t) <= 60;
    if (recent && c < b * 0.985 && b < a * 0.985) {
      const sets = plan.map((s) => {
        const bw = ex.load === 'body' ? bodyweightAt(state, now) : 0;
        return { w: lowerTo(ex, s.w, Math.max(0, (s.w + bw) * 0.9 - bw), db), r: clamp(s.r + 1, ex.repMin, ex.repMax) };
      });
      return out('down', 'Dvakrát po sobě ti to šlo hůř. Uber a znovu se rozjeď.', sets);
    }
  }

  // 3) Minule málo energie: zopakuj
  if (last.energy === 1) return out('same', 'Minule jsi měl málo energie. Zopakuj stejnou váhu.', same());

  // 4) Dlouho nedělaný cvik
  if (exGap > 42) return out('same', `Tenhle cvik jsi nedělal ${exGap} ${plural(exGap, 'den', 'dny', 'dní')}. Nejdřív potvrď minulou váhu.`, same());

  // 5) Nejlepší těžká série dosáhla hranice cviku: přidej váhu, ne opakování.
  // Ostatní těžké série nesmí spadnout pod spodní počet.
  const need = ex.repMax;
  if (ownReps(top) >= need && topSets.every((s) => ownReps(s) >= Math.min(ex.repMin, need))) {
    const up = nextWeight(ex, W, db);
    const bw = ex.load === 'body' ? bodyweightAt(state, now) : 0;
    // Po velkém skoku (40 → 45 kg) čekej poctivě míň opakování.
    const low = W + bw > 0 ? Math.min(ex.repMin, Math.max(3, ex.repMin - 3)) : ex.repMin;
    const pred = (r) => clamp(Math.floor(30 * (e1rm(W + bw, r) / (up + bw) - 1)), low, need);
    const diff = up - W;
    const sets = plan.map((s) => (s.w === W ? { w: up, r: pred(s.r) }
      : { w: ex.load === 'db' ? nextWeight(ex, s.w, db) : round(s.w + diff), r: s.r }));
    const got = Math.floor(ownReps(top));
    return out('up', `Minule ${got} opakování, hranice je ${need}. Přidej ${fmt(diff)} kg.`, sets);
  }

  // 6) Jinak stejná váha a jedno opakování navíc
  const sets = same();
  const i = sets.findIndex((s) => s.w === W && s.r < need);
  if (i >= 0) sets[i].r += 1;
  const what = i > 0 ? `Stejná váha, v ${i + 1}. sérii přidej opakování.` : 'Stejná váha, zkus o opakování víc.';
  return out('reps', `${what} Váhu přidáš od ${need} opakování.`, sets);
}

// ---------- nový trénink ----------
const moveOf = (ex) => MOVES[ex.id] || GROUP_MOVES[ex.group]?.[ex.repMax <= 8 ? 0 : 1];
/** Cviky, které jel v posledních 90 dnech. Ostatní se berou jako nové. */
export function knownIds(state, now = Date.now()) {
  const ids = new Set();
  for (const w of state.workouts) if (w.start > now - 90 * DAY) for (const it of w.items) ids.add(it.ex);
  for (const [id, b] of Object.entries(state.baselines || {})) if (b.t > now - 90 * DAY) ids.add(id);
  return ids;
}
const slotPool = (state, type, i, used) => state.exercises.filter((e) => !e.archived && !used.includes(e.id) && SLOTS[type][i].includes(moveOf(e)));

/**
 * Poskládá trénink podle kostry dne. mode: known = co jezdí, mix = dva nové cviky, new = hlavně nové.
 * avoid = cviky z předchozího návrhu, aby další vypadal jinak.
 */
export function buildWorkout(state, type, mode, { now = Date.now(), rnd = Math.random, avoid = [] } = {}) {
  const known = knownIds(state, now);
  const last = state.workouts.filter((w) => w.type === type).pop()?.items.map((i) => i.ex) || [];
  const slots = SLOTS[type].map((_, i) => i);
  // V mixu zůstává první, nejtěžší cvik známý.
  const canNew = slots.slice(1).filter((i) => slotPool(state, type, i, []).some((e) => !known.has(e.id)));
  const fresh = mode === 'new' ? slots : mode === 'known' ? [] : canNew.map((i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((x) => x[1]);
  const ids = []; const moves = [];
  for (const i of slots) {
    const pool = slotPool(state, type, i, ids);
    const want = pool.filter((e) => known.has(e.id) !== fresh.includes(i));
    const from = want.length ? want : pool;
    if (!from.length) continue;
    const weigh = (e) => (moves.includes(moveOf(e)) ? 0.35 : 1) * (last.includes(e.id) ? 0.5 : 1) * (avoid.includes(e.id) ? 0.05 : 1);
    let x = rnd() * from.reduce((s, e) => s + weigh(e), 0);
    const ex = from.find((e) => (x -= weigh(e)) < 0) || from[from.length - 1];
    ids.push(ex.id); moves.push(moveOf(ex));
  }
  return ids;
}
/** Další cvik na stejné místo v tréninku, postupně dokola. */
export function nextFor(state, type, ids, n) {
  const move = moveOf(state.exercises.find((e) => e.id === ids[n]));
  const slot = SLOTS[type].findIndex((s, i) => i >= n && s.includes(move));
  const pool = slotPool(state, type, slot, ids.filter((_, i) => i !== n));
  return pool[(pool.findIndex((e) => e.id === ids[n]) + 1) % pool.length].id;
}

export const heaviest = (sets) => sets.reduce((a, b) => (b.w > a.w ? b : a));

/** Kotouče na jednu stranu osy. */
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
export function platesFor(total, bar = 20) {
  let side = (total - bar) / 2;
  if (side < 0) return null;
  const out = [];
  for (const p of PLATES) while (side >= p - 0.001) { out.push(p); side = round(side - p); }
  return { plates: out, rest: round(side) };
}

export function volume(state, w) {
  let v = 0;
  for (const it of w.items) {
    const ex = state.exercises.find((e) => e.id === it.ex);
    for (const s of it.sets) if (ex) v += loadOf(state, ex, s.w, w.start) * (s.r || 0) * (ex.load === 'db' ? 2 : 1);
  }
  return Math.round(v);
}

/** Nové rekordy v tréninku oproti všemu před ním. */
export function newRecords(state, w) {
  const out = [];
  const before = { ...state, workouts: state.workouts.filter((x) => x.id !== w.id && x.start < w.start) };
  for (const it of w.items) {
    const top = topSet(it.sets);
    const old = recordOf(before, it.ex);
    if (top && old && (top.w > old.w || (top.w === old.w && ownReps(top) > old.r))) out.push({ ex: it.ex, w: top.w, r: ownReps(top), old });
  }
  return out;
}

export const setLabel = (s) => `${fmt(s.w)} × ${fmt(s.r)}`;
export const hms = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600);
  return h ? `${h}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}` : `${Math.floor(s / 60)}:${p2(s % 60)}`;
};
export const dur = (min) => (min == null ? '' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim());
