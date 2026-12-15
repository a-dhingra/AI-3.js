// ─────────────────────────────────────────────────────────────────────────────
// Radio Rubble: a crackly survivor broadcast between days.
// Each message is a function of the run so far; `if` decides whether it fits.
// Add a line by adding an entry. Keep them short: they must finish before dawn.
// ─────────────────────────────────────────────────────────────────────────────
const MESSAGES = [
  { say: (s) => `Day ${s.day} report. Still no bread. Someone has eaten all the prunes. We know it was you.` },
  { say: () => 'Weather update. Cloudy, with a ninety percent chance of cabbage.' },
  { say: () => 'Traffic news. The high street is blocked by zombies lying on their backs. Expect delays.' },
  { say: () => 'Lost property. One left shoe, and one zombie\'s dignity. Please hand them in at the bus stop.' },
  { say: () => 'Scientists say the air is now forty percent beans. The other sixty percent? Also beans.' },
  { say: () => 'A message from the zombies. Please stop. Our noses are tired.' },
  { say: (s) => `You have gassed ${s.gassed} zombies so far. Your mum would be proud. Confused, but proud.`, if: (s) => s.gassed >= 5 },
  { say: () => 'Sports news. A zombie was kicked so far today, it landed next Tuesday.', if: (s) => s.kicks > 0 },
  { say: () => 'Reminder. If it has colour, it has gas. If it has fur, maybe skip it.' },
  { say: () => 'Top tip. Crackers are safe, beige and boring. Just like my Uncle Gary.' },
  { say: () => 'Breaking news. The pigeons have started a protest. They want cleaner air.' },
  { say: () => 'Gardening corner. The cabbages are thriving. We do not know why. We are a bit scared.' },
  { say: (s) => `Day ${s.day} survived. Please do not open any windows. Ever.` },
  { say: () => 'This just in. A tin with no label has been found. It is humming.', if: (s) => !s.tins },
  { say: () => 'Somebody ate a mystery tin today. The whole street heard. We have questions.', if: (s) => s.tins > 0 },
  { say: () => 'Health advice. Eat your greens. Then point them at a zombie.' },
  { say: () => 'Our listener survey says one hundred percent of zombies would rather stand upwind of you.' },
  { say: () => 'A music request from a zombie. Anything except the tuba.' },
  { say: () => 'Tonight\'s forecast. Quiet, still, and smelling faintly of cheese.' },
  { say: () => 'Our reporters say you are low on hearts. Walk it off. Carefully.', if: (s) => s.hearts <= 2 },
  { say: () => 'Big news. Zombies are now wearing nose pegs. That is cheating, if you ask us.', if: (s) => s.day >= 2 },
];

export function createRadio(audio) {
  const box = document.getElementById('radio'), text = box.querySelector('p');
  let heard = new Set(), line = '', shown = 0, t = 0, life = 0;

  return {
    reset() { heard = new Set(); this.stop(); },
    stop() { if (life > 0) audio.hush(); life = 0; box.classList.remove('on'); },
    // Picks a fresh message that fits the run, shows it typed out and reads it aloud.
    play(stats) {
      let pool = MESSAGES.filter((m, i) => !heard.has(i) && (!m.if || m.if(stats)));
      if (!pool.length) { heard = new Set(); pool = MESSAGES.filter((m) => !m.if || m.if(stats)); }
      const m = pool[Math.floor(Math.random() * pool.length)]; heard.add(MESSAGES.indexOf(m));
      line = m.say(stats); shown = 0; t = 0; text.textContent = '';
      life = Math.max(5, line.split(' ').length * 0.42 + 2);         // roughly how long the voice takes, plus a pause
      box.classList.add('on'); audio.radio();
      setTimeout(() => { if (life > 0) audio.say(line, { pitch: 0.7, rate: 1.05 }); }, 450);
      return life;
    },
    update(dt) {
      if (life <= 0) return;
      t += dt; life -= dt;
      const n = Math.min(line.length, Math.floor(Math.max(0, t - 0.4) * 30));   // typewriter, about 30 letters a second
      if (n !== shown) { shown = n; text.textContent = line.slice(0, n); }
      if (life <= 0) { box.classList.remove('on'); audio.radio(0.6); }
    },
    get on() { return life > 0; },
  };
}
