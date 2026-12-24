/* 앨범에 사진 한꺼번에 추가 (피드에는 안 보이는 '앨범 전용' 게시물, 찍은 날마다 하나)
   - 고른 파일을 하나씩 살펴봄: 찍은 시각·위치·지문(이미 올린 사진인지)
   - 뒤에서 두 장씩 올림. 끊기면 기다렸다 다시, 앱이 꺼졌다 켜지면 남은 것부터 이어서
   바깥 의존은 createBulk(deps)로 받음 → 따로 시험 가능 (test/bulkUpload.test.mjs)
   deps: { db, upload(item, file, dir): {path, kind, ...사진 줄}, uid(), fam(), dkey(ms), onChange(), onDone({n, fail}), store?, wait?(ms), ready?(): 지금 올려도 되는지, now?() } */
export const BULK_MAX = 100;
const KEEP_FILE = 60 * 1048576; // 이보다 큰 영상은 폰에 따로 보관하지 않음(저장 공간) → 앱이 꺼지면 다시 골라야 함
const EXPIRE = 7 * 864e5;

// 파일 지문: 크기 + 앞뒤 조각 (파일 전체를 읽지 않음). 만들 수 없으면 null
export async function fileKey(file) {
  try {
    const n = 128 << 10,
      a = await file.slice(0, n).arrayBuffer(),
      b = file.size > n ? await file.slice(Math.max(n, file.size - n)).arrayBuffer() : new ArrayBuffer(0);
    const all = new Uint8Array(a.byteLength + b.byteLength);
    all.set(new Uint8Array(a));
    all.set(new Uint8Array(b), a.byteLength);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
    return file.size.toString(36) + '-' + [...h.slice(0, 16)].map(x => x.toString(16).padStart(2, '0')).join('');
  } catch (_) {
    return null;
  }
}

// n개씩 동시에
export async function pool(list, n, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (i < list.length) {
        const k = i++;
        await fn(list[k], k);
      }
    }),
  );
}

// 고른 파일 살펴보기 → [{ file, key, t(찍은 시각 ms|null), loc, dup }] (고른 순서 그대로)
export async function scanFiles(files, { captureTime, captureLocation, existing, onStep }) {
  const out = new Array(files.length);
  let done = 0;
  await pool([...files], 3, async (file, i) => {
    const key = await fileKey(file),
      t = await captureTime(file),
      g = await captureLocation(file);
    out[i] = { file, key, t: t || null, loc: g ? { lat: g.lat, lng: g.lng } : {}, dup: false };
    onStep && onStep(++done, files.length);
  });
  const seen = new Set();
  let have = new Set();
  try {
    have = new Set(await existing([...new Set(out.map(x => x.key).filter(Boolean))]));
  } catch (_) {}
  out.forEach(x => {
    if (!x.key) return;
    if (have.has(x.key) || seen.has(x.key)) x.dup = true;
    seen.add(x.key);
  });
  return out;
}

export function createBulk(deps) {
  const wait = deps.wait || (ms => new Promise(r => setTimeout(r, ms))),
    ready = deps.ready || (() => true),
    now = deps.now || Date.now,
    store = deps.store || null;
  let job = null,
    running = false,
    files = new Map(),
    gone = false; // gone: 사용자가 그만둠
  const posts = new Map(); // 날짜 → 게시물 만들기(동시에 두 번 안 만들게)

  const counts = () => {
    const c = { total: 0, done: 0, fail: 0, miss: 0 };
    if (job) {
      c.total = job.items.length;
      job.items.forEach(x => {
        if (x.s === 'done') c.done++;
        else if (x.s === 'fail') c.fail++;
        else if (x.s === 'miss') c.miss++;
      });
    }
    return c;
  };
  const state = () => (job ? { ...counts(), running, waiting: running && !ready() } : null);
  const save = () => {
    if (store && job) store.saveJob(job).catch(() => {});
  };

  async function existing(keys) {
    const out = [];
    for (let i = 0; i < keys.length; i += 50) {
      const { data, error } = await deps.db.postPhotos.selectSrcKeys(keys.slice(i, i + 50));
      if (error) throw error;
      (data || []).forEach(r => out.push(r.src_key));
    }
    return out;
  }
  function postOf(day) {
    if (job.days[day]) return Promise.resolve(job.days[day]);
    if (!posts.has(day)) {
      const j = job;
      const p = deps.db.posts
        .insertSingle({
          taken_on: day,
          album_only: true,
          batch_id: j.id,
          category: 'baby',
          tags: [],
          caption: null,
          max_chon: j.vis.max_chon,
          vis_side: j.vis.vis_side,
          allow_phones: j.vis.allow_phones,
          poll: null,
        })
        .then(({ data, error }) => {
          if (error) throw error;
          j.days[day] = data.id;
          save();
          return data.id;
        });
      posts.set(day, p);
      p.catch(() => posts.delete(day));
    }
    return posts.get(day);
  }
  async function one(it) {
    const file = files.get(it.i) || (store ? await store.getFile(job.id, it.i).catch(() => null) : null);
    if (!file) {
      it.s = 'miss';
      return;
    }
    for (let n = 0; ; n++) {
      while (!ready() && !gone) await wait(2000); // 인터넷이 끊겼거나 화면이 꺼져 있으면 기다림
      if (gone) return;
      try {
        it.row ||= await deps.upload(it, file, `${job.uid}/${it.day}`); // 파일은 올라갔는데 기록만 실패했으면 파일은 다시 안 올림
        const pid = await postOf(it.day);
        const { error } = await deps.db.postPhotos.insert([
          { ...it.row, ...it.loc, sort: it.i, taken_at: it.t ? new Date(it.t).toISOString() : null, src_key: it.key || null, post_id: pid },
        ]);
        if (error) throw error;
        it.s = 'done';
        delete it.row;
        break;
      } catch (e) {
        if (!ready()) {
          n--;
          continue;
        }
        if (n >= 2) {
          it.s = 'fail';
          it.err = String((e && e.message) || e).slice(0, 120);
          break;
        }
        await wait(1500 * (n + 1) * (n + 1));
      }
    }
    if (it.s === 'done') {
      files.delete(it.i);
      if (store) store.dropFile(job.id, it.i).catch(() => {});
    }
  }
  async function run() {
    if (running || !job) return;
    running = true;
    gone = false;
    deps.onChange();
    const j = job;
    try {
      await pool(
        j.items.filter(x => x.s === 'wait'),
        2,
        async it => {
          if (gone) return;
          await one(it);
          if (gone) return;
          save();
          deps.onChange();
        },
      );
    } finally {
      running = false;
    }
    if (gone || job !== j) return;
    const c = counts();
    if (c.done) {
      try {
        await deps.db.rpc.albumBatchDone({ p_batch: j.id });
      } catch (_) {}
    }
    if (!c.fail && !c.miss) await clear();
    deps.onChange();
    deps.onDone({ n: c.done, fail: c.fail, miss: c.miss });
  }
  async function clear() {
    const id = job && job.id;
    job = null;
    files = new Map();
    posts.clear();
    if (store && id) await store.clear().catch(() => {});
  }

  // list: scanFiles 결과 중 올릴 것, dayFor(x): 그 사진의 날짜
  async function start(list, vis, fallbackDay) {
    if (running) return false;
    if (job) await clear();
    job = {
      id: crypto.randomUUID(),
      uid: deps.uid(),
      fam: deps.fam(),
      at: now(),
      vis,
      days: {},
      items: list.slice(0, BULK_MAX).map((x, i) => ({ i, key: x.key, t: x.t, loc: x.loc || {}, day: x.t ? deps.dkey(x.t) : fallbackDay, s: 'wait' })),
    };
    list.slice(0, BULK_MAX).forEach((x, i) => files.set(i, x.file));
    const j = job;
    if (store) {
      save();
      (async () => {
        for (const [i, f] of [...files]) {
          if (job !== j) return;
          if (f.size <= KEEP_FILE && j.items[i].s === 'wait') {
            try {
              await store.putFile(j.id, i, f);
              if (job !== j || j.items[i].s === 'done') await store.dropFile(j.id, i);
            } catch (_) {
              return;
            }
          }
        }
      })();
    }
    run();
    return true;
  }
  // 앱이 다시 켜졌을 때: 같은 사람·같은 스페이스의 남은 것만 이어서
  async function resume() {
    if (job || !store) return false;
    let j = null;
    try {
      j = await store.loadJob();
    } catch (_) {}
    if (!j || job) return false;
    if (now() - j.at > EXPIRE) {
      await store.clear().catch(() => {});
      return false;
    }
    if (j.uid !== deps.uid() || j.fam !== deps.fam()) return false;
    job = j;
    job.items.forEach(x => {
      if (x.s === 'fail') x.s = 'wait';
    });
    try {
      const have = new Set(await existing(job.items.filter(x => x.s === 'wait' && x.key).map(x => x.key)));
      job.items.forEach(x => {
        if (x.s === 'wait' && have.has(x.key)) x.s = 'done';
      });
    } catch (_) {} // 꺼지기 직전에 올라간 것
    run();
    return true;
  }
  function retry() {
    if (!job || running) return;
    job.items.forEach(x => {
      if (x.s === 'fail') x.s = 'wait';
    });
    run();
  }
  async function dismiss() {
    gone = true;
    const had = job && job.items.some(x => x.s === 'done'),
      id = job && job.id,
      mid = running;
    await clear();
    deps.onChange();
    if (mid && had) {
      try {
        await deps.db.rpc.albumBatchDone({ p_batch: id });
      } catch (_) {}
    }
  }
  return { start, resume, retry, dismiss, state, existing };
}

/* 앱이 꺼져도 남은 사진을 이어 올리게 폰 안에 잠깐 보관 (올라간 사진은 바로 지움) */
export function idbStore(name = 'gia_bulk') {
  let dbp = null;
  const open = () =>
    dbp ||
    (dbp = new Promise((ok, no) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('job');
        r.result.createObjectStore('files');
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => {
        dbp = null;
        no(r.error);
      };
    }));
  const tx = async (st, mode, fn) => {
    const d = await open();
    return new Promise((ok, no) => {
      const t = d.transaction(st, mode),
        q = fn(t.objectStore(st));
      t.oncomplete = () => ok(q && q.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };
  return {
    saveJob: j => tx('job', 'readwrite', s => s.put(JSON.parse(JSON.stringify(j)), 'cur')),
    loadJob: () => tx('job', 'readonly', s => s.get('cur')),
    putFile: (id, i, f) => tx('files', 'readwrite', s => s.put(f, id + ':' + i)),
    getFile: (id, i) => tx('files', 'readonly', s => s.get(id + ':' + i)),
    dropFile: (id, i) => tx('files', 'readwrite', s => s.delete(id + ':' + i)),
    clear: async () => {
      await tx('job', 'readwrite', s => s.clear());
      await tx('files', 'readwrite', s => s.clear());
    },
  };
}
