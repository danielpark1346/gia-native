/* 자장가·라디오 소리 */

/* ===== 자장가 (저작권 없는 합성음 · 오프라인 재생) ===== */
const LULLABIES = [
  ['brahms', '🎵', '브람스'],
  ['twinkle', '⭐', '반짝반짝'],
  ['mozart', '🎼', '모차르트'],
  ['beethoven', '🎻', '베토벤'],
  ['furelise', '🎹', '엘리제를 위하여'],
  ['canon', '🎶', '캐논'],
  ['minuet', '🎼', '미뉴에트'],
  ['white', '🌊', '백색소음'],
  ['rain', '🌧️', '빗소리'],
  ['shush', '💗', '쉬~ 소리'],
];
const MELODIES = {
  // [음이름, 박자] · 공공도메인 멜로디
  brahms: {
    bpm: 72,
    notes: [
      ['E4', 0.5],
      ['E4', 0.5],
      ['G4', 1],
      ['E4', 0.5],
      ['E4', 0.5],
      ['G4', 1],
      ['E4', 0.5],
      ['G4', 0.5],
      ['C5', 1],
      ['B4', 0.5],
      ['A4', 0.5],
      ['A4', 0.5],
      ['G4', 1.5],
      ['R', 0.5],
      ['D4', 0.5],
      ['D4', 0.5],
      ['F4', 1],
      ['B4', 0.5],
      ['A4', 0.5],
      ['G4', 0.5],
      ['B4', 0.5],
      ['C5', 2],
      ['R', 1],
    ],
  },
  twinkle: {
    bpm: 88,
    notes: [
      ['C4', 1],
      ['C4', 1],
      ['G4', 1],
      ['G4', 1],
      ['A4', 1],
      ['A4', 1],
      ['G4', 2],
      ['F4', 1],
      ['F4', 1],
      ['E4', 1],
      ['E4', 1],
      ['D4', 1],
      ['D4', 1],
      ['C4', 2],
      ['G4', 1],
      ['G4', 1],
      ['F4', 1],
      ['F4', 1],
      ['E4', 1],
      ['E4', 1],
      ['D4', 2],
      ['G4', 1],
      ['G4', 1],
      ['F4', 1],
      ['F4', 1],
      ['E4', 1],
      ['E4', 1],
      ['D4', 2],
      ['C4', 1],
      ['C4', 1],
      ['G4', 1],
      ['G4', 1],
      ['A4', 1],
      ['A4', 1],
      ['G4', 2],
      ['F4', 1],
      ['F4', 1],
      ['E4', 1],
      ['E4', 1],
      ['D4', 1],
      ['D4', 1],
      ['C4', 2],
      ['R', 1],
    ],
  },
  mozart: {
    bpm: 70,
    notes: [
      ['G4', 0.5],
      ['C5', 0.5],
      ['C5', 0.5],
      ['C5', 0.5],
      ['B4', 0.5],
      ['C5', 0.5],
      ['D5', 0.5],
      ['C5', 1.5],
      ['R', 0.5],
      ['G4', 0.5],
      ['E5', 0.5],
      ['E5', 0.5],
      ['E5', 0.5],
      ['D5', 0.5],
      ['E5', 0.5],
      ['F5', 0.5],
      ['E5', 1.5],
      ['R', 0.5],
      ['E5', 0.5],
      ['D5', 0.5],
      ['C5', 0.5],
      ['D5', 0.5],
      ['E5', 0.5],
      ['F5', 0.5],
      ['G5', 1.5],
      ['R', 0.5],
      ['C5', 0.5],
      ['C5', 0.5],
      ['B4', 0.5],
      ['A4', 0.5],
      ['G4', 0.5],
      ['A4', 0.5],
      ['G4', 2],
      ['R', 1],
    ],
  },
  beethoven: {
    bpm: 82,
    notes: [
      ['E4', 1],
      ['E4', 1],
      ['F4', 1],
      ['G4', 1],
      ['G4', 1],
      ['F4', 1],
      ['E4', 1],
      ['D4', 1],
      ['C4', 1],
      ['C4', 1],
      ['D4', 1],
      ['E4', 1],
      ['E4', 1.5],
      ['D4', 0.5],
      ['D4', 2],
      ['E4', 1],
      ['E4', 1],
      ['F4', 1],
      ['G4', 1],
      ['G4', 1],
      ['F4', 1],
      ['E4', 1],
      ['D4', 1],
      ['C4', 1],
      ['C4', 1],
      ['D4', 1],
      ['E4', 1],
      ['D4', 1.5],
      ['C4', 0.5],
      ['C4', 2],
      ['R', 1],
    ],
  },
  furelise: {
    bpm: 76,
    notes: [
      ['E5', 0.5],
      ['D#5', 0.5],
      ['E5', 0.5],
      ['D#5', 0.5],
      ['E5', 0.5],
      ['B4', 0.5],
      ['D5', 0.5],
      ['C5', 0.5],
      ['A4', 1],
      ['R', 0.5],
      ['C4', 0.5],
      ['E4', 0.5],
      ['A4', 0.5],
      ['B4', 1],
      ['R', 0.5],
      ['E4', 0.5],
      ['G#4', 0.5],
      ['B4', 0.5],
      ['C5', 1],
      ['R', 0.5],
      ['E4', 0.5],
      ['E5', 0.5],
      ['D#5', 0.5],
      ['E5', 0.5],
      ['D#5', 0.5],
      ['E5', 0.5],
      ['B4', 0.5],
      ['D5', 0.5],
      ['C5', 0.5],
      ['A4', 1],
      ['R', 0.5],
      ['C4', 0.5],
      ['E4', 0.5],
      ['A4', 0.5],
      ['B4', 1],
      ['R', 0.5],
      ['E4', 0.5],
      ['C5', 0.5],
      ['B4', 0.5],
      ['A4', 1.5],
      ['R', 1],
    ],
  },
  canon: {
    bpm: 66,
    notes: [
      ['F#5', 1],
      ['E5', 1],
      ['D5', 1],
      ['C#5', 1],
      ['B4', 1],
      ['A4', 1],
      ['B4', 1],
      ['C#5', 1],
      ['D5', 1],
      ['C#5', 1],
      ['B4', 1],
      ['A4', 1],
      ['G4', 1],
      ['F#4', 1],
      ['G4', 1],
      ['E4', 1],
      ['D5', 1],
      ['F#5', 1],
      ['A5', 1],
      ['G5', 1],
      ['F#5', 1],
      ['D5', 1],
      ['F#5', 1],
      ['E5', 1],
      ['D5', 1],
      ['B4', 1],
      ['D5', 1],
      ['A4', 1],
      ['G4', 1],
      ['B4', 1],
      ['A4', 1],
      ['F#4', 1],
      ['D4', 2],
      ['R', 1],
    ],
  },
  minuet: {
    bpm: 110,
    notes: [
      ['D5', 1],
      ['G4', 0.5],
      ['A4', 0.5],
      ['B4', 0.5],
      ['C5', 0.5],
      ['D5', 1],
      ['G4', 1],
      ['G4', 1],
      ['E5', 1],
      ['C5', 0.5],
      ['D5', 0.5],
      ['E5', 0.5],
      ['F#5', 0.5],
      ['G5', 1],
      ['G4', 1],
      ['G4', 1],
      ['C5', 1],
      ['D5', 0.5],
      ['C5', 0.5],
      ['B4', 0.5],
      ['A4', 0.5],
      ['B4', 1],
      ['C5', 0.5],
      ['B4', 0.5],
      ['A4', 0.5],
      ['G4', 0.5],
      ['F#4', 1],
      ['G4', 0.5],
      ['A4', 0.5],
      ['B4', 1],
      ['A4', 1],
      ['G4', 2],
      ['R', 1],
    ],
  },
};
const Lullaby = (() => {
  let ctx,
    master,
    nodes = [],
    loopT = null,
    cur = null;
  const ensure = () => {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  };
  const clearNodes = () => {
    nodes.forEach(n => {
      try {
        n.stop && n.stop();
      } catch (_) {}
      try {
        n.disconnect();
      } catch (_) {}
    });
    nodes = [];
    if (loopT) {
      clearTimeout(loopT);
      loopT = null;
    }
  };
  function melody(def) {
    const beat = 60 / def.bpm,
      loop = () => {
        const old = nodes;
        nodes = [];
        old.forEach(n => {
          try {
            n.disconnect();
          } catch (_) {}
        });
        let t = ctx.currentTime + 0.08,
          total = 0;
        def.notes.forEach(([nm, b]) => {
          const dur = b * beat,
            f = noteFreq(nm);
          if (f) {
            [1, 2].forEach((h, hi) => {
              const o = ctx.createOscillator();
              o.type = hi ? 'sine' : 'triangle';
              o.frequency.value = f * h;
              const g = ctx.createGain();
              g.gain.setValueAtTime(0, t);
              g.gain.linearRampToValueAtTime(hi ? 0.08 : 0.32, t + 0.05);
              g.gain.setTargetAtTime(0, t + dur * 0.72, 0.12);
              o.connect(g);
              g.connect(master);
              o.start(t);
              o.stop(t + dur + 0.3);
              nodes.push(o, g);
            });
          }
          t += dur;
          total += dur;
        });
        loopT = setTimeout(loop, total * 1000);
      };
    loop();
  }
  function noise(kind) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2.5, ctx.sampleRate),
      d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w * 0.5;
      else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = kind === 'rain' ? 1900 : kind === 'shush' ? 1300 : 7000;
    src.connect(filt);
    if (kind === 'shush') {
      const amp = ctx.createGain();
      amp.gain.value = 0.35;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.85;
      const lg = ctx.createGain();
      lg.gain.value = 0.35;
      lfo.connect(lg);
      lg.connect(amp.gain);
      filt.connect(amp);
      amp.connect(master);
      lfo.start();
      nodes.push(lfo, amp);
    } else filt.connect(master);
    src.start();
    nodes.push(src, filt);
  }
  return {
    toggle(id) {
      ensure();
      if (cur === id) return this.stop();
      clearNodes();
      cur = id;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(MELODIES[id] ? 0.3 : 0.26, ctx.currentTime, 0.3);
      MELODIES[id] ? melody(MELODIES[id]) : noise(id);
      return id;
    },
    stop(fade = true) {
      if (!ctx) {
        cur = null;
        return null;
      }
      master.gain.setTargetAtTime(0, ctx.currentTime, fade ? 0.5 : 0.01);
      setTimeout(clearNodes, fade ? 900 : 40);
      cur = null;
      renderLullaby();
      return null;
    },
    isMelody: id => !!MELODIES[id],
    get current() {
      return cur;
    },
  };
})();
renderLullaby();

/* ===== 라디오: 틀기·목록은 src/radio.js, 화면은 src/Radio.jsx. 여기서는 앱의 것(서버·저장·자장가)만 이어 줌 ===== */
GiaReact.radio.setup({
  api: a0 => DB.rpc.giaRadio(a0),
  LS,
  url: SUPABASE_URL + '/functions/v1/gia-radio',
  key: SUPABASE_ANON_KEY,
  onPlay: () => GiaReact.live(document.getElementById('radioSlot'), 'radioBar', { get: () => ({ key: 'rb' }) }, { open: () => openRadio('mood') }),
  stopLullaby: () => {
    if (Lullaby.current) {
      Lullaby.stop(false);
      renderLullaby();
    }
  },
});
function openRadio(tab) {
  openReactSheet('radio', { key: 'rd', tab: tab || (GiaReact.radio.favs().length ? 'fav' : 'mood') }, {}, true);
}
