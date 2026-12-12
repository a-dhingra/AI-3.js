// DOM HUD: stats, compass, discovery cards, toasts, warnings, gateway ring.
const $ = (id) => document.getElementById(id);

export function createHud() {
  const el = {
    hud: $('hud'), chip: $('biome-chip'), disc: $('st-disc'), crumb: $('st-crumb'), crumbLabel: $('st-crumb-label'),
    strip: $('compass-strip'), card: $('card'), cardKicker: $('card-kicker'), cardCount: $('card-count'), cardEmoji: $('card-emoji'),
    cardTitle: $('card-title'), cardText: $('card-text'), toast: $('toast'), warn: $('warn'), gate: $('gate'), gateRing: $('gate-ring'),
    gateLabel: $('gate-label'), hint: $('hint'), surface: $('surface'),
  };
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
    toast(msg, dur = 4) {
      toastQueue.push({ msg, dur });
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
      el.card.classList.add('hidden'); el.toast.classList.remove('on'); hud.warn(null); hud.gate(null);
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
