/*
 * Données du jeu : classes, zones, améliorations, succès, noms.
 * Tout l'équilibrage se règle ici.
 */
window.G = window.G || {};
(function (G) {
  G.CLASSES = {
    lame: { name: 'Lame', emoji: '⚔️', power: 10, bonus: '+10 % de puissance d’équipe' },
    archer: { name: 'Archer', emoji: '🏹', power: 8, bonus: '−8 % de durée des chasses' },
    marteau: { name: 'Marteau', emoji: '🔨', power: 12, bonus: '+20 % de matériaux' },
    lance: { name: 'Lance', emoji: '🔱', power: 9, bonus: '+15 % d’XP pour l’équipe' },
  };

  G.RARITIES = {
    commun: { name: 'Commun', mult: 1, chance: 0.72 },
    rare: { name: 'Rare', mult: 1.3, chance: 0.22 },
    epique: { name: 'Épique', mult: 1.75, chance: 0.055 },
    legendaire: { name: 'Légendaire', mult: 2.5, chance: 0.005 },
  };

  const ZONES = [
    ['plaines', 'Plaines Ventées', '🌾', 'Grand Raptor', '🦖'],
    ['foret', 'Forêt Écarlate', '🌲', 'Wyverne à plumes', '🦜'],
    ['marais', 'Marais Brumeux', '🍄', 'Serpent des brumes', '🐍'],
    ['falaises', 'Falaises Ocres', '🏜️', 'Basilic rocheux', '🦎'],
    ['volcan', 'Caldeira Ardente', '🌋', 'Wyverne de feu', '🐉'],
    ['toundra', 'Toundra Gelée', '❄️', 'Mammouth de givre', '🦣'],
    ['ruines', 'Ruines Englouties', '🏛️', 'Golem antique', '🗿'],
    ['tempete', 'Pics de la Tempête', '⛈️', 'Roc foudroyant', '🦅'],
    ['abysses', 'Abysses Stellaires', '🌌', 'Dragon ancien', '🐲'],
    ['neant', 'Cœur du Néant', '🕳️', 'Dévoreur d’étoiles', '👁️'],
  ];
  G.ZONES = ZONES.map(([id, name, emoji, monster, memoji], i) => ({
    id, name, emoji, monster, memoji, index: i,
    req: Math.round(15 * Math.pow(3.2, i)),     // puissance conseillée
    time: 5 + 2 * i,                            // secondes par chasse (à puissance égale)
    gold: Math.round(8 * Math.pow(3.5, i)),
    mats: Math.max(1, Math.round(Math.pow(3, i))),
    xp: Math.round(5 * Math.pow(2.6, i)),
    unlockKills: 10,                             // chasses à réussir pour ouvrir la zone suivante
  }));

  G.UPGRADES = [
    { id: 'forge', name: 'Forge', emoji: '⚒️', desc: '+10 % de puissance par niveau', gold: 60, mats: 5, growth: 1.75 },
    { id: 'comptoir', name: 'Comptoir', emoji: '💰', desc: '+12 % d’or par niveau', gold: 80, mats: 3, growth: 1.75 },
    { id: 'cantine', name: 'Cantine', emoji: '🍖', desc: '+15 % d’XP par niveau', gold: 50, mats: 4, growth: 1.7 },
    { id: 'atelier', name: 'Atelier de dépeçage', emoji: '🦴', desc: '+12 % de matériaux par niveau', gold: 100, mats: 2, growth: 1.75 },
    { id: 'tour', name: 'Tour de guet', emoji: '🗼', desc: '−5 % de durée des chasses par niveau', gold: 150, mats: 10, growth: 2, max: 10 },
    { id: 'taverne', name: 'Taverne', emoji: '🍺', desc: '−6 % sur le coût du recrutement par niveau', gold: 120, mats: 6, growth: 1.9, max: 8 },
    { id: 'dortoir', name: 'Dortoir', emoji: '🛏️', desc: '+1 place de chasseur par niveau', gold: 200, mats: 15, growth: 2.3, max: 12 },
    { id: 'banniere', name: 'Bannières', emoji: '🚩', desc: '+1 chasseur par équipe', gold: 3000, mats: 250, growth: 8, max: 3 },
    { id: 'archives', name: 'Archives', emoji: '📜', desc: '+1 h de progression hors ligne (base 8 h)', gold: 1000, mats: 80, growth: 3, max: 16 },
  ];

  // Améliorations permanentes achetées avec la renommée (gardées après une refondation)
  G.LEGACY = [
    { id: 'heritage', name: 'Héritage', emoji: '👑', desc: 'Commence avec 500 × niveau d’or', cost: 2, growth: 1.8, max: 10 },
    { id: 'eclaireurs', name: 'Éclaireurs', emoji: '🧭', desc: 'Les 2 premières zones sont ouvertes d’office', cost: 5, growth: 1, max: 1 },
    { id: 'recruteurs', name: 'Recruteurs', emoji: '🎖️', desc: '+50 % de chance de recrue rare ou mieux par niveau', cost: 3, growth: 2, max: 5 },
    { id: 'mentors', name: 'Mentors', emoji: '🧙', desc: 'Les recrues arrivent au niveau 1 + 2 × niveau', cost: 4, growth: 2, max: 5 },
  ];

  G.ACHIEVEMENTS = [
    { id: 'recrue', name: 'Premier contrat', desc: 'Recruter un chasseur', reward: 50, check: (s) => s.stats.recruited >= 1 },
    { id: 'chasse10', name: 'Le métier rentre', desc: 'Réussir 10 chasses', reward: 100, check: (s) => s.stats.hunts >= 10 },
    { id: 'chasse500', name: 'Habitués de la taverne', desc: 'Réussir 500 chasses', reward: 5000, check: (s) => s.stats.hunts >= 500 },
    { id: 'chasse10k', name: 'Légende vivante', desc: 'Réussir 10 000 chasses', reward: 1e6, check: (s) => s.stats.hunts >= 10000 },
    { id: 'equipe', name: 'Esprit d’équipe', desc: 'Avoir 3 chasseurs dans une même équipe', reward: 200, check: (s) => Object.values(s.teams).some((t) => t.length >= 3) },
    { id: 'niv10', name: 'Vétéran', desc: 'Un chasseur atteint le niveau 10', reward: 1000, check: (s) => s.hunters.some((h) => h.lvl >= 10) },
    { id: 'niv50', name: 'Maître chasseur', desc: 'Un chasseur atteint le niveau 50', reward: 1e7, check: (s) => s.hunters.some((h) => h.lvl >= 50) },
    { id: 'epique', name: 'Coup de chance', desc: 'Recruter un chasseur Épique', reward: 2000, check: (s) => s.hunters.some((h) => h.rarity === 'epique' || h.rarity === 'legendaire') },
    { id: 'legende', name: 'Élu des étoiles', desc: 'Recruter un chasseur Légendaire', reward: 1e5, check: (s) => s.hunters.some((h) => h.rarity === 'legendaire') },
    { id: 'zone5', name: 'Au cœur du volcan', desc: 'Ouvrir la Caldeira Ardente', reward: 20000, check: (s) => s.unlocked >= 5 },
    { id: 'zone10', name: 'Au bout du monde', desc: 'Ouvrir le Cœur du Néant', reward: 1e9, check: (s) => s.unlocked >= 10 },
    { id: 'million', name: 'Coffres pleins', desc: 'Gagner 1 M d’or au total', reward: 50000, check: (s) => s.stats.totalGold >= 1e6 },
    { id: 'refonde', name: 'Nouvelle ère', desc: 'Refonder la guilde une première fois', reward: 0, check: (s) => s.stats.prestiges >= 1 },
  ];

  G.FIRST = ['Aldric', 'Mira', 'Kael', 'Lysa', 'Bran', 'Elya', 'Torvin', 'Nessa', 'Rook', 'Isolde', 'Garen', 'Yuna', 'Sorin', 'Talia', 'Brom', 'Sefa', 'Dorian', 'Ivy', 'Hakon', 'Rhea', 'Corwin', 'Freya', 'Jory', 'Mael'];
  G.EPITHET = ['le Hardi', 'la Rapide', 'l’Ours', 'Œil-de-Lynx', 'la Tempête', 'le Silencieux', 'Croc-d’Acier', 'la Rousse', 'le Sage', 'Main-de-Fer', 'la Brave', 'le Borgne', 'Pas-de-Loup', 'la Flamme'];
})(window.G);
