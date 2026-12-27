// Katalog cviků a výchozí skladba tréninků.
// load: bar = osa 20 kg, db = jednoručky (na ruku), mach = stroj/kladka, body = vlastní váha + závaží

export const TYPES = {
  push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper', lower: 'Lower', other: 'Jiný',
};
export const GROUPS = {
  prsa: 'Prsa', zada: 'Záda', ramena: 'Ramena', zadni: 'Zadní ramena',
  triceps: 'Triceps', biceps: 'Biceps', nohy: 'Nohy', stred: 'Střed těla',
};
export const LOADS = {
  bar: { name: 'Velká osa', unit: 'kg s osou' },
  db: { name: 'Jednoručky', unit: 'kg na ruku' },
  mach: { name: 'Stroj nebo kladka', unit: 'kg' },
  body: { name: 'Vlastní váha', unit: 'kg navíc' },
};
// Které partie patří ke kterému dni (pro nabídku cviků)
export const DAY_GROUPS = {
  push: ['prsa', 'ramena', 'triceps'],
  pull: ['zada', 'zadni', 'biceps'],
  legs: ['nohy', 'stred'],
  upper: ['prsa', 'zada', 'ramena', 'zadni', 'triceps', 'biceps'],
  lower: ['nohy', 'stred'],
  other: Object.keys(GROUPS),
};

// sets = pracovní série, rozcvičovací se nezapisuje. repMax = od kolika opakování se přidává váha.
const E = (id, name, group, load, repMin, repMax, step, extra) =>
  ({ id, name, group, load, repMin, repMax, step, sets: 2, ...extra });

export const DEFAULT_EXERCISES = [
  E('bench', 'Bench press', 'prsa', 'bar', 4, 6, 2.5),
  E('db-flat', 'Tlaky s jednoručkami, rovná lavice', 'prsa', 'db', 4, 6, 2),
  E('db-incl', 'Tlaky s jednoručkami, šikmá lavice', 'prsa', 'db', 4, 6, 2),
  E('smith', 'Tlaky na Smithovi', 'prsa', 'mach', 4, 6, 2.5),
  E('press-mach', 'Tlaky na prsa na stroji', 'prsa', 'mach', 6, 8, 5),
  E('chestdeck', 'Chest deck', 'prsa', 'mach', 8, 12, 2),
  E('cable-fly', 'Rozpažky na kladkách', 'prsa', 'mach', 8, 12, 2.5),
  E('dips', 'Dipy', 'prsa', 'body', 4, 6, 2.5),

  E('pullup', 'Shyby', 'zada', 'body', 4, 6, 2.5),
  E('pulldown', 'Lat pulldown', 'zada', 'mach', 6, 8, 5),
  E('row-mach', 'Přítahy na stroji', 'zada', 'mach', 6, 8, 2.5),
  E('row-cable', 'Přítahy na kladce', 'zada', 'mach', 6, 8, 7.5),
  E('back-new', 'Nový stroj na záda', 'zada', 'mach', 6, 8, 5),
  E('fly-back', 'Létající záda', 'zada', 'mach', 8, 12, 5),
  E('tbar', 'T-bar přítahy', 'zada', 'mach', 6, 8, 5),
  E('lowback', 'Spodní záda', 'zada', 'mach', 8, 12, 5),

  E('shoulder-db', 'Tlaky na ramena s jednoručkami', 'ramena', 'db', 4, 6, 2),
  E('viking', 'Viking press', 'ramena', 'mach', 4, 6, 5),
  E('shoulder-smith', 'Tlaky na ramena na Smithovi', 'ramena', 'mach', 6, 8, 2.5),
  E('military', 'Military press', 'ramena', 'bar', 4, 6, 2.5),
  E('lat-cable', 'Upažování na kladce', 'ramena', 'mach', 8, 12, 1),
  E('lat-mach', 'Upažování na stroji', 'ramena', 'mach', 8, 12, 2),
  E('lat-db', 'Upažování s jednoručkami', 'ramena', 'db', 8, 12, 2),

  E('rear', 'Zadní ramena na stroji', 'zadni', 'mach', 8, 12, 5),
  E('facepull', 'Face pull', 'zadni', 'mach', 8, 12, 2.5),

  E('tri-cable', 'Triceps na kladce', 'triceps', 'mach', 8, 12, 2.5),
  E('tri-one', 'Triceps na kladce, jednou rukou', 'triceps', 'mach', 8, 12, 2.5),
  E('skull', 'Triceps s osou na lavici', 'triceps', 'mach', 8, 12, 2.5),
  E('tri-over', 'Triceps za hlavou', 'triceps', 'db', 8, 12, 2),
  E('bench-uzko', 'Bench na úzko', 'triceps', 'bar', 6, 8, 2.5),

  E('bi-db', 'Biceps s jednoručkami', 'biceps', 'db', 8, 12, 2),
  E('bi-cable', 'Biceps na kladce', 'biceps', 'mach', 8, 12, 2.5),
  E('bi-mach', 'Biceps na stroji', 'biceps', 'mach', 8, 12, 2.5),
  E('hammer', 'Kladiva', 'biceps', 'db', 8, 12, 2),

  E('squat', 'Dřep', 'nohy', 'bar', 4, 6, 2.5),
  E('deadlift', 'Mrtvý tah', 'nohy', 'bar', 4, 6, 5),
  E('rdl', 'Rumunský mrtvý tah', 'nohy', 'bar', 6, 8, 5),
  E('hack', 'Hack dřep', 'nohy', 'mach', 6, 8, 5),
  E('viking-squat', 'Dřep na Vikingovi', 'nohy', 'mach', 6, 8, 10),
  E('legpress', 'Leg press', 'nohy', 'mach', 6, 8, 10),
  E('legpress-one', 'Leg press jednou nohou', 'nohy', 'mach', 6, 8, 5),
  E('hipthrust', 'Hip thrust', 'nohy', 'bar', 6, 8, 5),
  E('bulgarian', 'Bulharské dřepy', 'nohy', 'db', 6, 8, 2),
  E('legext', 'Předkopy', 'nohy', 'mach', 8, 12, 5),
  E('legcurl', 'Zákopy', 'nohy', 'mach', 8, 12, 5),
  E('hip-mach', 'Stroj na kyčle', 'nohy', 'mach', 8, 12, 5),
  E('calf', 'Lýtka', 'nohy', 'mach', 8, 12, 5),
  E('abs-cable', 'Břicho na kladce', 'stred', 'mach', 8, 12, 5),

  // další cviky, hlavně pro nově poskládané tréninky
  E('incl-bar', 'Bench press na šikmé lavici', 'prsa', 'bar', 4, 6, 2.5),
  E('row-bar', 'Přítahy s velkou osou v předklonu', 'zada', 'bar', 6, 8, 2.5),
  E('row-db', 'Přítahy s jednoručkou v předklonu', 'zada', 'db', 6, 8, 2),
  E('pullover', 'Stahování kladky nataženýma rukama', 'zada', 'mach', 8, 12, 2.5),
  E('arnold', 'Arnoldovy tlaky', 'ramena', 'db', 6, 8, 2),
  E('rear-db', 'Zapažování s jednoručkami v předklonu', 'zadni', 'db', 8, 12, 2),
  E('tri-over-cable', 'Triceps za hlavou na kladce', 'triceps', 'mach', 8, 12, 2.5),
  E('bi-incl', 'Biceps s jednoručkami na šikmé lavici', 'biceps', 'db', 8, 12, 2),
  E('bi-ez', 'Biceps s EZ osou', 'biceps', 'mach', 8, 12, 2.5),
  E('squat-front', 'Přední dřep', 'nohy', 'bar', 4, 6, 2.5),
  E('rdl-db', 'Rumunský mrtvý tah s jednoručkami', 'nohy', 'db', 6, 8, 2),
  E('lunge-db', 'Výpady s jednoručkami', 'nohy', 'db', 6, 8, 2),
  E('leg-raise', 'Zvedání nohou ve visu', 'stred', 'body', 8, 12, 2.5),
];

/** Jaký pohyb cvik trénuje. Podle toho se skládá nový trénink, aby se nic neopakovalo ani nechybělo. */
export const MOVES = Object.fromEntries(Object.entries({
  press: 'bench db-flat smith press-mach', incline: 'db-incl incl-bar', dip: 'dips', fly: 'chestdeck cable-fly',
  vpull: 'pullup pulldown', hrow: 'row-mach row-cable back-new tbar row-bar row-db', backiso: 'fly-back pullover', lowback: 'lowback',
  ohp: 'shoulder-db viking shoulder-smith military arnold', lateral: 'lat-cable lat-mach lat-db', rear: 'rear facepull rear-db',
  triceps: 'tri-cable tri-one skull tri-over bench-uzko tri-over-cable', biceps: 'bi-db bi-cable bi-mach hammer bi-incl bi-ez',
  squat: 'squat squat-front', squatm: 'hack viking-squat legpress', dead: 'deadlift', hinge: 'rdl hipthrust rdl-db',
  single: 'bulgarian legpress-one lunge-db', quad: 'legext', ham: 'legcurl', hip: 'hip-mach', calf: 'calf', abs: 'abs-cable leg-raise',
}).flatMap(([move, ids]) => ids.split(' ').map((id) => [id, move])));

/** Vlastní cviky pohyb zadaný nemají, odhadne se z partie: [těžký, izolovaný]. */
export const GROUP_MOVES = {
  prsa: ['press', 'fly'], zada: ['hrow', 'backiso'], ramena: ['ohp', 'lateral'], zadni: ['rear', 'rear'],
  triceps: ['triceps', 'triceps'], biceps: ['biceps', 'biceps'], nohy: ['squatm', 'quad'], stred: ['abs', 'abs'],
};

/** Kostra tréninku: pořadí od těžkých cviků po izolované. Těžký dřep a mrtvý tah nikdy v jednom dni. */
export const SLOTS = {
  push: [['press', 'incline'], ['ohp'], ['fly', 'dip', 'incline', 'press'], ['lateral'], ['triceps']],
  pull: [['vpull'], ['hrow'], ['vpull', 'hrow', 'backiso', 'lowback'], ['rear'], ['biceps']],
  legs: [['squat', 'squatm'], ['hinge'], ['quad', 'single'], ['ham'], ['calf', 'abs', 'hip']],
  upper: [['press', 'incline'], ['vpull'], ['ohp'], ['hrow'], ['lateral', 'rear', 'fly'], ['triceps'], ['biceps']],
  lower: [['dead', 'hinge'], ['squatm'], ['quad', 'single'], ['ham'], ['calf', 'abs', 'hip']],
};

export const DEFAULT_ROUTINES = {
  push: ['db-flat', 'dips', 'chestdeck', 'lat-cable', 'tri-cable'],
  pull: ['pullup', 'row-mach', 'pulldown', 'rear', 'bi-db'],
  legs: ['squat', 'hipthrust', 'legext', 'legcurl', 'calf'],
  upper: ['db-incl', 'pulldown', 'shoulder-db', 'row-mach', 'chestdeck', 'tri-cable'],
  lower: ['deadlift', 'hack', 'legpress', 'legcurl', 'calf'],
  other: [],
};

export const DEFAULT_DUMBBELLS = [
  2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32.5, 34, 36, 38, 40, 45, 50, 55, 60,
];
