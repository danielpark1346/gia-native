/* 마이크로 듣기 (말로 기록용).
   - 휴대폰 앱(음성 인식이 들어간 새 빌드): 기기 음성 인식 플러그인(SpeechRecognition)
   - 브라우저·홈 화면 앱: 브라우저 음성 인식 (있을 때만)
   - 그 밖(예전 앱 빌드, PC 앱, 지원 안 하는 브라우저): null → 글로 쓰기
   소리는 저장하지 않음. 말을 글자로 바꾸는 일은 휴대폰·브라우저의 음성 인식(Apple/Google)이 하고, 여기서는 받은 글자만 다룸. */
import { hold } from './radio.js';
const cap = () => window.Capacitor;
const isNative = () => {
  const C = cap();
  return !!(C && C.isNativePlatform && C.isNativePlatform());
};
const platform = () => {
  const C = cap();
  try {
    return (C && C.getPlatform && C.getPlatform()) || '';
  } catch (_) {
    return '';
  }
};
function plugin() {
  const C = cap();
  if (!isNative() || !C.Plugins) return null;
  const P = C.Plugins.SpeechRecognition;
  return P && typeof P.start === 'function' && typeof P.stop === 'function' ? P : null;
}
const webSR = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;

// 'native' | 'web' | null
export function speechKind() {
  if (isNative()) return plugin() ? 'native' : null; // 앱 안에서는 브라우저 음성 인식을 쓰지 않음 (예전 아이폰 빌드는 권한 문구가 없어 앱이 꺼질 수 있음)
  if (window.giaDesktop) return null; // PC 앱은 음성 인식이 안 됨
  return webSR() ? 'web' : null;
}

const ERRS = [
  // 기기·브라우저가 주는 오류 글 → 우리 이름
  [/no match|didn.?t understand|no speech|speech.?timeout|no-speech|1110/i, 'nospeech'],
  [/service-not-allowed|language-not-supported/i, 'unavailable'], // 홈 화면 앱(아이폰) 등 브라우저가 음성 인식을 막아 둔 곳
  [/missing permission|denied|insufficient|not determined|restricted|not-allowed/i, 'denied'],
  [/audio-capture|audio recording/i, 'nomic'],
  [/network|server|internet|offline/i, 'network'],
  [/busy|ongoing|client side/i, 'busy'],
  [/not available|unavailable|unimplemented/i, 'unavailable'],
  [/aborted/i, 'cancel'],
];
const errName = e => {
  const s = String((e && (e.message || e.error || e.errorMessage)) || e || '');
  for (const [rx, n] of ERRS) if (rx.test(s)) return n;
  return 'error';
};
const clean = a =>
  [
    ...new Set(
      (Array.isArray(a) ? a : [])
        .map(x =>
          String(x || '')
            .replace(/\s+/g, ' ')
            .trim(),
        )
        .filter(Boolean),
    ),
  ].slice(0, 5);
const off = h => {
  try {
    Promise.resolve(h)
      .then(x => x && x.remove && x.remove())
      .catch(() => {});
  } catch (_) {}
};

/* 한 번 듣기. { done: Promise<{ alts } | { error }>, stop(): 지금까지 들은 걸로 끝내기, cancel(): 버리기 }
   onPartial(글자): 듣는 중간 글자(있을 때만) · onState('ask'|'listening'|'speaking'|'thinking') */
export function listen({ lang = 'ko-KR', onPartial = () => {}, onState = () => {}, silenceMs = 1600, firstMs = 8000, maxMs = 30000 } = {}) {
  const kind = speechKind();
  let settle,
    ended = false,
    stopFn = () => {},
    timers = [],
    handles = [];
  const done = new Promise(r => {
    settle = r;
  });
  const later = (fn, ms) => {
    const id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  };
  const finish = v => {
    if (ended) return;
    ended = true;
    timers.forEach(clearTimeout);
    handles.forEach(off);
    settle(v);
  };
  const say = s => {
      if (!ended) {
        try {
          onState(s);
        } catch (_) {}
      }
    },
    part = t => {
      if (!ended && t) {
        try {
          onPartial(t);
        } catch (_) {}
      }
    };
  const ctl = {
    done,
    stop: () => {
      if (!ended) stopFn();
    },
    cancel: () => {
      if (ended) return;
      try {
        stopFn(true);
      } catch (_) {}
      finish({ error: 'cancel' });
    },
  };
  if (!kind) {
    finish({ error: 'unavailable' });
    return ctl;
  }
  hold(true);
  done.then(() => hold(false)); // 듣는 동안 라디오를 잠깐 멈춤(라디오 소리가 말에 섞이지 않게)

  if (kind === 'web') {
    let rec,
      finals = [],
      interim = '',
      err = null,
      quiet = 0;
    const end = () =>
      finish(finals.length ? { alts: clean(finals) } : interim.trim() ? { alts: clean([interim]) } : { error: err ? errName(err) : 'nospeech' });
    try {
      rec = new (webSR())();
      rec.lang = lang;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      rec.continuous = false;
      rec.onstart = () => say('listening');
      rec.onspeechstart = () => say('speaking');
      rec.onresult = e => {
        interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            finals = [];
            for (let j = 0; j < r.length; j++) finals.push(r[j].transcript);
          } else interim += r[0].transcript;
        }
        part(finals[0] || interim);
        clearTimeout(quiet);
        quiet = later(() => {
          try {
            rec.stop();
          } catch (_) {}
        }, silenceMs + 400);
      };
      rec.onerror = e => {
        err = e && e.error;
        if (/not-allowed|service-not-allowed|audio-capture/.test(String(err))) end();
      };
      rec.onend = end;
      stopFn = abort => {
        try {
          abort ? rec.abort() : rec.stop();
        } catch (_) {}
        if (!abort) later(end, 1500);
      };
      say('ask');
      rec.start();
      later(() => {
        if (!finals.length && !interim) {
          try {
            rec.stop();
          } catch (_) {}
          later(end, 1200);
        }
      }, firstMs);
      later(() => {
        try {
          rec.stop();
        } catch (_) {}
        later(end, 1200);
      }, maxMs);
    } catch (e) {
      finish({ error: errName(e) });
    }
    return ctl;
  }

  // 휴대폰 앱
  const P = plugin(),
    ios = platform() === 'ios';
  (async () => {
    try {
      say('ask');
      let perm = await P.checkPermissions();
      if (!perm || perm.speechRecognition !== 'granted') perm = await P.requestPermissions();
      if (ended) return;
      if (!perm || perm.speechRecognition !== 'granted') return finish({ error: 'denied' });
      const av = await P.available();
      if (ended) return;
      if (!av || !av.available) return finish({ error: 'unavailable' });
      if (!ios) {
        // 안드로이드: 말이 끝나면 인식기가 스스로 끝내고 후보 여러 개를 한 번에 돌려줌 (중간 글자는 없음)
        try {
          handles.push(P.addListener('listeningState', e => say(e && e.status === 'started' ? 'speaking' : 'thinking')));
        } catch (_) {}
        stopFn = () => {
          try {
            P.stop();
          } catch (_) {}
          later(() => finish({ error: 'nospeech' }), 4000);
        };
        later(() => {
          try {
            P.stop();
          } catch (_) {}
          later(() => finish({ error: 'nospeech' }), 3000);
        }, maxMs);
        say('listening');
        const r = await P.start({ language: lang, maxResults: 5, partialResults: false, popup: false });
        const alts = clean(r && r.matches);
        return finish(alts.length ? { alts } : { error: 'nospeech' });
      }
      // 아이폰: 스스로 끝내지 않으므로, 말이 멈추고 조용하면 여기서 끝냄
      let last = [],
        quiet = 0,
        closing = false;
      const end = () => finish(last.length ? { alts: last } : { error: 'nospeech' });
      const close = () => {
        if (closing) return;
        closing = true;
        say('thinking');
        try {
          Promise.resolve(P.stop()).catch(() => {});
        } catch (_) {}
        later(end, 900);
      };
      stopFn = abort => {
        if (abort) {
          try {
            Promise.resolve(P.stop()).catch(() => {});
          } catch (_) {}
        } else close();
      };
      try {
        handles.push(
          P.addListener('partialResults', e => {
            const a = clean(e && e.matches);
            if (!a.length) return;
            last = a;
            part(a[0]);
            if (!closing) {
              say('speaking');
              clearTimeout(quiet);
              quiet = later(close, silenceMs);
            }
          }),
        );
        handles.push(
          P.addListener('listeningState', e => {
            if (e && e.status === 'stopped' && !closing) {
              closing = true;
              later(end, 700);
            }
          }),
        );
      } catch (_) {}
      await P.start({ language: lang, maxResults: 5, partialResults: true, popup: false });
      if (ended) {
        try {
          Promise.resolve(P.stop()).catch(() => {});
        } catch (_) {}
        return;
      }
      say('listening');
      later(() => {
        if (!last.length) close();
      }, firstMs);
      later(close, maxMs);
    } catch (e) {
      finish({ error: errName(e) });
    }
  })();
  return ctl;
}

// 오류 이름 → 보여 줄 말
export function speechErrorText(code, kind) {
  return (
    {
      nospeech: '말소리를 못 들었어요. 마이크를 누르고 다시 말해 주세요.',
      denied:
        kind === 'web'
          ? '마이크를 쓸 수 없어요. 브라우저에서 이 사이트의 마이크를 허용해 주세요.'
          : '마이크 권한이 꺼져 있어요. 휴대폰 설정 > 앱 > Gia > 권한에서 마이크(와 음성 인식)를 켜 주세요.',
      nomic: '마이크를 찾지 못했어요.',
      network: '음성 인식에 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.',
      busy: '통화 중이거나 다른 앱이 마이크를 쓰고 있으면 쓸 수 없어요. 잠깐 뒤에 다시 눌러 주세요.',
      unavailable: '이 기기에서는 음성 인식을 쓸 수 없어요. 글로 써 주세요.',
      cancel: '',
    }[code] ?? '음성 인식이 잘 안 됐어요. 다시 눌러 주세요.'
  );
}
