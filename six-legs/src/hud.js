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
      const place = (b, cls, inner) => {
        let d = b - heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) > fov / 2) return;
        const x = W / 2 + (d / (fov / 2)) * (W / 2);
        html += `<div class="cmark ${cls}" style="left:${x.toFixed(1)}px">${inner}</div>`;
      };
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      for (let i = 0; i < 24; i++) {
        const b = (i / 24) * Math.PI * 2;
        if (i % 3 === 0) place(b, 'dir', dirs[i / 3]); else place(b, 'tick', '');
      }
      for (const m of markers) place(m.bearing, m.cls, m.html);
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
