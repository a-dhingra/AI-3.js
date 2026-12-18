// DOM HUD: stats, compass, discovery cards, toasts, warnings, gateway ring,
// hearts, carried food, power ring, struggle meter, hurt flash.
const $ = (id) => document.getElementById(id);

export function createHud() {
  const el = {
    hud: $('hud'), chip: $('biome-chip'), disc: $('st-disc'), crumb: $('st-crumb'), crumbLabel: $('st-crumb-label'),
    strip: $('compass-strip'), card: $('card'), cardKicker: $('card-kicker'), cardCount: $('card-count'), cardEmoji: $('card-emoji'),
    cardTitle: $('card-title'), cardText: $('card-text'), toast: $('toast'), warn: $('warn'), gate: $('gate'), gateRing: $('gate-ring'),
    gateLabel: $('gate-label'), hint: $('hint'), surface: $('surface'),
    hearts: $('hearts'), carry: $('st-carry'), carryStat: $('carry-stat'),
    power: $('power'), powerRing: $('power-ring'), powerIco: $('power-ico'), powerName: $('power-name'), powerCd: $('power-cd'),
    charge: $('charge'), chargeFill: $('charge-fill'), inferno: $('inferno-cd'), bite: $('bite-chip'),
    struggle: $('struggle'), struggleTitle: $('struggle-title'), struggleFill: $('struggle-fill'), struggleTime: $('struggle-time'),
    hurt: $('hurt'), goal: $('goal'), goalText: $('goal-text'), jump: $('t-jump'),
  };
  let lastGoal = '';
  let lastHearts = '', lastCarry = '', lastPower = '';
  let cardTimer = 0, toastTimer = 0;
  const cardQueue = [];
  const toastQueue = [];
  let lastDisc = '', lastCrumb = '';

  const hud = {
    show(on) { el.hud.classList.toggle('hidden', !on); },
    setBiome(name, accent) {
      el.chip.textContent = name;
      document.documentElement.style.setProperty('--accent', accent);
      el.hint.classList.remove('gone');
      setTimeout(() => el.hint.classList.add('gone'), 9000);
    },
    setStats(d, dt, c, ct, label) {
      const ds = `${d}/${dt}`, cs = `${c}/${ct}`;
      if (ds !== lastDisc) { el.disc.textContent = ds; bump(el.disc.parentElement); lastDisc = ds; }
      if (cs !== lastCrumb) { el.crumb.textContent = cs; bump(el.crumb.parentElement); lastCrumb = cs; }
      el.crumbLabel.textContent = label;
    },
    card(kicker, emoji, title, text, count = '') {
      cardQueue.push({ kicker, emoji, title, text, count });
      if (cardTimer <= 0) nextCard();
    },
    // urgent: jump the queue and cut the current toast short (live feedback beats tips)
    toast(msg, dur = 4, urgent = false) {
      if (urgent) { toastQueue.unshift({ msg, dur }); if (toastTimer > 0.25) toastTimer = 0.25; }
      else toastQueue.push({ msg, dur });
      if (toastTimer <= 0) nextToast();
    },
    warn(msg) {
      if (!msg) { el.warn.classList.add('hidden'); return; }
      el.warn.textContent = msg; el.warn.classList.remove('hidden');
    },
    gate(progress, label) {
      if (progress === null) { el.gate.classList.add('hidden'); return; }
      el.gate.classList.remove('hidden');
      el.gateLabel.textContent = label;
      el.gateRing.style.strokeDashoffset = String(276.5 * (1 - progress));
    },
    surface(text) { el.surface.textContent = text || ''; },

    hearts(n, max, invuln = false) {
      const k = `${n}/${max}/${invuln}`;
      if (k === lastHearts) return;
      const lost = lastHearts && n < +lastHearts.split('/')[0];
      lastHearts = k;
      let h = '';
      for (let i = 0; i < max; i++) h += `<i class="${i < n ? 'on' : 'off'}">${i < n ? '❤' : '♡'}</i>`;
      el.hearts.innerHTML = h;
      el.hearts.classList.toggle('blink', invuln);
      if (lost) bump(el.hearts);
    },
    carry(n, cap) {
      const k = `${n}/${cap}`;
      if (k === lastCarry) return;
      const more = lastCarry && n > +lastCarry.split('/')[0];
      lastCarry = k;
      el.carry.textContent = k;
      el.carryStat.classList.toggle('full', n >= cap);
      el.carryStat.classList.toggle('has', n > 0);
      if (more) bump(el.carryStat);
    },
    // o: { icon, name, frac (cooldown 0..1), cd, active (s), charge 0..1, inferno (cd s or null), bite (0..1) }
    power(o) {
      const k = `${o.icon}|${o.name}|${o.frac.toFixed(2)}|${Math.ceil(o.cd)}|${o.active.toFixed(1)}|${o.charge.toFixed(2)}|${o.inferno === null ? '-' : Math.ceil(o.inferno)}|${o.bite.toFixed(1)}`;
      if (k === lastPower) return;
      lastPower = k;
      el.powerIco.textContent = o.icon;
      el.powerName.textContent = o.name;
      el.powerRing.style.strokeDashoffset = String(276.5 * o.frac);
      el.power.classList.toggle('ready', o.frac <= 0);
      el.power.classList.toggle('active', o.active > 0);
      el.powerCd.textContent = o.active > 0 ? `${o.active.toFixed(1)}s` : o.cd > 0 ? `${Math.ceil(o.cd)}` : 'F';
      el.charge.classList.toggle('hidden', !(o.charge > 0));
      el.chargeFill.style.width = `${(o.charge * 100).toFixed(0)}%`;
      el.inferno.classList.toggle('hidden', o.inferno === null);
      el.inferno.textContent = o.inferno ? `☄️ ${Math.ceil(o.inferno)}s` : '☄️ hold F';
      el.bite.classList.toggle('cool', o.bite > 0);
    },
    // o: { title, meter 0..1, time 0..1 (left) } or null
    struggle(o) {
      if (!o) { el.struggle.classList.add('hidden'); el.jump.classList.remove('mash'); el.jump.textContent = 'JUMP'; return; }
      el.struggle.classList.remove('hidden');
      if (!el.jump.classList.contains('mash')) { el.jump.classList.add('mash'); el.jump.textContent = 'MASH!'; }
      el.struggleTitle.textContent = o.title;
      el.struggleFill.style.width = `${(o.meter * 100).toFixed(1)}%`;
      el.struggleTime.style.width = `${(o.time * 100).toFixed(1)}%`;
    },
    goal(text, urgent = false) {
      if (text === lastGoal) return;
      lastGoal = text;
      el.goalText.textContent = text;
      el.goal.classList.toggle('urgent', urgent);
      bump(el.goal);
    },
    // nothing on screen or queued: a good moment for a tip
    get toastIdle() { return toastTimer <= 0 && !toastQueue.length; },
    hurtFlash() { el.hurt.classList.remove('on'); void el.hurt.offsetWidth; el.hurt.classList.add('on'); },

    // heading: radians clockwise from north (-Z). markers: [{bearing, cls, html}]
    compass(heading, markers) {
      const W = el.strip.clientWidth || 400;
      const fov = Math.PI * 0.9;
      let html = '';
      const xOf = (b) => {
        let d = b - heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        return Math.abs(d) > fov / 2 ? null : W / 2 + (d / (fov / 2)) * (W / 2);
      };
      const put = (x, cls, inner) => { html += `<div class="cmark ${cls}" style="left:${x.toFixed(1)}px">${inner}</div>`; };
      // Bottom lane: cardinal letters and ticks.
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      for (let i = 0; i < 24; i++) {
        const x = xOf((i / 24) * Math.PI * 2);
        if (x !== null) put(x, i % 3 === 0 ? 'dir' : 'tick', i % 3 === 0 ? dirs[i / 3] : '');
      }
      // Top lane: points of interest. Estimate each marker's width from its
      // label; where two spans overlap, both drop their text (<small>) and
      // keep just their icons.
      const vis = [];
      for (const m of markers) {
        const x = xOf(m.bearing);
        if (x === null) continue;
        const label = (m.html.match(/<small>(.*?)<\/small>/) || [, ''])[1];
        vis.push({ m, x, half: (18 + label.length * 7.5) / 2, compact: false });
      }
      for (let i = 0; i < vis.length; i++) {
        for (let j = i + 1; j < vis.length; j++) {
          if (Math.abs(vis[i].x - vis[j].x) < vis[i].half + vis[j].half + 4) vis[i].compact = vis[j].compact = true;
        }
      }
      for (const v of vis) put(v.x, v.m.cls + (v.compact ? ' compact' : ''), v.m.html);
      el.strip.innerHTML = html;
    },

    update(dt) {
      if (cardTimer > 0) {
        cardTimer -= dt;
        if (cardTimer <= 0.4 && !el.card.classList.contains('out')) el.card.classList.add('out');
        if (cardTimer <= 0) { el.card.classList.add('hidden'); if (cardQueue.length) nextCard(); }
      }
      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) { el.toast.classList.remove('on'); if (toastQueue.length) setTimeout(nextToast, 350); }
      }
    },
    clearMessages() {
      cardQueue.length = 0; toastQueue.length = 0; cardTimer = 0; toastTimer = 0;
      el.card.classList.add('hidden'); el.toast.classList.remove('on'); hud.warn(null); hud.gate(null); hud.struggle(null);
    },
    shake: () => {}, dust: () => {},
  };

  function nextCard() {
    const c = cardQueue.shift();
    if (!c) return;
    el.cardKicker.textContent = c.kicker; el.cardEmoji.textContent = c.emoji; el.cardTitle.textContent = c.title;
    el.cardText.textContent = c.text; el.cardCount.textContent = c.count;
    el.card.classList.remove('hidden', 'out');
    void el.card.offsetWidth; // restart animation
    cardTimer = 6;
  }
  function nextToast() {
    const t = toastQueue.shift();
    if (!t) return;
    el.toast.textContent = t.msg; el.toast.classList.add('on'); toastTimer = t.dur;
  }
  function bump(e) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

  return hud;
}
