/*
 * Interface. Deux sortes de mises à jour :
 *  - render() reconstruit l'onglet seulement quand la structure change (recrue, achat, zone…)
 *  - live() met à jour 5 fois par seconde les textes et barres marqués data-live,
 *    sans recréer les boutons (ils restent cliquables).
 */
(function (G) {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const fmt = G.fmt;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'disabled') el.disabled = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      el.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return el;
  }

  let tab = 'expeditions';
  const live = []; // { el, fn } : fn renvoie le texte, ou agit sur el
  const L = (el, fn) => { live.push({ el, fn }); return el; };
  const text = (fn, cls) => L(h('span', { class: cls }), (el) => { el.textContent = fn(); });
  const bar = (fn) => {
    const fill = h('div', { class: 'fill' });
    L(fill, (el) => { el.style.width = `${Math.min(100, Math.max(0, fn() * 100))}%`; });
    return h('div', { class: 'bar' }, fill);
  };
  // Bouton dont l'état « abordable » est vérifié en continu
  const costBtn = (label, can, onclick, cls = '') => L(h('button', { class: `btn ${cls}`, onclick }, label), (el) => { el.disabled = !can(); });

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 2500);
  }

  // ---------- en-tête ----------
  function renderHeader() {
    const S = G.state();
    const box = $('#resources');
    box.innerHTML = '';
    box.append(
      h('div', { class: 'res', title: 'Or' }, '🪙 ', text(() => fmt(G.state().gold), 'num')),
      h('div', { class: 'res', title: 'Matériaux' }, '🦴 ', text(() => fmt(G.state().mats), 'num')),
      h('div', { class: 'res', title: 'Renommée' }, '⭐ ', text(() => fmt(G.state().renown), 'num')),
      h('div', { class: 'res', title: 'Chasseurs' }, '👥 ', text(() => `${G.state().hunters.length}/${G.maxHunters()}`, 'num')));
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    const badge = $('#achBadge');
    badge.textContent = `${S.achievements.length}/${G.ACHIEVEMENTS.length}`;
  }

  // ---------- expéditions ----------
  function zoneCard(z) {
    const S = G.state();
    if (z.index >= S.unlocked) {
      const prev = G.ZONES[z.index - 1];
      return h('div', { class: 'zone locked' },
        h('div', { class: 'zone-emoji' }, '🔒'),
        h('h3', null, '???'),
        h('p', { class: 'muted' }, `Réussis ${prev.unlockKills} chasses dans ${prev.name} pour découvrir cette zone.`),
        h('p', { class: 'muted small' }, text(() => `${Math.min(prev.unlockKills, G.state().kills[prev.id])}/${prev.unlockKills}`)));
    }
    const team = S.teams[z.id];
    const idle = S.hunters.filter((x) => !G.zoneOf(x.id));
    const t = () => G.teamStats(z.id);

    const sel = h('select', {
      onchange: (e) => { if (e.target.value) G.assign(+e.target.value, z.id); },
    }, h('option', { value: '' }, idle.length ? '+ Envoyer un chasseur…' : 'Aucun chasseur libre'),
    idle.map((x) => h('option', { value: x.id }, `${G.CLASSES[x.cls].emoji} ${x.name} · niv. ${x.lvl} · ${fmt(G.hunterPower(x))}`)));
    sel.disabled = !idle.length || team.length >= G.teamSize();

    return h('div', { class: `zone z-${z.id}` },
      h('div', { class: 'zone-head' },
        h('div', { class: 'zone-emoji' }, z.emoji),
        h('div', null, h('h3', null, z.name), h('div', { class: 'muted small' }, `${z.memoji} ${z.monster}`))),
      h('div', { class: 'zone-stats' },
        h('div', null, h('span', null, 'Puissance conseillée'), h('b', null, fmt(z.req))),
        h('div', null, h('span', null, 'Puissance de l’équipe'),
          L(h('b'), (el) => { const p = t().power; el.textContent = fmt(p); el.className = p >= z.req ? 'ok' : p > 0 ? 'weak' : ''; })),
        h('div', null, h('span', null, 'Par chasse'),
          text(() => { const r = G.rewards(z, t()); return `🪙 ${fmt(r.gold)} · 🦴 ${fmt(r.mats)} · ✨ ${fmt(r.xp)}`; }))),
      h('div', { class: 'team' },
        team.length ? team.map((id) => {
          const x = S.hunters.find((y) => y.id === id);
          return h('span', { class: `chip r-${x.rarity}`, title: G.CLASSES[x.cls].bonus },
            `${G.CLASSES[x.cls].emoji} ${x.name}`, text(() => ` · ${x.lvl}`, 'muted'),
            h('button', { title: 'Rappeler', onclick: () => G.assign(id, null) }, '✕'));
        }) : h('span', { class: 'muted small' }, 'Aucune équipe sur place.')),
      h('div', { class: 'row' }, sel, h('span', { class: 'muted small' }, `${team.length}/${G.teamSize()}`)),
      bar(() => G.state().progress[z.id] % 1),
      h('div', { class: 'zone-foot muted small' },
        text(() => { const tm = G.huntTime(z, t()); return isFinite(tm) ? `⏱ ${G.fmtTime(tm)} par chasse` : '⏱ —'; }),
        text(() => `${fmt(G.state().kills[z.id])} chasses réussies`)));
  }

  function renderExpeditions(root) {
    root.append(
      h('p', { class: 'intro' }, 'Envoie tes chasseurs dans les zones : ils chassent en boucle, même quand tu fermes la page. Plus l’équipe est forte, plus les chasses vont vite.'),
      h('div', { class: 'zones' }, G.ZONES.map(zoneCard)));
  }

  // ---------- chasseurs ----------
  function renderHunters(root) {
    const S = G.state();
    const full = () => G.state().hunters.length >= G.maxHunters();
    root.append(
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head' },
          h('h2', null, 'Recrues disponibles'),
          costBtn(h('span', null, '🎲 Renouveler · ', text(() => `${fmt(G.rerollCost())} or`)), () => G.state().gold >= G.rerollCost(), () => G.reroll(), 'ghost')),
        h('div', { class: 'candidates' }, S.candidates.map((c, i) => {
          const cl = G.CLASSES[c.cls];
          return h('div', { class: `candidate r-${c.rarity}` },
            h('div', { class: 'cand-emoji' }, cl.emoji),
            h('div', { class: 'rarity' }, G.RARITIES[c.rarity].name),
            h('b', null, c.name),
            h('div', { class: 'muted small' }, `${cl.name} · puissance de base ${fmt(cl.power * G.RARITIES[c.rarity].mult)}`),
            h('div', { class: 'small bonus' }, cl.bonus),
            costBtn(h('span', null, 'Recruter · ', text(() => `${fmt(G.recruitCost())} or`)),
              () => G.state().gold >= G.recruitCost() && !full(), () => G.recruit(i), 'primary'));
        })),
        L(h('p', { class: 'muted small' }), (el) => { el.textContent = full() ? 'La guilde est pleine : agrandis le Dortoir pour accueillir plus de chasseurs.' : ''; })),
      h('section', { class: 'panel' },
        h('h2', null, `Tes chasseurs (${S.hunters.length}/${G.maxHunters()})`),
        S.hunters.length ? h('div', { class: 'roster' }, S.hunters.map((x) => {
          const cl = G.CLASSES[x.cls];
          const z = G.ZONES.find((zz) => zz.id === G.zoneOf(x.id));
          return h('div', { class: `hunter r-${x.rarity}` },
            h('div', { class: 'cand-emoji' }, cl.emoji),
            h('div', { class: 'hunter-main' },
              h('div', null, h('b', null, x.name), h('span', { class: 'rarity' }, G.RARITIES[x.rarity].name)),
              h('div', { class: 'muted small' }, text(() => `${cl.name} · niveau ${x.lvl} · puissance ${fmt(G.hunterPower(x))}`)),
              bar(() => x.xp / G.xpNeed(x.lvl)),
              h('div', { class: 'muted small' }, z ? `${z.emoji} En chasse : ${z.name}` : '💤 Au repos')),
            h('div', { class: 'hunter-btns' },
              costBtn(h('span', null, '📈 Entraîner · ', text(() => `${fmt(G.trainCost(x))} or`)), () => G.state().gold >= G.trainCost(x), () => G.train(x.id)),
              h('button', { class: 'btn ghost small', onclick: () => { if (confirm(`Renvoyer ${x.name} ? Ce chasseur sera perdu.`)) G.dismiss(x.id); } }, 'Renvoyer')));
        })) : h('p', { class: 'muted' }, 'Aucun chasseur pour l’instant : recrute ton premier !')));
  }

  // ---------- guilde (améliorations) ----------
  function renderGuild(root) {
    const S = G.state();
    root.append(h('div', { class: 'upgrades' }, G.UPGRADES.map((u) => {
      const lv = S.upgrades[u.id] || 0;
      const maxed = u.max && lv >= u.max;
      const c = G.upgradeCost(u);
      return h('div', { class: 'upgrade panel' },
        h('div', { class: 'up-head' }, h('span', { class: 'up-emoji' }, u.emoji), h('div', null, h('h3', null, u.name), h('div', { class: 'muted small' }, `Niveau ${lv}${u.max ? ` / ${u.max}` : ''}`))),
        h('p', { class: 'small' }, u.desc),
        maxed ? h('button', { class: 'btn', disabled: true }, 'Niveau maximum')
          : costBtn(`Améliorer · 🪙 ${fmt(c.gold)} · 🦴 ${fmt(c.mats)}`, () => G.state().gold >= c.gold && G.state().mats >= c.mats, () => G.buyUpgrade(u.id), 'primary'));
    })));
  }

  // ---------- renommée ----------
  function renderRenown(root) {
    const S = G.state();
    root.append(
      h('section', { class: 'panel' },
        h('h2', null, '⭐ Refonder la guilde'),
        h('p', null, 'Quand ta guilde est bien établie, tu peux la refonder : tu perds l’or, les matériaux, les chasseurs, les améliorations et les zones, mais tu gagnes de la renommée. Chaque point de renommée donne +10 % de puissance, d’or et de matériaux, pour toujours.'),
        h('div', { class: 'statline' }, h('span', null, 'Renommée actuelle'), h('b', null, text(() => `${fmt(G.state().renown)} (bonus ×${G.renownMult().toFixed(1).replace('.', ',')})`))),
        h('div', { class: 'statline' }, h('span', null, 'Or gagné depuis la fondation'), h('b', null, text(() => fmt(G.state().stats.runGold)))),
        h('div', { class: 'statline big' }, h('span', null, 'Renommée gagnée en refondant maintenant'), h('b', null, text(() => `+${fmt(G.prestigeGain())}`))),
        costBtn('Refonder la guilde', () => G.prestigeGain() >= 1, () => {
          if (confirm(`Refonder la guilde pour +${G.prestigeGain()} renommée ? Tu repars de zéro (hors renommée, héritages et succès).`)) G.prestige();
        }, 'primary big'),
        h('p', { class: 'muted small' }, 'Il faut avoir gagné au moins 25 K d’or depuis la fondation pour obtenir 1 point.')),
      h('section', { class: 'panel' },
        h('h2', null, 'Héritages'),
        h('p', { class: 'muted' }, 'Des bonus permanents achetés avec la renommée.'),
        h('div', { class: 'upgrades' }, G.LEGACY.map((l) => {
          const lv = S.legacy[l.id] || 0;
          return h('div', { class: 'upgrade panel inner' },
            h('div', { class: 'up-head' }, h('span', { class: 'up-emoji' }, l.emoji), h('div', null, h('h3', null, l.name), h('div', { class: 'muted small' }, `Niveau ${lv} / ${l.max}`))),
            h('p', { class: 'small' }, l.desc),
            lv >= l.max ? h('button', { class: 'btn', disabled: true }, 'Niveau maximum')
              : costBtn(`Acheter · ⭐ ${G.legacyCost(l)}`, () => G.state().renown >= G.legacyCost(l), () => G.buyLegacy(l.id), 'primary'));
        }))));
  }

  // ---------- succès ----------
  function renderAchievements(root) {
    const S = G.state();
    root.append(h('div', { class: 'achievements' }, G.ACHIEVEMENTS.map((a) => {
      const done = S.achievements.includes(a.id);
      return h('div', { class: `ach panel ${done ? 'done' : ''}` },
        h('div', { class: 'ach-icon' }, done ? '🏆' : '🔒'),
        h('div', null, h('b', null, a.name), h('div', { class: 'muted small' }, a.desc),
          a.reward ? h('div', { class: 'small bonus' }, `Récompense : ${fmt(a.reward)} or`) : null));
    })),
    h('section', { class: 'panel' }, h('h2', null, 'Statistiques'),
      h('div', { class: 'statline' }, h('span', null, 'Chasses réussies'), h('b', null, text(() => fmt(G.state().stats.hunts)))),
      h('div', { class: 'statline' }, h('span', null, 'Or gagné au total'), h('b', null, text(() => fmt(G.state().stats.totalGold)))),
      h('div', { class: 'statline' }, h('span', null, 'Chasseurs recrutés'), h('b', null, text(() => fmt(G.state().stats.recruited)))),
      h('div', { class: 'statline' }, h('span', null, 'Refondations'), h('b', null, text(() => fmt(G.state().stats.prestiges))))));
  }

  // ---------- options ----------
  function renderOptions(root) {
    const area = h('textarea', { rows: 4, placeholder: 'Colle ici un code de sauvegarde…' });
    root.append(h('section', { class: 'panel' },
      h('h2', null, 'Sauvegarde'),
      h('p', { class: 'muted' }, text(() => `La partie se sauvegarde toute seule toutes les 10 secondes. Progression hors ligne : jusqu’à ${G.offlineCap() / 3600} h.`)),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn', onclick: () => { G.save(); toast('Partie sauvegardée.'); } }, '💾 Sauvegarder'),
        h('button', { class: 'btn', onclick: async () => {
          const code = G.exportSave();
          area.value = code;
          try { await navigator.clipboard.writeText(code); toast('Code copié dans le presse-papiers.'); } catch (e) { area.select(); }
        } }, '📤 Exporter'),
        h('button', { class: 'btn', onclick: () => { if (!area.value.trim()) return toast('Colle d’abord un code.'); toast(G.importSave(area.value) ? 'Sauvegarde importée !' : 'Code invalide.'); } }, '📥 Importer'),
        h('button', { class: 'btn danger', onclick: () => { if (confirm('Effacer complètement la partie ? Tout sera perdu, renommée comprise.')) { G.reset(); toast('Nouvelle partie.'); } } }, '🗑 Recommencer')),
      area));
  }

  const TABS = { expeditions: renderExpeditions, chasseurs: renderHunters, guilde: renderGuild, renommee: renderRenown, succes: renderAchievements, options: renderOptions };

  function render() {
    live.length = 0;
    renderHeader();
    const root = $('#view');
    root.innerHTML = '';
    TABS[tab](root);
    renderLog();
    tickLive();
  }

  function renderLog() {
    const box = $('#log');
    box.innerHTML = '';
    for (const e of G.state().log.slice(0, 25)) {
      box.append(h('li', { class: `log-${e.kind}` }, h('time', null, new Date(e.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })), e.msg));
    }
  }

  function tickLive() {
    for (const { el, fn } of live) {
      const r = fn(el);
      if (typeof r === 'string') el.textContent = r;
    }
  }

  function showOffline(r) {
    if (!r) return;
    const box = h('div', { class: 'modal' }, h('div', { class: 'modal-box panel' },
      h('h2', null, '🌙 Pendant ton absence'),
      h('p', null, `Ta guilde a chassé pendant ${G.fmtTime(r.elapsed)}.`),
      h('ul', { class: 'offline' },
        h('li', null, `⚔️ ${fmt(r.hunts)} chasses réussies`),
        h('li', null, `🪙 +${fmt(r.gold)} or`),
        h('li', null, `🦴 +${fmt(r.mats)} matériaux`),
        r.lvls ? h('li', null, `📈 +${r.lvls} niveaux de chasseurs`) : null,
        r.zones ? h('li', null, `🗺️ ${r.zones} nouvelle(s) zone(s) découverte(s)`) : null),
      h('button', { class: 'btn primary', onclick: () => box.remove() }, 'Au travail !')));
    document.body.append(box);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const off = G.load();
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
    G.on('structure', render);
    G.on('log', renderLog);
    render();
    showOffline(off);

    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      G.tick(Math.min(5, (now - last) / 1000));
      last = now;
      tickLive();
    }, 200);
    setInterval(G.save, 10000);
    window.addEventListener('beforeunload', G.save);
    document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });
  });
})(window.G);
