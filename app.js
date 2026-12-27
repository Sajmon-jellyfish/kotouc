import { TYPES, GROUPS, LOADS, DAY_GROUPS } from './exercises.js';
import {
  dkey, fromKey, daysBetween, num, fmt, plural, ownReps, topSet, sessionsOf, recordOf, recommend, nextWeight, prevWeight,
  platesFor, heaviest, volume, newRecords, setLabel, hms, dur, e1rm, bodyweightAt, DAY,
  warmup, knownIds, buildWorkout, nextFor,
} from './logic.js';
import { load, save, onSaveError, fresh, normalize, mergeHistory, parseFile, backupText } from './store.js';
import { lineChart, shortDate } from './chart.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const WD = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
const ENERGY = { 1: 'Málo', 2: 'Normálně', 3: 'Hodně' };
const S = (n) => plural(n, 'série', 'série', 'sérií');
const TR = (n) => plural(n, 'trénink', 'tréninky', 'tréninků');

let state;
const today = new Date();
const ui = {
  tab: 'train', editSet: null, more: false, month: [today.getFullYear(), today.getMonth()], day: dkey(Date.now()),
  period: 365, metric: 'w', bodyPeriod: 90, ob: null, skipInstall: false, update: null,
};
const commit = () => save(state);
const exo = (id) => state.exercises.find((e) => e.id === id);
const ago = (t) => { const d = daysBetween(t, Date.now()); return d <= 0 ? 'dnes' : d === 1 ? 'včera' : d < 60 ? `před ${d} dny` : `před ${Math.round(d / 30)} měs.`; };
const dm = (t) => { const d = new Date(t); const y = d.getFullYear(); return `${d.getDate()}. ${d.getMonth() + 1}.${y === new Date().getFullYear() ? '' : ` ${y}`}`; };
const unit = (ex) => LOADS[ex.load].unit;

// ---------- ikony ----------
const I = {
  train: '<path d="M3 12h18M6.5 7v10M9.5 5v14M14.5 5v14M17.5 7v10"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  prog: '<path d="M4 19V5M4 19h16M7.5 15l4-5 3 3 5-7"/>',
  body: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 10a5.5 5.5 0 0 1 8 0l-2.5 2.5h-3z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

// ---------- kostra ----------
const TABS = [['train', 'Trénink'], ['cal', 'Kalendář'], ['prog', 'Pokrok'], ['body', 'Tělo']];
function render({ keep = false } = {}) {
  const y = scrollY;
  const v = $('#view');
  const install = needsInstall();
  const onboarding = !state.onboarded;
  $('#nav').hidden = install || onboarding;
  document.documentElement.dataset.type = state.active && ui.tab === 'train' ? state.active.type : '';
  if (install) v.innerHTML = viewInstall();
  else if (onboarding) v.innerHTML = viewOnboarding();
  else v.innerHTML = { train: () => (state.active ? viewWorkout() : viewHome()), cal: viewCalendar, prog: viewProgress, body: viewBody }[ui.tab]();
  $('#nav').innerHTML = TABS.map(([k, n]) => `<button data-a="tab" data-k="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${n}</span></button>`).join('');
  scrollTo(0, keep ? y : 0);
  tick(); wake();
}
function toast(t) { const el = $('#toast'); el.textContent = t; if (el.showPopover) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); }

// ---------- panely ----------
let sheetFn = null;
function sheet(fn) { sheetFn = fn; drawSheet(); const d = $('#sheet'); if (!d.open) { d.showModal(); } d.scrollTop = 0; }
function drawSheet() { $('#sheet').innerHTML = `<div class="sheet-in">${sheetFn()}</div>`; }
function closeSheet() { const d = $('#sheet'); if (d.open) d.close(); sheetFn = null; d.innerHTML = ''; }
const head = (t, sub = '') => `<header class="sheet-h"><div><h2 id="sheet-title">${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="ib" data-a="close" aria-label="Zavřít">${icon('x')}</button></header>`;
function ask(title, text, yes, fn, danger = true) {
  ask.fn = fn;
  sheet(() => `${head(title)}<p class="lead">${text}</p><div class="stack"><button class="btn ${danger ? 'danger' : 'main'}" data-a="askYes">${yes}</button><button class="btn" data-a="close">Nechat být</button></div>`);
}

// ---------- instalace ----------
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const needsInstall = () => isIOS() && !standalone() && !ui.skipInstall && !state.onboarded;
const viewInstall = () => `<section class="ob"><div class="disc big" style="--c:var(--push)"></div><h1>Nejdřív si mě přidej na plochu</h1>
<p class="lead">Z plochy funguju přes celou obrazovku a bez internetu. Data z prohlížeče se na plochu nepřenesou, proto začni až tam.</p>
<ol class="steps"><li>V Safari klepni na <b>Sdílet</b>. Když ho nevidíš, je pod tlačítkem se třemi tečkami.</li><li>Vyber <b>Přidat na plochu</b>.</li><li>Volbu otevírat jako webovou aplikaci nech zapnutou a klepni na <b>Přidat</b>.</li><li>Otevři Kotouč z plochy.</li></ol>
<button class="link" data-a="skipInstall">Pokračovat v prohlížeči</button></section>`;

// ---------- první spuštění ----------
const OB_DAYS = [['push'], ['pull'], ['legs'], ['upper', 'lower']];
function obDays() {
  const seen = new Set();
  return OB_DAYS.map((types) => {
    const ids = [...new Set(types.flatMap((t) => state.routines[t]))].filter((id) => !seen.has(id));
    ids.forEach((id) => seen.add(id));
    return { types, ids };
  });
}
function viewOnboarding() {
  const ob = (ui.ob ??= { step: 0, touched: {} });
  const total = OB_DAYS.length + 2;
  const bar = `<div class="obbar" role="progressbar" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${ob.step + 1}" aria-label="Krok ${ob.step + 1} z ${total}">${Array.from({ length: total }, (_, i) => `<i class="${i <= ob.step ? 'on' : ''}"></i>`).join('')}</div>`;
  if (ob.step === 0) {
    const n = state.workouts.length;
    return `<section class="ob">${bar}<div class="disc big" style="--c:var(--push)"></div><h1>Máš starší tréninky?</h1>
    <p class="lead">${n ? `Načteno ${n} ${TR(n)}. Podle nich ti předvyplním váhy.` : 'Nahraj soubor s historií nebo zálohu a váhy ti předvyplním. Jde to i později v nastavení.'}</p>
    <div class="stack">${n ? '<button class="btn main" data-a="obNext">Pokračovat</button>' : `<label class="btn main">Nahrát soubor<input type="file" accept=".json,application/json" data-i="file" class="vh"></label><button class="btn" data-a="obNext">Začít bez historie</button>`}</div></section>`;
  }
  if (ob.step === 1) {
    return `<section class="ob">${bar}<h1>Kolik měříš a vážíš?</h1><p class="lead">Váha pomáhá hlavně u dipů a shybů, kde zvedáš i sám sebe.</p>
    <div class="fields two"><label>Výška (cm)<input inputmode="decimal" data-i="obHeight" value="${fmt(state.profile.height)}" placeholder="180"></label>
    <label>Váha (kg)<input inputmode="decimal" data-i="obWeight" value="${fmt(state.profile.weight)}" placeholder="80"></label></div>
    <div class="stack"><button class="btn main" data-a="obNext">Pokračovat</button><button class="link" data-a="obBack">Zpět</button></div></section>`;
  }
  const day = obDays()[ob.step - 2];
  const last = ob.step === total - 1;
  const title = day.types.map((t) => TYPES[t]).join(' a ');
  return `<section class="ob">${bar}<h1>${title}: kolik teď zvedáš?</h1>
  <p class="lead">Zadej běžnou pracovní sérii, rozcvičovací nepočítej. ${state.workouts.length ? 'Co nezměníš, vezmu z historie.' : 'Prázdné cviky doplníš, až na ně přijde řada.'}</p>
  <div class="obrows">${day.ids.map((id) => {
    const ex = exo(id); const v = ob.touched[id] || obDefault(ex);
    return `<div class="obrow"><div class="obname"><b>${esc(ex.name)}</b><small>${v.hint || unit(ex)}</small><button class="ib sm" data-a="obRemove" data-id="${id}" aria-label="Odebrat ${esc(ex.name)}">${icon('x')}</button></div>
    <div class="fields three"><label>Váha<input inputmode="decimal" data-i="obSet" data-id="${id}" data-f="w" value="${fmt(v.w)}" placeholder="kg"></label>
    <label>Opakování<input inputmode="decimal" data-i="obSet" data-id="${id}" data-f="r" value="${fmt(v.r)}"></label>
    <label>Série<input inputmode="numeric" data-i="obSet" data-id="${id}" data-f="sets" value="${fmt(v.sets)}"></label></div></div>`;
  }).join('')}</div>
  <button class="btn" data-a="obAdd" data-t="${day.types[0]}">${icon('plus')}Přidat cvik</button>
  <div class="stack sticky"><button class="btn main" data-a="obNext">${last ? 'Hotovo, jdeme cvičit' : 'Pokračovat'}</button><button class="link" data-a="obBack">Zpět</button></div></section>`;
}
function obDefault(ex) {
  const l = sessionsOf(state, ex.id).pop();
  if (!l) return { w: null, r: null, sets: ex.sets };
  const t = topSet(l.sets);
  return { w: t.w, r: ownReps(t), sets: ex.sets, hint: `${unit(ex)}, naposledy ${dm(l.t)}` };
}
function obSave() {
  for (const [id, v] of Object.entries(ui.ob.touched)) {
    if (v.sets >= 1) exo(id).sets = Math.min(10, Math.round(v.sets));
    if (v.w != null && v.r > 0) state.baselines[id] = { w: v.w, r: v.r, sets: exo(id).sets, t: Date.now() };
  }
}

// ---------- domů ----------
const lastOf = (type) => state.workouts.filter((w) => w.type === type).pop();
function backupDue() {
  const own = state.workouts.filter((w) => !w.imported && (w.savedAt || w.start) > (state.settings.backupAt || 0)).length;
  if (!own) return false;
  const first = state.settings.backupAt || state.workouts.find((w) => !w.imported).start;
  return own >= 5 || daysBetween(first, Date.now()) >= 14;
}
function viewHome() {
  const last = state.workouts[state.workouts.length - 1];
  return `<header class="top"><h1>Co dnes cvičíš?</h1><button class="ib" data-a="settings" aria-label="Nastavení">${icon('gear')}</button></header>
  ${ui.update ? '<button class="note" data-a="update"><b>Je tu nová verze appky.</b> Klepni a načte se.</button>' : ''}
  ${backupDue() ? '<button class="note" data-a="backup"><b>Je čas na zálohu.</b> Klepni a ulož soubor do Souborů.</button>' : ''}
  <div class="barbell">${['push', 'pull', 'legs', 'upper', 'lower'].map((t) => {
    const l = lastOf(t);
    return `<button class="plate" data-a="choose" data-t="${t}" style="--c:var(--${t});--on:var(--on-${t})" aria-label="Vybrat trénink ${TYPES[t]}${l ? `, naposledy ${ago(l.start)}` : ''}"><span class="edge"><b>${TYPES[t]}</b></span><small>${l ? ago(l.start) : 'poprvé'}</small></button>`;
  }).join('')}</div>
  <p class="hint">Klepni na kotouč a vyber si trénink.</p>
  <button class="link" data-a="start" data-t="other">Začít prázdný trénink</button>
  ${last ? `<h2>Naposledy</h2><div class="list">${workoutRow(last)}</div>` : ''}`;
}
function workoutRow(w) {
  const names = w.items.map((i) => exo(i.ex)?.name).filter(Boolean);
  const meta = [w.dur != null ? dur(w.dur) : '', w.rating ? `${fmt(w.rating)}/10` : ''].filter(Boolean).join(', ');
  return `<button class="row" data-a="detail" data-id="${w.id}"><span class="disc" style="--c:var(--${w.type})"></span><span class="grow"><b>${TYPES[w.type]}</b> <span class="mut">${dm(w.start)}</span><small>${names.length ? esc(names.join(', ')) : 'Bez zapsaných cviků'}</small></span>${meta ? `<span class="mut end">${meta}</span>` : ''}</button>`;
}

// ---------- výběr tréninku ----------
const usable = (ids) => ids.filter((id) => exo(id) && !exo(id).archived);
function openChoose(t) {
  const names = (ids) => esc(ids.map((id) => exo(id).name).join(', '));
  const classic = usable(state.routines[t]); const l = lastOf(t); const last = l ? usable(l.items.map((i) => i.ex)) : [];
  const row = (a, title, sub) => `<button class="row wrap" data-a="${a}" data-t="${t}"><span class="disc" style="--c:var(--${t})"></span><span class="grow"><b>${title}</b><small>${sub}</small></span></button>`;
  sheet(() => `${head(TYPES[t], 'Jaký trénink dnes pojedeš?')}<div class="list">
  ${row('start', 'Klasický', names(classic) || 'Zatím bez cviků')}
  ${last.length && last.join() !== classic.join() ? row('startLast', `Jako naposledy, ${ago(l.start)}`, names(last)) : ''}
  ${row('build', 'Nový', 'Poskládám ti ho z různých cviků tak, aby na sebe navazovaly a nic nechybělo.')}</div>`);
}
const MODES = [['known', 'Moje cviky'], ['mix', 'Pár nových'], ['new', 'Hlavně nové']];
function openBuild(t, mode = 'mix', avoid = []) {
  ui.build = { t, mode, ids: buildWorkout(state, t, mode, { avoid }) };
  const known = knownIds(state);
  sheet(() => {
    const { ids } = ui.build;
    return `${head(`Nový ${TYPES[t]}`, 'Nové jsou cviky, které jsi aspoň 3 měsíce nejel')}
    ${seg('buildMode', mode, MODES)}
    <ul class="plain edit">${ids.map((id, i) => { const ex = exo(id); const s = sessionsOf(state, id).pop(); const top = s && topSet(s.sets); return `<li><b>${esc(ex.name)}<small>${[GROUPS[ex.group], known.has(id) ? '' : 'nový', top ? `naposledy ${setLabel({ w: top.w, r: ownReps(top) })}` : ''].filter(Boolean).join(', ')}</small></b><span><button class="btn small" data-a="buildSwap" data-n="${i}" aria-label="Vyměnit ${esc(ex.name)}">Vyměnit</button></span></li>`; }).join('')}</ul>
    <div class="stack"><button class="btn main xl" data-a="buildStart">Začít trénink</button><button class="btn" data-a="buildAgain">Poskládat jinak</button><button class="link" data-a="choose" data-t="${t}">Zpět na výběr</button></div>`;
  });
}

// ---------- trénink ----------
function makeItem(id, t = Date.now()) {
  const ex = exo(id);
  const rec = recommend(state, ex, t, state.active?.id);
  const sets = rec ? rec.sets.map((s) => ({ w: s.w, r: s.r })) : Array.from({ length: ex.sets || 2 }, () => ({ w: ex.load === 'body' ? 0 : null, r: ex.repMin }));
  return { ex: id, sets, plan: rec ? { kind: rec.kind, why: rec.why, w: heaviest(rec.sets).w, r: heaviest(rec.sets).r, lastW: rec.top.w, lastR: rec.top.r, lastT: rec.last.t, base: !!rec.last.baseline } : null };
}
function startWorkout(type, day, ids = state.routines[type]) {
  const back = day && day !== dkey(Date.now());
  const start = back ? fromKey(day) : Date.now();
  state.active = { id: uid(), type, start, back: !!back, items: [], open: 0 };
  state.active.items = usable(ids).map((id) => makeItem(id, start));
  ui.tab = 'train'; ui.editSet = null; ui.more = false; commit(); render();
}
const curSet = (i) => {
  const it = state.active.items[i];
  if (ui.editSet && ui.editSet[0] === i && it.sets[ui.editSet[1]]) return ui.editSet[1];
  return it.sets.findIndex((s) => !s.done);
};
const doneN = (it) => it.sets.filter((s) => s.done).length;
function viewWorkout() {
  const a = state.active; const all = a.items.length > 0 && a.items.every((it) => it.sets.every((s) => s.done));
  const live = !a.back && !a.editing;
  return `<header class="wk"><div><h1>${TYPES[a.type]}</h1><span class="mut" ${live ? 'id="timer"' : ''}>${live ? '' : shortDate(a.start)}</span></div><button class="btn small ${all ? 'main' : ''}" data-a="finish">${a.editing ? 'Uložit' : 'Ukončit'}</button></header>
  <div class="items">${a.items.map((it, i) => (i === a.open ? itemOpen(it, i) : itemClosed(it, i))).join('')}</div>
  ${a.items.length ? '' : '<p class="empty">Zatím tu nic není. Přidej první cvik.</p>'}
  <button class="btn" data-a="addEx">${icon('plus')}Přidat cvik</button>
  ${all ? `<button class="btn main" data-a="finish">${a.editing ? 'Uložit změny' : 'Ukončit trénink'}</button>` : ''}
  <button class="link danger" data-a="discard">${a.editing ? 'Zahodit změny' : 'Zahodit trénink'}</button>`;
}
function itemClosed(it, i) {
  const ex = exo(it.ex); const n = doneN(it); const all = n === it.sets.length && n > 0;
  const top = topSet(it.sets.filter((s) => s.done));
  const sub = n ? `${n} z ${it.sets.length} ${S(it.sets.length)}${top ? `, nejvíc ${setLabel(top)}` : ''}` : it.plan ? `${it.sets.length} ${S(it.sets.length)}, cíl ${fmt(it.plan.w)} kg × ${fmt(it.plan.r)}` : `${it.sets.length} ${S(it.sets.length)}, zatím bez váhy`;
  return `<button class="item ${all ? 'isdone' : ''}" data-a="open" data-n="${i}"><span class="tickbox">${all ? icon('check') : n || ''}</span><span class="grow"><b>${esc(ex.name)}</b><small>${sub}</small></span></button>`;
}
function plateArt(ex, w) {
  if (ex.load !== 'bar' || w == null) return '';
  const p = platesFor(w); if (!p || !p.plates.length) return '';
  const cls = { 25: 'push', 20: 'pull', 15: 'legs', 10: 'upper', 5: 'lower', 2.5: 'lower', 1.25: 'lower' };
  return `<div class="load"><span class="stackart" aria-hidden="true">${p.plates.map((x) => `<i style="--c:var(--${cls[x]});height:${{ 25: 34, 20: 34, 15: 30, 10: 26, 5: 20, 2.5: 16, 1.25: 13 }[x]}px;width:${x >= 10 ? 9 : 6}px"></i>`).join('')}</span><span>Na každou stranu ${p.plates.map(fmt).join(' + ')}${p.rest ? `, chybí ${fmt(p.rest)}` : ''}</span></div>`;
}
/** Připomínka rozcvičovací série. Není to série tréninku, nikam se nezapisuje. */
function warmRow(ex, w) {
  const s = warmup(ex, w, state.settings.dumbbells);
  const text = s ? setLabel(s) : ex.load === 'body' && w > 0 ? 'S vlastní váhou' : 'Lehce';
  return `<div class="set warm"><span class="tickbox">R</span><span class="grow"><b>${text}</b><small>rozcvička, nezapisuje se</small></span></div>`;
}
function itemOpen(it, i) {
  const ex = exo(it.ex); const c = curSet(i); const s = it.sets[c]; const p = it.plan;
  const bw = ex.load === 'body' ? bodyweightAt(state, state.active.start) : 0;
  const compare = p ? `<div class="cmp"><div><small>${p.base ? 'Zadáno' : 'Minule'} ${dm(p.lastT)}</small><b>${fmt(p.lastW)} × ${fmt(p.lastR)}</b></div><div class="now ${p.kind}"><small>Dnes</small><b>${fmt(p.w)} × ${fmt(p.r)}</b></div></div><p class="why">${p.why}</p>`
    : state.active.editing ? '' : '<p class="why">Tenhle cvik ještě neznám. Zadej váhu a příště ti poradím.</p>';
  const rows = it.sets.map((x, j) => {
    if (j === c) return panel(ex, x, i, j, bw);
    const tag = [x.help ? `z toho ${fmt(x.help)} s pomocí` : '', x.x ? 's pomocí' : '', x.drop ? 'dropset' : ''].filter(Boolean).join(', ');
    return `<button class="set ${x.done ? 'done' : ''}" data-a="editSet" data-n="${i}" data-j="${j}"><span class="tickbox">${x.done ? icon('check') : j + 1}</span><span class="grow"><b>${x.w == null ? '?' : fmt(x.w)} × ${fmt(x.r)}</b>${tag ? `<small>${tag}</small>` : ''}</span><span class="mut">${x.done ? 'upravit' : ''}</span></button>`;
  }).join('');
  return `<section class="card"><header><h2>${esc(ex.name)}</h2><button class="ib" data-a="exMenu" data-n="${i}" aria-label="Možnosti cviku">${icon('dots')}</button></header>
  ${compare}${plateArt(ex, s?.w ?? it.sets[0]?.w)}${it.note ? `<p class="why"><b>Poznámka:</b> ${esc(it.note)}</p>` : ''}
  <div class="sets">${state.active.editing ? '' : warmRow(ex, it.sets[0]?.w)}${rows}</div>
  <button class="link" data-a="addSet" data-n="${i}">Přidat sérii</button></section>`;
}
function panel(ex, s, i, j, bw) {
  return `<div class="panel" data-n="${i}" data-j="${j}"><p class="ptitle">Pracovní série ${j + 1}${bw && s.w != null ? `<span class="mut">s tělem ${fmt(bw + s.w)} kg</span>` : ''}</p>
  <div class="steppers">${stepper('w', s.w, unit(ex), 'Váha')}${stepper('r', s.r, 'opakování', 'Opakování')}</div>
  <button class="btn main xl" data-a="doneSet">${icon('check')}${s.done ? 'Uložit sérii' : 'Hotovo'}</button>
  ${ui.more ? `<div class="morebox"><div class="line"><span>Opakování s pomocí</span>${mini('help', s.help || 0)}</div><label class="line"><span>Dropset <small>zapiš váhu a opakování před prvním shozením</small></span><input type="checkbox" class="sw" data-i="drop" ${s.drop ? 'checked' : ''}></label><button class="link danger" data-a="delSet">Smazat sérii</button></div>`
    : '<button class="link" data-a="more">S pomocí nebo dropset</button>'}</div>`;
}
const stepper = (f, v, label, name) => `<div class="stepper"><button data-a="step" data-f="${f}" data-d="-1" aria-label="${name} méně">${icon('minus')}</button><label><input inputmode="decimal" data-i="setVal" data-f="${f}" value="${fmt(v)}" placeholder="?" aria-label="${name}"><small>${label}</small></label><button data-a="step" data-f="${f}" data-d="1" aria-label="${name} více">${icon('plus')}</button></div>`;
const mini = (f, v) => `<span class="mini"><button data-a="step" data-f="${f}" data-d="-1" aria-label="Méně">${icon('minus')}</button><b>${fmt(v)}</b><button data-a="step" data-f="${f}" data-d="1" aria-label="Více">${icon('plus')}</button></span>`;
function target(el) { const p = el.closest('.panel'); const it = state.active.items[+p.dataset.n]; return { it, i: +p.dataset.n, j: +p.dataset.j, s: it.sets[+p.dataset.j], ex: exo(it.ex) }; }
function setWeight(it, j, w) {
  const old = it.sets[j].w;
  it.sets.forEach((x, k) => { if (k === j || (k > j && !x.done && x.w === old)) x.w = w; });
}
/** Při psaní přepíše jen okolní texty, políčko zůstane na místě. */
function patchSets(el) {
  const { it, s, ex } = target(el); const card = el.closest('.card');
  const warm = $('.warm', card); if (warm) warm.outerHTML = warmRow(ex, it.sets[0]?.w);
  card.querySelectorAll('.set[data-j]').forEach((r) => { const x = it.sets[+r.dataset.j]; $('b', r).textContent = `${x.w == null ? '?' : fmt(x.w)} × ${fmt(x.r)}`; });
  const art = plateArt(ex, s.w); const old = $('.load', card);
  if (old) { if (art) old.outerHTML = art; } else if (art) $('.sets', card).insertAdjacentHTML('beforebegin', art);
  const sum = $('.ptitle .mut', card); if (sum) sum.textContent = s.w == null ? '' : `s tělem ${fmt(bodyweightAt(state, state.active.start) + s.w)} kg`;
}
function tick() { const el = $('#timer'); if (el && state.active) el.textContent = hms(Date.now() - state.active.start); }

// ---------- ukončení ----------
function openFinish() {
  const a = state.active; const sets = a.items.flatMap((i) => i.sets); const done = sets.filter((s) => s.done);
  if (!done.length) { ask(a.editing ? 'Nic nezbylo' : 'Zatím nemáš žádnou sérii', a.editing ? 'V tréninku není žádná potvrzená série.' : 'Potvrď aspoň jednu sérii, nebo trénink zahoď.', a.editing ? 'Zahodit změny' : 'Zahodit trénink', () => { state.active = null; commit(); render(); }); return; }
  const lastT = Math.max(0, ...done.map((s) => s.t || 0)); const now = Date.now();
  // Když na ukončení zapomene, počítá se čas do poslední série.
  const late = !a.back && !a.editing && lastT && now - lastT > 20 * 60000;
  const end = late ? lastT : now;
  ui.fin ??= { rating: a.rating ?? null, energy: a.energy ?? null, note: a.note ?? '', dur: a.editing || a.back ? a.dur ?? null : Math.max(1, Math.round((end - a.start) / 60000)), late, routine: false };
  const f = ui.fin;
  const ids = a.items.filter((i) => doneN(i)).map((i) => i.ex); const diff = !a.editing && a.type !== 'other' && ids.join() !== state.routines[a.type].join();
  sheet(() => `${head('Jaký to bylo?', `${done.length} ${S(done.length)}${sets.length > done.length ? `. ${sets.length - done.length} nepotvrzených se neuloží` : ''}`)}
  <fieldset><legend>Celkový pocit</legend><div class="ten">${Array.from({ length: 10 }, (_, i) => `<button data-a="rate" data-v="${i + 1}" aria-pressed="${f.rating != null && Math.round(f.rating) === i + 1}">${i + 1}</button>`).join('')}</div><div class="ends"><span>nic moc</span><span>skvělý</span></div></fieldset>
  <fieldset><legend>Energie</legend><div class="seg">${[1, 2, 3].map((v) => `<button data-a="energy" data-v="${v}" aria-pressed="${f.energy === v}">${ENERGY[v]}</button>`).join('')}</div></fieldset>
  <label class="fl">Poznámka<textarea data-i="finNote" rows="2" placeholder="Co šlo dobře, co bolelo">${esc(f.note)}</textarea></label>
  <label class="fl">Délka v minutách<input inputmode="numeric" data-i="finDur" value="${fmt(f.dur)}">${f.late ? '<small>Počítám do poslední potvrzené série.</small>' : ''}</label>
  ${diff ? `<label class="line"><span>Uložit jako můj klasický ${TYPES[a.type]}</span><input type="checkbox" class="sw" data-i="finRoutine" ${f.routine ? 'checked' : ''}></label>` : ''}
  <div class="stack"><button class="btn main xl" data-a="saveWorkout">Uložit trénink</button></div>`);
}
/** Osa, na kterou se po uložení tréninku nasunou kotouče v barvě dne. */
const liftArt = (type) => `<div class="lift" aria-hidden="true" style="--c:var(--${type})">${[-1, 1].map((d) => `<span style="--d:${d}">${(d < 0 ? [2, 1, 0] : [0, 1, 2]).map((n) => `<i style="--n:${n}"></i>`).join('')}</span>`).join('')}</div>`;
function saveWorkout() {
  const a = state.active; const f = ui.fin;
  const w = {
    id: a.id, type: a.type, start: a.start, end: a.back || a.editing ? a.end ?? null : a.start + (f.dur || 0) * 60000, dur: f.dur,
    rating: f.rating, energy: f.energy, note: f.note.trim(), savedAt: Date.now(),
    items: a.items.map((it) => ({ ex: it.ex, ...(it.note && { note: it.note }), sets: it.sets.filter((s) => s.done).map(({ w: kg, r, help, drop, x }) => ({ w: kg, r, ...(help && { help }), ...(drop && { drop }), ...(x && { x }) })) })).filter((it) => it.sets.length),
  };
  state.workouts = state.workouts.filter((x) => x.id !== w.id).concat(w).sort((x, y) => x.start - y.start);
  if (f.routine) state.routines[a.type] = w.items.map((i) => i.ex);
  const edited = a.editing; state.active = null; ui.fin = null; ui.editSet = null; commit();
  if (edited) { closeSheet(); ui.tab = 'cal'; render(); toast('Změny uložené'); return; }
  render();
  const rec = newRecords(state, w); const n = w.items.reduce((x, i) => x + i.sets.length, 0);
  sheet(() => `${head(`${TYPES[w.type]} je uložený`)}${liftArt(w.type)}
  <dl class="sum">${w.dur ? `<div><dt>Délka</dt><dd>${dur(w.dur)}</dd></div>` : ''}<div><dt>Série</dt><dd>${n}</dd></div><div><dt>Zvednuto</dt><dd>${(volume(state, w) / 1000).toFixed(1).replace('.', ',')} t</dd></div></dl>
  ${rec.length ? `<h3>${rec.length === 1 ? 'Nový rekord' : `Nové rekordy: ${rec.length}`}</h3><ul class="plain recs" style="--act:var(--${w.type})">${rec.map((r) => `<li><b>${esc(exo(r.ex).name)}</b><span>${fmt(r.w)} × ${fmt(r.r)}<small>dřív ${fmt(r.old.w)} × ${fmt(r.old.r)}</small></span></li>`).join('')}</ul>` : ''}
  <div class="stack">${backupDue() ? '<button class="btn" data-a="backup">Uložit zálohu</button>' : ''}<button class="btn main" data-a="close">Hotovo</button></div>`);
}

// ---------- výběr cviku ----------
function openPicker(type, title, fn, exclude = []) {
  const count = {}; const since = Date.now() - 400 * DAY;
  for (const w of state.workouts) if (w.start > since) for (const it of w.items) count[it.ex] = (count[it.ex] || 0) + 1;
  openPicker.ctx = { type, fn, exclude: new Set(exclude), count };
  sheet(() => `${head(title)}<input class="search" type="search" data-i="search" placeholder="Hledat cvik" aria-label="Hledat cvik" autocomplete="off"><div id="picks">${picks('')}</div>`);
}
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function picks(q) {
  const { type, exclude, count } = openPicker.ctx; const groups = DAY_GROUPS[type];
  const list = state.exercises.filter((e) => !e.archived && !exclude.has(e.id) && fold(`${e.name} ${GROUPS[e.group]}`).includes(fold(q)))
    .sort((a, b) => groups.includes(b.group) - groups.includes(a.group) || (count[b.id] || 0) - (count[a.id] || 0) || a.name.localeCompare(b.name, 'cs'));
  return `<div class="list">${list.map((e) => { const l = sessionsOf(state, e.id).pop(); const t = l && topSet(l.sets); return `<button class="row" data-a="pick" data-id="${e.id}"><span class="grow"><b>${esc(e.name)}</b><small>${GROUPS[e.group]}</small></span>${t ? `<span class="mut end">${setLabel({ w: t.w, r: ownReps(t) })}</span>` : ''}</button>`; }).join('')}</div>
  <button class="btn" data-a="newEx" data-name="${esc(q)}">${icon('plus')}${q ? `Vytvořit „${esc(q)}“` : 'Vytvořit vlastní cvik'}</button>`;
}
const RANGES = [[4, 6, 'Komplexní'], [6, 8, 'Střední'], [8, 12, 'Izolovaný']];
function openExForm(ex, after) {
  const isNew = !ex; const d = ex ? { ...ex } : { id: `u-${uid()}`, name: openExForm.preset || '', group: DAY_GROUPS[openPicker.ctx?.type || 'other'][0], load: 'mach', repMin: 8, repMax: 12, step: 2.5, sets: 2 };
  openExForm.ctx = { d, isNew, after };
  sheet(() => `${head(isNew ? 'Nový cvik' : 'Nastavení cviku')}
  <label class="fl">Název<input data-i="exf" data-f="name" value="${esc(d.name)}" autocomplete="off"></label>
  <label class="fl">Partie<select data-i="exf" data-f="group">${Object.entries(GROUPS).map(([k, n]) => `<option value="${k}" ${d.group === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="fl">Co zvedáš<select data-i="exf" data-f="load">${Object.entries(LOADS).map(([k, n]) => `<option value="${k}" ${d.load === k ? 'selected' : ''}>${n.name} (${n.unit})</option>`).join('')}</select></label>
  <fieldset><legend>Kolik opakování</legend><div class="seg">${RANGES.map(([a, b, n]) => `<button data-a="exRange" data-lo="${a}" data-hi="${b}" aria-pressed="${d.repMin === a && d.repMax === b}">${n}<small>${a} až ${b}</small></button>`).join('')}</div></fieldset>
  <label class="fl">Přidat váhu od kolika opakování<input inputmode="numeric" data-i="exf" data-f="repMax" value="${d.repMax}"></label>
  <div class="fields two"><label>Přidávat po (kg)<input inputmode="decimal" data-i="exf" data-f="step" value="${fmt(d.step)}" ${d.load === 'db' ? 'disabled' : ''}></label><label>Pracovní série<input inputmode="numeric" data-i="exf" data-f="sets" value="${d.sets}"></label></div>
  ${d.load === 'db' ? '<p class="why">Jednoručky přidávám podle seznamu v nastavení.</p>' : ''}
  <div class="stack"><button class="btn main" data-a="exSave">${isNew ? 'Vytvořit cvik' : 'Uložit cvik'}</button></div>`);
}

// ---------- kalendář ----------
function viewCalendar() {
  const [y, m] = ui.month; const first = new Date(y, m, 1); const pad = (first.getDay() + 6) % 7; const days = new Date(y, m + 1, 0).getDate();
  const by = {}; const list = state.workouts.filter((w) => { const d = new Date(w.start); return d.getFullYear() === y && d.getMonth() === m; });
  list.forEach((w) => (by[dkey(w.start)] ??= []).push(w));
  const mins = list.reduce((s, w) => s + (w.dur || 0), 0); const rated = list.filter((w) => w.rating); const now = dkey(Date.now());
  const cells = Array.from({ length: pad }, () => '<span></span>').concat(Array.from({ length: days }, (_, i) => {
    const k = dkey(new Date(y, m, i + 1, 12)); const ws = by[k]; const w = ws?.[0];
    return `<button class="day ${w ? 'has' : ''} ${k === now ? 'today' : ''}" data-a="day" data-k="${k}" ${k > now ? 'disabled' : ''} ${w ? `style="--c:var(--${w.type});--on:var(--on-${w.type})"` : ''} aria-label="${i + 1}. ${m + 1}.${w ? `, ${ws.map((x) => TYPES[x.type]).join(', ')}` : ''}"><i>${i + 1}</i><small>${w ? (ws.length > 1 ? `${ws.length}×` : TYPES[w.type]) : ''}</small></button>`;
  }));
  const stat = [`${list.length} ${TR(list.length)}`, mins ? dur(mins) : '', rated.length ? `pocit ${fmt(Math.round((rated.reduce((s, w) => s + w.rating, 0) / rated.length) * 10) / 10)}/10` : ''].filter(Boolean).join(', ');
  return `<header class="top cal"><button class="ib" data-a="month" data-d="-1" aria-label="Předchozí měsíc">${icon('left')}</button><h1>${MONTHS[m]} ${y}</h1><button class="ib" data-a="month" data-d="1" aria-label="Další měsíc">${icon('right')}</button></header>
  <div class="grid7 wd">${['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'].map((d) => `<span>${d}</span>`).join('')}</div><div class="grid7">${cells.join('')}</div>
  <h2>${list.length ? stat : 'Žádný trénink'}</h2>
  ${list.length ? `<div class="list">${[...list].reverse().map(workoutRow).join('')}</div>` : '<p class="empty">Zapomenutý trénink přidáš klepnutím na den.</p>'}`;
}
function openDetail(id) {
  const w = state.workouts.find((x) => x.id === id); if (!w) return;
  const d = new Date(w.start); const v = volume(state, w);
  sheet(() => `${head(TYPES[w.type], `${WD[d.getDay()]} ${shortDate(w.start)}`)}
  ${w.dur != null || w.rating || w.energy ? `<dl class="sum">${w.dur != null ? `<div><dt>Délka</dt><dd>${dur(w.dur)}</dd></div>` : ''}${w.rating ? `<div><dt>Pocit</dt><dd>${fmt(w.rating)}/10</dd></div>` : ''}${w.energy ? `<div><dt>Energie</dt><dd>${ENERGY[w.energy]}</dd></div>` : ''}${v && !w.imported ? `<div><dt>Zvednuto</dt><dd>${(v / 1000).toFixed(1).replace('.', ',')} t</dd></div>` : ''}</dl>` : ''}
  ${w.note ? `<p class="lead">${esc(w.note)}</p>` : ''}
  <ul class="plain">${w.items.map((it) => `<li><b>${esc(exo(it.ex)?.name || 'Smazaný cvik')}</b><span>${it.sets.map((s) => setLabel(s) + (s.help ? ` (${fmt(s.help)} s pomocí)` : s.x ? ' (s pomocí)' : '') + (s.drop ? ' drop' : '')).join('<br>')}</span>${it.note ? `<small class="full">${esc(it.note)}</small>` : ''}</li>`).join('') || '<li>Bez zapsaných cviků</li>'}</ul>
  ${w.imported ? `<p class="why">Ze starých poznámek, jen nejtěžší série.${w.est ? ' Typ dne je odhad podle cviků.' : ''}</p>` : ''}
  <div class="stack"><button class="btn" data-a="editWorkout" data-id="${w.id}">Upravit trénink</button><button class="link danger" data-a="delWorkout" data-id="${w.id}">Smazat trénink</button></div>`);
}

// ---------- pokrok ----------
const chartW = () => Math.min(innerWidth, 560) - 32;
const seg = (a, cur, opts) => `<div class="seg slim">${opts.map(([v, n]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${n}</button>`).join('')}</div>`;
function viewProgress() {
  const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const weeks = Array.from({ length: 12 }, (_, i) => { const a = new Date(mon); a.setDate(a.getDate() - 7 * (11 - i)); const b = new Date(a); b.setDate(b.getDate() + 7); return { a, n: state.workouts.filter((w) => w.start >= a && w.start < b).length }; });
  const max = Math.max(4, ...weeks.map((w) => w.n));
  const rated = state.workouts.filter((w) => w.rating).slice(-12);
  const ids = new Set(state.workouts.flatMap((w) => w.items.map((i) => i.ex)));
  const rows = [...ids].map(exo).filter(Boolean).map((e) => { const ss = sessionsOf(state, e.id, { baseline: false }); return { e, ss, last: ss[ss.length - 1], rec: recordOf(state, e.id) }; }).filter((r) => r.last)
    .sort((a, b) => !!a.e.archived - !!b.e.archived || b.last.t - a.last.t);
  return `<header class="top"><h1>Pokrok</h1></header>
  <h2>Tréninky za týden</h2><div class="bars" role="img" aria-label="Tréninky za posledních 12 týdnů: ${weeks.map((w) => w.n).join(', ')}">${weeks.map((w, i) => `<span><b>${w.n || ''}</b><i style="height:${(w.n / max) * 72}px"></i><small>${i % 3 === 2 || i === 0 ? `${w.a.getDate()}. ${w.a.getMonth() + 1}.` : ''}</small></span>`).join('')}</div>
  <h2>Jak ses cítil</h2>${rated.length ? `<div class="feel">${rated.map((w) => `<button data-a="detail" data-id="${w.id}" aria-label="${TYPES[w.type]} ${dm(w.start)}, pocit ${fmt(w.rating)} z 10"><i style="bottom:${((w.rating - 1) / 9) * 64}px;--c:var(--${w.type});--on:var(--on-${w.type})">${fmt(w.rating)}</i><small>${dm(w.start)}</small></button>`).join('')}</div>` : '<p class="empty">Objeví se tu hodnocení po prvním tréninku.</p>'}
  <h2>Cviky</h2>${rows.length ? `<div class="list">${rows.map(({ e, last, rec }) => `<button class="row" data-a="exDetail" data-id="${e.id}"><span class="grow"><b>${esc(e.name)}</b><small>naposledy ${dm(last.t)}: ${setLabel({ w: topSet(last.sets).w, r: ownReps(topSet(last.sets)) })}</small></span><span class="end"><b>${fmt(rec.w)} × ${fmt(rec.r)}</b><small>rekord</small></span></button>`).join('')}</div>` : '<p class="empty">Po prvním tréninku tu uvidíš každý cvik a jeho rekord.</p>'}`;
}
function openExDetail(id) {
  const ex = exo(id);
  sheet(() => {
    const all = sessionsOf(state, id, { baseline: false }); const from = ui.period ? Date.now() - ui.period * DAY : 0;
    const ss = all.filter((s) => s.t >= from); const rec = recordOf(state, id);
    const val = (s) => (ui.metric === 'w' ? topSet(s.sets).w : Math.round(Math.max(...s.sets.map((x) => { const bw = ex.load === 'body' ? bodyweightAt(state, s.t) : 0; return e1rm(x.w + bw, ownReps(x)) - bw; })) * 10) / 10);
    const pts = ss.map((s) => ({ t: s.t, v: val(s), label: ui.metric === 'w' ? `${setLabel({ w: topSet(s.sets).w, r: ownReps(topSet(s.sets)) })}` : `${fmt(val(s))} kg` }));
    const mark = pts.length ? pts.reduce((b, p, i) => (ui.metric === 'w' ? p.t === rec.t : p.v > pts[b]?.v) ? i : b, ui.metric === 'w' ? -1 : 0) : -1;
    const next = recommend(state, ex);
    return `${head(esc(ex.name), `${GROUPS[ex.group]}, ${unit(ex)}`)}
    ${next && !ex.archived ? `<div class="cmp"><div><small>Rekord ${dm(rec.t)}</small><b>${fmt(rec.w)} × ${fmt(rec.r)}</b></div><div class="now ${next.kind}"><small>Příště</small><b>${fmt(heaviest(next.sets).w)} × ${fmt(heaviest(next.sets).r)}</b></div></div><p class="why">${next.why}</p>` : ''}
    ${seg('period', ui.period, [[90, '3 měsíce'], [365, 'Rok'], [0, 'Vše']])}
    ${pts.length > 1 ? lineChart(pts, { width: chartW(), mark, markText: ui.metric === 'w' ? 'rekord' : 'maximum', label: `Vývoj cviku ${esc(ex.name)}` }) : `<p class="empty">${pts.length ? 'V tomhle období je jen jeden záznam.' : 'V tomhle období nic není.'} Zkus delší.</p>`}
    ${seg('metric', ui.metric, [['w', 'Nejtěžší série'], ['e', 'Odhad maxima na 1']])}
    <h3>Záznamy</h3><ul class="plain">${[...ss].reverse().slice(0, 40).map((s) => `<li><b>${shortDate(s.t)}</b><span>${s.sets.map((x) => setLabel({ w: x.w, r: ownReps(x) })).join(', ')}</span></li>`).join('')}</ul>
    <div class="stack"><button class="btn" data-a="exEdit" data-id="${id}">Nastavení cviku</button></div>`;
  });
}

// ---------- tělo ----------
const entry = (arr, k) => arr.find((x) => x.d === k);
function viewBody() {
  const k = ui.day; const now = dkey(Date.now()); const b = entry(state.body, k); const f = entry(state.food, k) || {};
  const d = new Date(fromKey(k)); const name = k === now ? 'Dnes' : k === dkey(Date.now() - DAY) ? 'Včera' : `${WD[d.getDay()]} ${dm(d)}`;
  const from = ui.bodyPeriod ? dkey(Date.now() - ui.bodyPeriod * DAY) : ''; const pts = state.body.filter((x) => x.d >= from).sort((x, y) => (x.d < y.d ? -1 : 1)).map((x) => ({ t: fromKey(x.d), v: x.w, label: `${fmt(x.w)} kg` }));
  const wk = state.food.filter((x) => x.d > dkey(Date.now() - 7 * DAY)); const avg = (key) => { const v = wk.filter((x) => x[key] != null); return v.length ? Math.round(v.reduce((s, x) => s + x[key], 0) / v.length) : null; };
  const bw = bodyweightAt(state, fromKey(k)); const ak = avg('kcal'); const ap = avg('prot');
  return `<header class="top cal"><button class="ib" data-a="bday" data-d="-1" aria-label="Předchozí den">${icon('left')}</button><h1>${name}</h1><button class="ib" data-a="bday" data-d="1" aria-label="Další den" ${k >= now ? 'disabled' : ''}>${icon('right')}</button></header>
  <div class="bodyrows">
  <div class="brow"><label for="bw">Tělesná váha</label><span class="val"><input id="bw" inputmode="decimal" data-i="bw" value="${fmt(b?.w)}" placeholder="${fmt(bw) || '–'}"> kg</span></div>
  <div class="brow"><label for="kcal">Kalorie</label><span class="val"><input id="kcal" inputmode="numeric" data-i="food" data-f="kcal" value="${fmt(f.kcal)}" placeholder="0"> kcal</span><button class="btn small" data-a="plusFood" data-f="kcal">Přičíst</button></div>
  <div class="brow"><label for="prot">Bílkoviny</label><span class="val"><input id="prot" inputmode="numeric" data-i="food" data-f="prot" value="${fmt(f.prot)}" placeholder="0"> g</span><button class="btn small" data-a="plusFood" data-f="prot">Přičíst</button></div></div>
  ${bw ? `<p class="why">Pro růst svalů se běžně uvádí 1,6 až 2,2 g bílkovin na kilo, u tebe ${Math.round((bw * 1.6) / 5) * 5} až ${Math.round((bw * 2.2) / 5) * 5} g denně.</p>` : ''}
  ${ak || ap ? `<h2>Průměr za 7 dní</h2><dl class="sum">${ak ? `<div><dt>Kalorie</dt><dd>${ak}</dd></div>` : ''}${ap ? `<div><dt>Bílkoviny</dt><dd>${ap} g</dd></div>` : ''}</dl>` : ''}
  <h2>Vývoj váhy</h2>${pts.length > 1 || state.body.length > 1 ? seg('bodyPeriod', ui.bodyPeriod, [[30, 'Měsíc'], [90, '3 měsíce'], [0, 'Vše']]) : ''}
  ${pts.length > 1 ? lineChart(pts, { width: chartW(), height: 180, label: 'Vývoj tělesné váhy' }) : '<p class="empty">Graf se objeví po dvou zváženích.</p>'}`;
}
function setFood(k, f, v) {
  let e = entry(state.food, k); if (!e) { e = { d: k }; state.food.push(e); }
  if (v == null) delete e[f]; else e[f] = Math.round(v);
  if (e.kcal == null && e.prot == null) state.food = state.food.filter((x) => x !== e);
  commit();
}

// ---------- nastavení ----------
function openSettings() {
  const own = state.workouts.length;
  sheet(() => `${head('Nastavení')}
  <h3>Záloha</h3><p class="why">${state.settings.backupAt ? `Poslední záloha ${shortDate(state.settings.backupAt)}.` : 'Zatím žádná záloha.'} V telefonu máš ${own} ${TR(own)}.</p>
  <div class="stack"><button class="btn main" data-a="backup">Uložit zálohu</button><label class="btn">Načíst zálohu nebo historii<input type="file" accept=".json,application/json" data-i="file" class="vh"></label></div>
  <h3>O tobě</h3><label class="fl">Výška (cm)<input inputmode="decimal" data-i="height" value="${fmt(state.profile.height)}"></label><p class="why">Váhu zapisuješ na záložce Tělo.</p>
  <h3>Cviky a dny</h3><div class="list">${['push', 'pull', 'legs', 'upper', 'lower'].map((t) => `<button class="row" data-a="routine" data-t="${t}"><span class="disc" style="--c:var(--${t})"></span><span class="grow"><b>${TYPES[t]}</b><small>${esc(state.routines[t].map((id) => exo(id)?.name).filter(Boolean).join(', '))}</small></span></button>`).join('')}</div>
  <label class="fl">Jednoručky ve tvém fitku (kg)<textarea data-i="dumbbells" rows="3" inputmode="decimal">${state.settings.dumbbells.map(fmt).join('; ')}</textarea><small>Odděl je středníkem. Podle nich přidávám váhu.</small></label>
  <h3>Smazání</h3><button class="link danger" data-a="wipe">Smazat všechna data</button>`);
}
function openRoutine(t) {
  sheet(() => { const ids = state.routines[t]; return `${head(TYPES[t], 'Tyhle cviky se načtou na začátku')}<ul class="plain edit">${ids.map((id, i) => `<li><b>${esc(exo(id)?.name)}</b><span><button class="ib sm" data-a="rMove" data-t="${t}" data-n="${i}" ${i ? '' : 'disabled'} aria-label="Posunout nahoru">${icon('left')}</button><button class="ib sm" data-a="rDel" data-t="${t}" data-n="${i}" aria-label="Odebrat">${icon('x')}</button></span></li>`).join('')}</ul><div class="stack"><button class="btn" data-a="rAdd" data-t="${t}">${icon('plus')}Přidat cvik</button><button class="btn main" data-a="settings">Hotovo</button></div>`; });
}
async function backup() {
  const name = `kotouc-zaloha-${dkey(Date.now())}.json`; const text = backupText(state);
  const ok = () => { state.settings.backupAt = Date.now(); commit(); closeSheet(); render({ keep: true }); toast('Záloha je hotová'); };
  for (const type of ['application/json', 'text/plain']) {
    const file = new File([text], name, { type });
    if (navigator.canShare?.({ files: [file] }) && (isIOS() || navigator.maxTouchPoints > 1)) {
      try { await navigator.share({ files: [file] }); ok(); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); ok();
}
async function readFile(input) {
  const file = input.files[0]; if (!file) return;
  try {
    const d = parseFile(await file.text());
    if (d.kind === 'history') {
      const n = mergeHistory(state, d); commit(); closeSheet(); render(); toast(n ? `Načteno ${n} ${TR(n)}` : 'Tuhle historii už máš');
    } else {
      const put = () => { state = normalize({ ...d.state, onboarded: true }); state.settings.backupAt = Date.parse(d.createdAt) || Date.now(); ui.ob = null; commit(); closeSheet(); render(); toast('Záloha je načtená'); };
      const own = state.workouts.some((w) => !w.imported);
      if (own) ask('Nahradit data zálohou?', `Záloha z ${shortDate(Date.parse(d.createdAt))} má ${d.state.workouts.length} ${TR(d.state.workouts.length)}. Přepíše všechno, co je teď v telefonu.`, 'Nahradit data', put); else put();
    }
  } catch (e) { toast(e.message); }
  input.value = '';
}

// ---------- akce ----------
const A = {
  tab: (d) => { ui.tab = d.k; ui.day = dkey(Date.now()); render(); },
  close: closeSheet,
  askYes: () => { const f = ask.fn; closeSheet(); f(); },
  skipInstall: () => { ui.skipInstall = true; render(); },
  update: () => { ui.update?.postMessage('update'); },
  // první spuštění
  obNext: () => {
    if (ui.ob.step >= 2) obSave();
    if (ui.ob.step === OB_DAYS.length + 1) { state.onboarded = true; ui.ob = null; ui.tab = 'train'; } else ui.ob.step += 1;
    commit(); render();
  },
  obBack: () => { ui.ob.step -= 1; render(); },
  obRemove: (d) => { const t = obDays()[ui.ob.step - 2].types; t.forEach((x) => { state.routines[x] = state.routines[x].filter((id) => id !== d.id); }); commit(); render({ keep: true }); },
  obAdd: (d) => openPicker(d.t, 'Přidat cvik', (id) => { state.routines[d.t].push(id); commit(); closeSheet(); render({ keep: true }); }, OB_DAYS.flat().flatMap((t) => state.routines[t])),
  // trénink
  choose: (d) => openChoose(d.t),
  start: (d) => { closeSheet(); startWorkout(d.t); },
  startLast: (d) => { const ids = lastOf(d.t).items.map((i) => i.ex); closeSheet(); startWorkout(d.t, null, ids); },
  build: (d) => openBuild(d.t),
  buildMode: (d) => openBuild(ui.build.t, d.v),
  buildAgain: () => openBuild(ui.build.t, ui.build.mode, ui.build.ids),
  buildSwap: (d) => { const b = ui.build; b.ids[+d.n] = nextFor(state, b.t, b.ids, +d.n); drawKeep(); },
  buildStart: () => { const b = ui.build; closeSheet(); startWorkout(b.t, null, b.ids); },
  open: (d) => { state.active.open = +d.n; ui.editSet = null; ui.more = false; commit(); render({ keep: true }); showOpen(); },
  editSet: (d) => { ui.editSet = [+d.n, +d.j]; ui.more = false; render({ keep: true }); },
  more: () => { ui.more = true; render({ keep: true }); },
  step: (d, el) => {
    const { it, j, s, ex } = target(el); const dir = +d.d; const db = state.settings.dumbbells;
    if (d.f === 'w') setWeight(it, j, dir > 0 ? nextWeight(ex, s.w ?? 0, db) : prevWeight(ex, s.w ?? 0, db));
    if (d.f === 'r') s.r = Math.max(1, Math.round((s.r || 0) + dir));
    if (d.f === 'help') s.help = Math.min(s.r || 0, Math.max(0, (s.help || 0) + dir));
    commit(); render({ keep: true });
  },
  doneSet: (d, el) => {
    const { it, i, j, s } = target(el);
    if (s.w == null) { toast('Nejdřív zadej váhu'); $('.panel [data-f="w"][data-i]').focus(); return; }
    if (!(s.r > 0)) { toast('Zadej počet opakování'); return; }
    const was = s.done; s.done = true; s.t ??= Date.now(); ui.editSet = null; ui.more = false;
    if (!was && it.sets.every((x) => x.done)) {
      const a = state.active; const n = a.items.length;
      for (let k = 1; k < n; k++) { const q = (i + k) % n; if (a.items[q].sets.some((x) => !x.done)) { a.open = q; break; } }
      if (a.open === i) a.open = -1;
    }
    commit(); render({ keep: true }); if (was) return;
    // Hotový cvik se sbalí, proto se efekt ukáže na něm a na další se posune až potom.
    const row = $(`.set[data-n="${i}"][data-j="${j}"]`); const el2 = row || $(`.item[data-n="${i}"]`);
    el2?.classList.add('fx'); if (row) showOpen(); else setTimeout(showOpen, 550);
  },
  delSet: (d, el) => { const { it, j } = target(el); it.sets.splice(j, 1); ui.editSet = null; ui.more = false; if (!it.sets.length) state.active.items.splice(state.active.items.indexOf(it), 1); commit(); render({ keep: true }); },
  addSet: (d) => { const it = state.active.items[+d.n]; const l = it.sets[it.sets.length - 1]; it.sets.push({ w: l?.w ?? null, r: l?.r ?? 8 }); ui.editSet = null; commit(); render({ keep: true }); },
  addEx: () => openPicker(state.active.type, 'Přidat cvik', (id) => { state.active.items.push(makeItem(id, state.active.start)); state.active.open = state.active.items.length - 1; ui.editSet = null; commit(); closeSheet(); render({ keep: true }); showOpen(); }, state.active.items.map((i) => i.ex)),
  exMenu: (d) => {
    const i = +d.n; const n = state.active.items.length; const it = state.active.items[i]; const hasDone = doneN(it) > 0;
    sheet(() => `${head(esc(exo(it.ex).name))}<div class="stack"><button class="btn" data-a="swapEx" data-n="${i}" ${hasDone ? 'disabled' : ''}>Vyměnit za jiný cvik</button><button class="btn" data-a="moveEx" data-n="${i}" data-d="-1" ${i ? '' : 'disabled'}>Posunout nahoru</button><button class="btn" data-a="moveEx" data-n="${i}" data-d="1" ${i < n - 1 ? '' : 'disabled'}>Posunout dolů</button><button class="btn" data-a="exEdit" data-id="${it.ex}">Nastavení cviku</button></div>
    <label class="fl">Poznámka ke cviku<textarea rows="2" data-i="exNote" data-n="${i}" placeholder="Třeba nastavení stroje">${esc(it.note || '')}</textarea></label><div class="stack"><button class="btn main" data-a="closeRender">Hotovo</button><button class="link danger" data-a="removeEx" data-n="${i}">Odebrat z tréninku</button></div>`);
  },
  closeRender: () => { closeSheet(); render({ keep: true }); },
  swapEx: (d) => { const it = state.active.items[+d.n]; openPicker(state.active.type, `Místo: ${esc(exo(it.ex).name)}`, (id) => { state.active.items[+d.n] = makeItem(id, state.active.start); state.active.open = +d.n; commit(); closeSheet(); render({ keep: true }); }, state.active.items.map((i) => i.ex)); },
  moveEx: (d) => { const a = state.active; const i = +d.n; const j = i + +d.d; [a.items[i], a.items[j]] = [a.items[j], a.items[i]]; a.open = a.open === i ? j : a.open === j ? i : a.open; ui.editSet = null; commit(); closeSheet(); render({ keep: true }); },
  removeEx: (d) => { const a = state.active; a.items.splice(+d.n, 1); a.open = Math.min(a.open, a.items.length - 1); ui.editSet = null; commit(); closeSheet(); render({ keep: true }); },
  finish: () => { ui.fin = null; openFinish(); },
  rate: (d) => { ui.fin.rating = +d.v; drawKeep(); }, energy: (d) => { ui.fin.energy = +d.v; drawKeep(); },
  saveWorkout,
  discard: () => ask(state.active.editing ? 'Zahodit změny?' : 'Zahodit trénink?', state.active.editing ? 'Trénink zůstane tak, jak byl.' : 'Potvrzené série se nikam neuloží.', 'Zahodit', () => { state.active = null; ui.editSet = null; commit(); render(); }),
  pick: (d) => openPicker.ctx.fn(d.id),
  newEx: (d) => { openExForm.preset = d.name; const fn = openPicker.ctx.fn; openExForm(null, (id) => fn(id)); },
  exEdit: (d) => { const back = ui.tab === 'prog' ? () => { render({ keep: true }); openExDetail(d.id); } : () => { closeSheet(); render({ keep: true }); }; openExForm(exo(d.id), back); },
  exRange: (d) => { const c = openExForm.ctx.d; c.repMin = +d.lo; c.repMax = +d.hi; drawKeep(); },
  exSave: () => {
    const { d, isNew, after } = openExForm.ctx; d.name = d.name.trim(); if (!d.name) { toast('Cvik potřebuje název'); return; }
    // Ručně zadaná hranice: spodní počet z tlačítka se stejnou hranicí, jinak o kousek níž.
    d.repMin = RANGES.find((r) => r[1] === d.repMax)?.[0] ?? Math.max(1, d.repMax - (d.repMax > 8 ? 4 : 2));
    if (isNew) state.exercises.push(d); else Object.assign(exo(d.id), d);
    commit(); after(d.id);
  },
  // kalendář
  month: (d) => { const x = new Date(ui.month[0], ui.month[1] + +d.d, 1); ui.month = [x.getFullYear(), x.getMonth()]; render(); },
  day: (d) => {
    const ws = state.workouts.filter((w) => dkey(w.start) === d.k);
    if (ws.length === 1) { openDetail(ws[0].id); return; }
    if (ws.length) { sheet(() => `${head(shortDate(fromKey(d.k)))}<div class="list">${ws.map(workoutRow).join('')}</div>`); return; }
    if (state.active) { toast('Nejdřív ukonči rozdělaný trénink'); return; }
    sheet(() => `${head('Přidat trénink', `${WD[new Date(fromKey(d.k)).getDay()]} ${shortDate(fromKey(d.k))}`)}<div class="list">${Object.entries(TYPES).map(([t, n]) => `<button class="row" data-a="startDay" data-t="${t}" data-k="${d.k}"><span class="disc" style="--c:var(--${t})"></span><b class="grow">${n}</b></button>`).join('')}</div>`);
  },
  startDay: (d) => { closeSheet(); startWorkout(d.t, d.k); },
  detail: (d) => openDetail(d.id),
  editWorkout: (d) => {
    if (state.active) { toast('Nejdřív ukonči rozdělaný trénink'); return; }
    const w = structuredClone(state.workouts.find((x) => x.id === d.id));
    state.active = { ...w, imported: undefined, editing: true, open: 0, items: w.items.map((it) => ({ ...it, plan: null, sets: it.sets.map((s) => ({ ...s, done: true })) })) };
    ui.tab = 'train'; ui.editSet = null; commit(); closeSheet(); render();
  },
  delWorkout: (d) => ask('Smazat trénink?', 'Zmizí i z grafů a doporučení. Nejde to vrátit.', 'Smazat trénink', () => { state.workouts = state.workouts.filter((w) => w.id !== d.id); commit(); render({ keep: true }); }),
  // pokrok a tělo
  exDetail: (d) => openExDetail(d.id),
  period: (d) => { ui.period = +d.v; drawKeep(); }, metric: (d) => { ui.metric = d.v; drawKeep(); },
  bodyPeriod: (d) => { ui.bodyPeriod = +d.v; render({ keep: true }); },
  bday: (d) => { const k = dkey(fromKey(ui.day) + +d.d * DAY); if (k <= dkey(Date.now())) { ui.day = k; render(); } },
  plusFood: (d) => { ui.plus = d.f; sheet(() => `${head(d.f === 'kcal' ? 'Přičíst kalorie' : 'Přičíst bílkoviny')}<label class="fl">${d.f === 'kcal' ? 'Kolik kcal' : 'Kolik gramů'}<input id="plus" inputmode="numeric" autocomplete="off"></label><div class="stack"><button class="btn main" data-a="plusOk">Přičíst</button></div>`); $('#plus').focus(); },
  plusOk: () => { const v = num($('#plus').value); if (!v) { toast('Zadej číslo'); return; } const f = ui.plus; setFood(ui.day, f, Math.max(0, (entry(state.food, ui.day)?.[f] || 0) + v)); closeSheet(); render({ keep: true }); },
  // nastavení
  settings: openSettings, backup, routine: (d) => openRoutine(d.t),
  rMove: (d) => { const r = state.routines[d.t]; const n = +d.n; [r[n - 1], r[n]] = [r[n], r[n - 1]]; commit(); drawKeep(); },
  rDel: (d) => { state.routines[d.t].splice(+d.n, 1); commit(); drawKeep(); },
  rAdd: (d) => openPicker(d.t, 'Přidat cvik', (id) => { state.routines[d.t].push(id); commit(); openRoutine(d.t); }, state.routines[d.t]),
  wipe: () => ask('Smazat všechna data?', 'Zmizí tréninky, váhy i nastavení. Bez zálohy je nepůjde vrátit.', 'Smazat všechno', () => { state = fresh(); ui.ob = null; commit(); render(); }),
};
function drawKeep() { const d = $('#sheet'); const y = d.scrollTop; drawSheet(); d.scrollTop = y; }
function showOpen() { const c = $('.card'); if (!c) return; const h = $('.wk').offsetHeight; const top = c.getBoundingClientRect().top; if (top < h || top > innerHeight * 0.4) scrollTo({ top: scrollY + top - h - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }

document.addEventListener('click', (e) => {
  if (e.target === $('#sheet')) { closeSheet(); return; }
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  A[el.dataset.a](el.dataset, el);
});
$('#sheet').addEventListener('close', () => { sheetFn = null; });

// ---------- vstupy ----------
const IN = {
  search: (el) => { $('#picks').innerHTML = picks(el.value); },
  finNote: (el) => { ui.fin.note = el.value; }, finDur: (el) => { const v = num(el.value); ui.fin.dur = v > 0 ? Math.round(v) : null; }, finRoutine: (el) => { ui.fin.routine = el.checked; },
  exNote: (el) => { state.active.items[+el.dataset.n].note = el.value; commit(); },
  exf: (el) => { const d = openExForm.ctx.d; const f = el.dataset.f; if (f === 'step') d.step = num(el.value) > 0 ? num(el.value) : d.step; else if (f === 'sets') d.sets = Math.min(10, Math.max(1, Math.round(num(el.value) || 2))); else if (f === 'repMax') { d.repMax = num(el.value) >= 1 ? Math.min(30, Math.round(num(el.value))) : d.repMax; document.querySelectorAll('#sheet [data-a=exRange]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.hi === d.repMax)); } else d[f] = el.value; if (f === 'load') drawKeep(); },
  setVal: (el) => { const { it, j, s } = target(el); const v = num(el.value); if (el.dataset.f === 'w') setWeight(it, j, v == null ? null : Math.max(0, v)); else s.r = v == null ? null : Math.max(0, v); commit(); patchSets(el); },
  drop: (el) => { target(el).s.drop = el.checked || undefined; commit(); },
  obHeight: (el) => { state.profile.height = num(el.value); commit(); }, height: (el) => { state.profile.height = num(el.value); commit(); },
  obWeight: (el) => { const v = num(el.value); state.profile.weight = v; const k = dkey(Date.now()); state.body = state.body.filter((x) => x.d !== k); if (v > 0) state.body.push({ d: k, w: v }); commit(); },
  obSet: (el) => { const id = el.dataset.id; const t = (ui.ob.touched[id] ??= obDefault(exo(id))); t[el.dataset.f] = num(el.value); },
  bw: (el) => { const v = num(el.value); state.body = state.body.filter((x) => x.d !== ui.day); if (v > 0) { state.body.push({ d: ui.day, w: v }); state.body.sort((a, b) => (a.d < b.d ? -1 : 1)); } commit(); },
  food: (el) => setFood(ui.day, el.dataset.f, num(el.value)),
};
document.addEventListener('input', (e) => { const h = e.target.dataset?.i; if (h && h !== 'file' && h !== 'dumbbells') IN[h](e.target); });
document.addEventListener('change', (e) => {
  const h = e.target.dataset?.i;
  if (h === 'file') readFile(e.target);
  if (h === 'dumbbells') { const l = [...new Set(e.target.value.split(/[;\n]+|\s{1,}(?=\d)/).map(num).filter((n) => n > 0))].sort((a, b) => a - b); if (l.length) { state.settings.dumbbells = l; commit(); toast('Jednoručky uložené'); } }
  // Překreslit až po klepnutí, jinak by se ztratilo klepnutí na tlačítko hned po psaní.
  if (h === 'bw' || h === 'food') setTimeout(() => { if (ui.tab === 'body' && !document.activeElement?.matches('input')) render({ keep: true }); }, 350);
});
document.addEventListener('focusin', (e) => { if (e.target.matches('.stepper input, .val input, .fields input')) setTimeout(() => e.target.select?.(), 0); });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input') && !e.target.matches('[type=checkbox]')) { if (e.target.id === 'plus') A.plusOk(); else e.target.blur(); } });

// ---------- displej a životní cyklus ----------
let lock = null;
async function wake() {
  const want = state.active && !state.active.back && !state.active.editing && !document.hidden;
  if (want && !lock) { try { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch { lock = null; } }
  if (!want && lock) { lock.release(); lock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (!state) return; // data se ještě načítají, vykreslí je boot()
  if (document.hidden) { commit(); return; }
  const now = dkey(Date.now()); if (ui.seen !== now) { ui.seen = now; ui.day = now; const el = document.activeElement; if (!$('#sheet').open && !el?.matches('input,textarea')) render({ keep: true }); }
  tick(); wake(); navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
});
setInterval(tick, 1000);

async function boot() {
  state = await load(); ui.seen = dkey(Date.now());
  onSaveError(() => toast('Data se nepodařilo uložit. Uvolni místo v telefonu.'));
  render();
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    const had = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
    try {
      const r = await navigator.serviceWorker.register('sw.js');
      const ready = (w) => { if (w && navigator.serviceWorker.controller) { ui.update = w; if (ui.tab === 'train' && !state.active && !$('#sheet').open) render({ keep: true }); } };
      if (r.waiting) ready(r.waiting);
      r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
    } catch (e) { console.warn('Offline režim', e); }
  }
}
boot();
