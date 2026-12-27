// Ukládání do telefonu. Hlavní kopie je v IndexedDB, druhá v localStorage,
// protože iOS umí appku zavřít dřív, než se první zápis dokončí.
import { DEFAULT_EXERCISES, DEFAULT_ROUTINES, DEFAULT_DUMBBELLS } from './exercises.js';

const KEY = 'kotouc-state';
let dbp;
function open() {
  return (dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open('kotouc', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
}
async function idb(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction('kv', mode);
    const q = fn(tx.objectStore('kv'));
    tx.oncomplete = () => ok(q.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}

export function fresh() {
  return {
    version: 2, savedAt: 0, onboarded: false,
    profile: { height: null, weight: null },
    settings: { dumbbells: [...DEFAULT_DUMBBELLS], backupAt: null },
    exercises: structuredClone(DEFAULT_EXERCISES),
    routines: structuredClone(DEFAULT_ROUTINES),
    workouts: [], baselines: {}, body: [], food: [], active: null,
  };
}
/** Verze 2: tři série byly 1 rozcvičovací + 2 pracovní a střední cviky přidávají váhu od 8 místo od 10 opakování. */
const upgrade = (e) => ({ ...e, ...(e.sets === 3 && { sets: 2 }), ...(e.repMin === 6 && e.repMax === 10 && { repMax: 8 }) });
/** Doplní chybějící části, aby šla načíst i starší záloha. */
export function normalize(s) {
  const f = fresh();
  if (!(s.version >= 2)) s = { ...s, version: 2, ...(s.exercises && { exercises: s.exercises.map(upgrade) }) };
  const out = { ...f, ...s, profile: { ...f.profile, ...s.profile }, settings: { ...f.settings, ...s.settings }, routines: { ...f.routines, ...s.routines } };
  const have = new Set(out.exercises.map((e) => e.id));
  for (const e of f.exercises) if (!have.has(e.id)) out.exercises.push(e);
  return out;
}

export async function load() {
  let a = null; let b = null;
  try { a = await idb('readonly', (s) => s.get(KEY)); } catch (e) { console.warn('IndexedDB', e); }
  try { b = JSON.parse(localStorage.getItem(KEY)); } catch (e) { console.warn('localStorage', e); }
  const best = [a, b].filter(Boolean).sort((x, y) => (y.savedAt || 0) - (x.savedAt || 0))[0];
  return best ? normalize(best) : fresh();
}

let onFail = () => {};
export const onSaveError = (fn) => { onFail = fn; };
export function save(state) {
  state.savedAt = Date.now();
  let mirror = false;
  try { localStorage.setItem(KEY, JSON.stringify(state)); mirror = true; } catch (e) {
    try { localStorage.removeItem(KEY); } catch { /* nedostupné */ }
  }
  return idb('readwrite', (s) => s.put(JSON.parse(JSON.stringify(state)), KEY)).catch((e) => { if (!mirror) onFail(e); });
}

export function mergeHistory(state, data) {
  const ids = new Set(state.exercises.map((e) => e.id));
  for (const e of data.exercises || []) if (!ids.has(e.id)) state.exercises.push(upgrade(e));
  const have = new Set(state.workouts.map((w) => w.id));
  let n = 0;
  for (const w of data.workouts || []) if (!have.has(w.id)) { state.workouts.push(w); n += 1; }
  state.workouts.sort((a, b) => a.start - b.start);
  return n;
}
/** Vrátí 'history' | 'backup', nebo vyhodí chybu se srozumitelným textem. */
export function parseFile(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error('Tenhle soubor nejde přečíst. Vyber soubor .json z téhle appky.'); }
  if (d?.app !== 'kotouc' || !['history', 'backup'].includes(d.kind)) throw new Error('Tohle není záloha ani historie z téhle appky.');
  if (d.kind === 'history' && !Array.isArray(d.workouts)) throw new Error('V souboru chybí tréninky.');
  if (d.kind === 'backup' && !Array.isArray(d.state?.workouts)) throw new Error('Záloha je neúplná.');
  return d;
}
export const backupText = (state) => JSON.stringify({ app: 'kotouc', kind: 'backup', version: 1, createdAt: new Date().toISOString(), state: { ...state, active: null } });
