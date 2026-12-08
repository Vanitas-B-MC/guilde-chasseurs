/*
 * Logique du jeu : état, calculs, boucle, sauvegarde, progression hors ligne.
 * Aucune manipulation du DOM ici.
 */
window.G = window.G || {};
(function (G) {
  const SAVE_KEY = 'guilde-chasseurs-save';
  const VERSION = 1;

  G.newState = (renown = 0, legacy = {}, keep = null) => {
    const s = {
      v: VERSION,
      gold: 30, mats: 0, renown, legacy: { ...legacy },
      hunters: [], teams: {}, progress: {}, kills: {},
      upgrades: {}, unlocked: 1, nextId: 1, candidates: [],
      achievements: keep ? keep.achievements : [],
      stats: keep ? { ...keep.stats, runGold: 0 } : { hunts: 0, totalGold: 0, runGold: 0, recruited: 0, prestiges: 0 },
      log: [], lastSave: Date.now(),
    };
    s.gold += 500 * (s.legacy.heritage || 0);
    if (s.legacy.eclaireurs) s.unlocked = 2;
    G.ZONES.forEach((z) => { s.teams[z.id] = []; s.progress[z.id] = 0; s.kills[z.id] = 0; });
    return s;
  };

  let S = null;
  G.state = () => S;

  // ---------- formatage des grands nombres ----------
  const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  G.fmt = (n) => {
    if (!isFinite(n)) return '∞';
    if (Math.abs(n) < 1000) return Math.floor(n).toLocaleString('fr-FR');
    const i = Math.min(UNITS.length - 1, Math.floor(Math.log10(Math.abs(n)) / 3));
    const v = n / Math.pow(1000, i);
    return `${v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0).replace('.', ',')} ${UNITS[i]}`;
  };
  G.fmtTime = (sec) => {
    if (sec < 60) return `${sec.toFixed(sec < 10 ? 1 : 0).replace('.', ',')} s`;
    if (sec < 3600) return `${Math.floor(sec / 60)} min ${Math.floor(sec % 60)} s`;
    return `${Math.floor(sec / 3600)} h ${Math.floor((sec % 3600) / 60)} min`;
  };

  // ---------- multiplicateurs ----------
  const up = (id) => S.upgrades[id] || 0;
  G.renownMult = () => 1 + 0.1 * S.renown;
  G.maxHunters = () => 3 + up('dortoir');
  G.teamSize = () => 3 + up('banniere');
  G.offlineCap = () => (8 + up('archives')) * 3600;
  G.xpNeed = (lvl) => Math.round(20 * Math.pow(1.32, lvl - 1));
  G.trainCost = (h) => Math.round(20 * Math.pow(1.45, h.lvl - 1));

  G.hunterPower = (h) =>
    G.CLASSES[h.cls].power * G.RARITIES[h.rarity].mult * (1 + 0.18 * (h.lvl - 1)) * (1 + 0.1 * up('forge')) * G.renownMult();

  G.teamStats = (zoneId) => {
    const members = S.teams[zoneId].map((id) => S.hunters.find((h) => h.id === id)).filter(Boolean);
    const count = (c) => members.filter((h) => h.cls === c).length;
    const power = members.reduce((p, h) => p + G.hunterPower(h), 0) * (1 + 0.1 * count('lame'));
    return {
      members, power,
      timeMult: Math.pow(0.92, count('archer')) * Math.pow(0.95, up('tour')),
      goldMult: (1 + 0.12 * up('comptoir')) * G.renownMult(),
      matsMult: (1 + 0.12 * up('atelier')) * (1 + 0.2 * count('marteau')) * G.renownMult(),
      xpMult: (1 + 0.15 * up('cantine')) * (1 + 0.15 * count('lance')),
    };
  };

  // Durée d'une chasse : très lente si l'équipe est trop faible, plus rapide si elle domine
  G.huntTime = (zone, t) => {
    if (!t.members.length || t.power <= 0) return Infinity;
    const ratio = zone.req / t.power;
    const f = ratio > 1 ? Math.pow(ratio, 1.6) : Math.max(0.3, Math.pow(ratio, 0.4));
    return zone.time * f * t.timeMult;
  };

  G.rewards = (zone, t) => ({
    gold: zone.gold * t.goldMult,
    mats: zone.mats * t.matsMult,
    xp: zone.xp * t.xpMult,
  });

  // ---------- journal ----------
  G.log = (msg, kind = '') => {
    S.log.unshift({ t: Date.now(), msg, kind });
    if (S.log.length > 40) S.log.length = 40;
    G.emit('log');
  };

  // ---------- évènements vers l'interface ----------
  const listeners = {};
  G.on = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); };
  G.emit = (ev, data) => (listeners[ev] || []).forEach((fn) => fn(data));

  // ---------- XP & niveaux ----------
  function giveXp(h, xp) {
    h.xp += xp;
    let up = 0;
    while (h.xp >= G.xpNeed(h.lvl)) { h.xp -= G.xpNeed(h.lvl); h.lvl++; up++; }
    return up;
  }

  // Accorde n chasses réussies à une zone (utilisé en jeu et hors ligne)
  function grant(zone, n, quiet) {
    const t = G.teamStats(zone.id);
    const r = G.rewards(zone, t);
    S.gold += r.gold * n;
    S.mats += r.mats * n;
    S.stats.totalGold += r.gold * n;
    S.stats.runGold += r.gold * n;
    S.stats.hunts += n;
    S.kills[zone.id] += n;
    for (const h of t.members) {
      const before = h.lvl;
      giveXp(h, r.xp * n);
      // Le journal n'annonce que les paliers (tous les 5 niveaux) pour ne pas être inondé
      if (!quiet && Math.floor(h.lvl / 5) > Math.floor(before / 5)) G.log(`${h.name} atteint le niveau ${h.lvl} !`, 'lvl');
    }
    if (zone.index + 1 === S.unlocked && S.unlocked < G.ZONES.length && S.kills[zone.id] >= zone.unlockKills) {
      S.unlocked++;
      const nz = G.ZONES[S.unlocked - 1];
      if (!quiet) G.log(`Nouvelle zone découverte : ${nz.emoji} ${nz.name} !`, 'zone');
      G.emit('structure');
    }
    return { gold: r.gold * n, mats: r.mats * n };
  }

  // ---------- boucle ----------
  G.tick = (dt) => {
    for (const z of G.ZONES.slice(0, S.unlocked)) {
      const t = G.teamStats(z.id);
      const time = G.huntTime(z, t);
      if (!isFinite(time)) continue;
      S.progress[z.id] += dt / time;
      if (S.progress[z.id] >= 1) {
        const n = Math.floor(S.progress[z.id]);
        S.progress[z.id] -= n;
        grant(z, n);
      }
    }
    checkAchievements();
  };

  function checkAchievements() {
    for (const a of G.ACHIEVEMENTS) {
      if (S.achievements.includes(a.id) || !a.check(S)) continue;
      S.achievements.push(a.id);
      S.gold += a.reward;
      G.log(`🏆 Succès « ${a.name} »${a.reward ? ` : +${G.fmt(a.reward)} or` : ''}`, 'ach');
      G.emit('structure');
    }
  }

  // ---------- recrutement ----------
  G.recruitCost = () => Math.round(25 * Math.pow(1.6, S.hunters.length) * Math.pow(0.94, up('taverne')));
  G.rerollCost = () => Math.round(G.recruitCost() * 0.15);

  function rollRarity() {
    const boost = 1 + 0.5 * (S.legacy.recruteurs || 0);
    let r = Math.random();
    const order = ['legendaire', 'epique', 'rare'];
    for (const k of order) {
      const c = G.RARITIES[k].chance * boost;
      if (r < c) return k;
      r -= c;
    }
    return 'commun';
  }
  function makeCandidate() {
    const keys = Object.keys(G.CLASSES);
    const name = `${G.FIRST[Math.floor(Math.random() * G.FIRST.length)]} ${G.EPITHET[Math.floor(Math.random() * G.EPITHET.length)]}`;
    return { name, cls: keys[Math.floor(Math.random() * keys.length)], rarity: rollRarity() };
  }
  G.refreshCandidates = () => { S.candidates = [makeCandidate(), makeCandidate(), makeCandidate()]; };

  G.recruit = (i) => {
    const c = S.candidates[i];
    const cost = G.recruitCost();
    if (!c || S.gold < cost || S.hunters.length >= G.maxHunters()) return false;
    S.gold -= cost;
    S.hunters.push({ id: S.nextId++, name: c.name, cls: c.cls, rarity: c.rarity, lvl: 1 + 2 * (S.legacy.mentors || 0), xp: 0 });
    S.stats.recruited++;
    S.candidates.splice(i, 1, makeCandidate());
    G.log(`${G.CLASSES[c.cls].emoji} ${c.name} (${G.RARITIES[c.rarity].name}) rejoint la guilde.`, c.rarity);
    G.emit('structure');
    return true;
  };
  G.reroll = () => {
    const cost = G.rerollCost();
    if (S.gold < cost) return false;
    S.gold -= cost;
    G.refreshCandidates();
    G.emit('structure');
    return true;
  };

  G.train = (id) => {
    const h = S.hunters.find((x) => x.id === id);
    if (!h) return false;
    const cost = G.trainCost(h);
    if (S.gold < cost) return false;
    S.gold -= cost;
    h.lvl++;
    G.emit('structure');
    return true;
  };

  G.dismiss = (id) => {
    G.assign(id, null);
    S.hunters = S.hunters.filter((h) => h.id !== id);
    G.emit('structure');
  };

  G.zoneOf = (id) => Object.keys(S.teams).find((z) => S.teams[z].includes(id)) || null;

  G.assign = (id, zoneId) => {
    for (const z of Object.keys(S.teams)) S.teams[z] = S.teams[z].filter((x) => x !== id);
    if (zoneId) {
      if (S.teams[zoneId].length >= G.teamSize()) return false;
      S.teams[zoneId].push(id);
    }
    G.emit('structure');
    return true;
  };

  // ---------- améliorations ----------
  G.upgradeCost = (u) => {
    const lv = up(u.id);
    return { gold: Math.round(u.gold * Math.pow(u.growth, lv)), mats: Math.round(u.mats * Math.pow(u.growth * 0.95, lv)) };
  };
  G.buyUpgrade = (id) => {
    const u = G.UPGRADES.find((x) => x.id === id);
    if (u.max && up(id) >= u.max) return false;
    const c = G.upgradeCost(u);
    if (S.gold < c.gold || S.mats < c.mats) return false;
    S.gold -= c.gold;
    S.mats -= c.mats;
    S.upgrades[id] = up(id) + 1;
    G.log(`${u.emoji} ${u.name} passe au niveau ${S.upgrades[id]}.`, 'up');
    G.emit('structure');
    return true;
  };

  // ---------- renommée ----------
  G.prestigeGain = () => Math.floor(2 * Math.sqrt(S.stats.runGold / 1e5));
  G.prestige = () => {
    const gain = G.prestigeGain();
    if (gain < 1) return false;
    S.stats.prestiges++;
    const next = G.newState(S.renown + gain, S.legacy, S);
    next.log = [{ t: Date.now(), msg: `⭐ La guilde est refondée ! +${gain} renommée.`, kind: 'ach' }];
    S = next;
    G.refreshCandidates();
    G.save();
    G.emit('structure');
    return true;
  };
  G.legacyCost = (l) => Math.round(l.cost * Math.pow(l.growth, S.legacy[l.id] || 0));
  G.buyLegacy = (id) => {
    const l = G.LEGACY.find((x) => x.id === id);
    const lv = S.legacy[id] || 0;
    if (lv >= l.max) return false;
    const c = G.legacyCost(l);
    if (S.renown < c) return false;
    S.renown -= c;
    S.legacy[id] = lv + 1;
    if (id === 'eclaireurs') S.unlocked = Math.max(S.unlocked, 2);
    G.log(`${l.emoji} Héritage « ${l.name} » niveau ${S.legacy[id]}.`, 'up');
    G.emit('structure');
    return true;
  };

  // ---------- sauvegarde ----------
  G.save = () => {
    S.lastSave = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* stockage plein ou bloqué */ }
  };
  G.exportSave = () => btoa(unescape(encodeURIComponent(JSON.stringify(S))));
  G.importSave = (code) => {
    try {
      const s = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
      if (!s || s.v !== VERSION || !Array.isArray(s.hunters)) return false;
      S = repair(s);
      G.save();
      G.emit('structure');
      return true;
    } catch (e) {
      return false;
    }
  };
  G.reset = () => {
    S = G.newState();
    G.refreshCandidates();
    G.save();
    G.emit('structure');
  };

  // Complète une sauvegarde ancienne avec les champs manquants
  function repair(s) {
    const base = G.newState();
    for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
    for (const z of G.ZONES) {
      if (!s.teams[z.id]) s.teams[z.id] = [];
      if (s.progress[z.id] == null) s.progress[z.id] = 0;
      if (s.kills[z.id] == null) s.kills[z.id] = 0;
    }
    s.stats = { ...base.stats, ...s.stats };
    return s;
  }

  // Progression pendant l'absence (plafonnée)
  function offline() {
    const elapsed = Math.min((Date.now() - (S.lastSave || Date.now())) / 1000, G.offlineCap());
    if (elapsed < 30) return null;
    const before = { gold: S.gold, mats: S.mats, hunts: S.stats.hunts, lvls: S.hunters.reduce((a, h) => a + h.lvl, 0), unlocked: S.unlocked };
    for (const z of G.ZONES.slice(0, S.unlocked)) {
      const time = G.huntTime(z, G.teamStats(z.id));
      if (!isFinite(time)) continue;
      const total = S.progress[z.id] + elapsed / time;
      const n = Math.floor(total);
      S.progress[z.id] = total - n;
      if (n > 0) grant(z, n, true);
    }
    checkAchievements();
    return {
      elapsed,
      gold: S.gold - before.gold,
      mats: S.mats - before.mats,
      hunts: S.stats.hunts - before.hunts,
      lvls: S.hunters.reduce((a, h) => a + h.lvl, 0) - before.lvls,
      zones: S.unlocked - before.unlocked,
    };
  }

  G.load = () => {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { s = null; }
    S = s && s.v === VERSION ? repair(s) : G.newState();
    if (!S.candidates.length) G.refreshCandidates();
    return offline();
  };
})(window.G);
