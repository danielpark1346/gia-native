// 사진·영상 파일 안에 적힌 '찍은 시각' 읽기 (서버·라이브러리 없이 앞/뒤 일부 바이트만 읽음)
// - 사진(JPEG·HEIC): EXIF DateTimeOriginal (+ OffsetTimeOriginal 있으면 그 시간대). 없으면 DateTime.
//   시간대 표시가 없으면 '찍은 곳 현지 시각'이므로 폰의 시간대로 해석.
// - 영상(MP4·MOV): mvhd 상자의 creation_time (UTC, 1904년 기준 초)
// 못 읽으면 null → 부르는 쪽이 파일 수정 시각 등으로 대신함.

const MIN = Date.UTC(2000, 0, 1),
  maxT = () => Date.now() + 2 * 864e5;
const ok = t => (Number.isFinite(t) && t >= MIN && t <= maxT() ? t : null);

// "2026:12:19 14:03:22" (+ "+09:00") → ms
export function parseExifDate(s, off) {
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(s || '').trim());
  if (!m) return null;
  const [y, mo, d, h, mi, se] = m.slice(1).map(Number);
  if (!y || !mo || !d) return null;
  const o = /^([+-])(\d{2}):?(\d{2})$/.exec(String(off || '').trim());
  if (o) return ok(Date.UTC(y, mo - 1, d, h, mi, se) - (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]) * 60000);
  return ok(new Date(y, mo - 1, d, h, mi, se).getTime()); // 시간대 없음 → 현지 시각
}

// TIFF(EXIF) 덩어리에서 날짜 태그 읽기. buf: Uint8Array, at: TIFF 머리 위치
export function readTiffDate(buf, at) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (at + 8 > buf.length) return null;
  const le = buf[at] === 0x49 && buf[at + 1] === 0x49;
  if (!le && !(buf[at] === 0x4d && buf[at + 1] === 0x4d)) return null;
  const u16 = p => dv.getUint16(p, le),
    u32 = p => dv.getUint32(p, le);
  const str = (p, n) => {
    let s = '';
    for (let i = 0; i < n && p + i < buf.length; i++) {
      const c = buf[p + i];
      if (!c) break;
      s += String.fromCharCode(c);
    }
    return s;
  };
  const ifd = off => {
    // 태그 → 문자열 값 / 하위 IFD 위치
    const out = {};
    const p = at + off;
    if (p + 2 > buf.length) return out;
    const n = u16(p);
    if (n > 500) return out;
    for (let i = 0; i < n; i++) {
      const e = p + 2 + i * 12;
      if (e + 12 > buf.length) break;
      const tag = u16(e),
        type = u16(e + 2),
        cnt = u32(e + 4);
      if (type === 2) out[tag] = str(cnt <= 4 ? e + 8 : at + u32(e + 8), cnt);
      else if (type === 4 || type === 13) out[tag] = u32(e + 8);
    }
    return out;
  };
  const i0 = ifd(u32(at + 4));
  const ex = i0[0x8769] ? ifd(i0[0x8769]) : {};
  return parseExifDate(ex[0x9003], ex[0x9011]) ?? parseExifDate(ex[0x9004], ex[0x9012]) ?? parseExifDate(i0[0x0132], ex[0x9010]);
}

// EXIF GPS (태그 0x8825): 위도·경도 = 도/분/초 분수 3개 + N/S·E/W
export function readTiffGps(buf, at) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (at + 8 > buf.length) return null;
  const le = buf[at] === 0x49 && buf[at + 1] === 0x49;
  if (!le && !(buf[at] === 0x4d && buf[at + 1] === 0x4d)) return null;
  const u16 = p => dv.getUint16(p, le),
    u32 = p => dv.getUint32(p, le);
  const entries = off => {
    const p = at + off,
      out = {};
    if (p + 2 > buf.length) return out;
    const n = u16(p);
    if (n > 500) return out;
    for (let i = 0; i < n; i++) {
      const e = p + 2 + i * 12;
      if (e + 12 > buf.length) break;
      out[u16(e)] = { type: u16(e + 2), cnt: u32(e + 4), e };
    }
    return out;
  };
  const i0 = entries(u32(at + 4)),
    g = i0[0x8825];
  if (!g) return null;
  const gps = entries(u32(g.e + 8));
  const ref = t => (t && t.type === 2 ? String.fromCharCode(buf[t.e + 8]) : '');
  const dms = t => {
    if (!t || t.type !== 5 || t.cnt < 3) return null;
    const p = at + u32(t.e + 8);
    if (p + 24 > buf.length) return null;
    const r = k => {
      const d = u32(p + k * 8 + 4);
      return d ? u32(p + k * 8) / d : 0;
    };
    return r(0) + r(1) / 60 + r(2) / 3600;
  };
  let lat = dms(gps[2]),
    lng = dms(gps[4]);
  if (lat == null || lng == null || (!lat && !lng)) return null;
  if (ref(gps[1]) === 'S') lat = -lat;
  if (ref(gps[3]) === 'W') lng = -lng;
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null;
}
export function exifGpsFromBytes(buf) {
  for (let i = 0; i + 10 < buf.length; i++) {
    if (buf[i] === 0x45 && buf[i + 1] === 0x78 && buf[i + 2] === 0x69 && buf[i + 3] === 0x66 && buf[i + 4] === 0 && buf[i + 5] === 0) {
      const g = readTiffGps(buf, i + 6);
      if (g) return g;
    }
  }
  return null;
}
// 아이폰 영상 찍은 위치: com.apple.quicktime.location.ISO6709 = "+37.5123+127.1012+030.000/"
export function qtLocationFromBytes(buf) {
  const s = new TextDecoder('utf-8').decode(buf),
    k = s.indexOf('com.apple.quicktime.location.ISO6709');
  if (k < 0) return null;
  const re = /([+-]\d{1,2}\.\d{3,})([+-]\d{1,3}\.\d{3,})/g;
  re.lastIndex = k;
  const m = re.exec(s);
  if (!m || m.index > k + 65536) return null;
  const lat = +m[1],
    lng = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : null;
}

// 바이트 안에서 "Exif\0\0" 다음의 TIFF를 찾음 (JPEG APP1, HEIC Exif 항목 공통)
export function exifTimeFromBytes(buf) {
  for (let i = 0; i + 10 < buf.length; i++) {
    if (buf[i] === 0x45 && buf[i + 1] === 0x78 && buf[i + 2] === 0x69 && buf[i + 3] === 0x66 && buf[i + 4] === 0 && buf[i + 5] === 0) {
      const t = readTiffDate(buf, i + 6);
      if (t) return t;
    }
  }
  return null;
}

// 영상(아이폰): 'com.apple.quicktime.creationdate' 메타데이터 = 진짜 촬영 시각 (예: 2026-12-19T20:57:43+0900).
// 아이폰은 앱에 영상을 넘길 때 복사본을 만들어 mvhd 시각이 '넘긴 시각'이 되므로 이걸 먼저 봄
export function qtCreationDateFromBytes(buf) {
  const key = 'com.apple.quicktime.creationdate',
    k0 = key.charCodeAt(0);
  let found = false;
  for (let i = 0; i + key.length < buf.length && !found; i++) {
    if (buf[i] !== k0) continue;
    let j = 1;
    while (j < key.length && buf[i + j] === key.charCodeAt(j)) j++;
    if (j === key.length) found = true;
  }
  if (!found) return null;
  // 메타데이터 값들 중 날짜 모양 글자(YYYY-MM-DDTHH:MM:SS±HHMM)를 찾음
  let s = '';
  for (let i = 0; i < buf.length; i++) {
    const c = buf[i];
    s += c >= 32 && c < 127 ? String.fromCharCode(c) : '\u0001';
  }
  const re = /(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|[+-]\d{2}:?\d{2})?/g;
  let m;
  while ((m = re.exec(s))) {
    const [y, mo, d, h, mi, se] = m.slice(1, 7).map(Number),
      z = m[7];
    let t;
    if (!z) t = new Date(y, mo - 1, d, h, mi, se).getTime();
    else if (z === 'Z') t = Date.UTC(y, mo - 1, d, h, mi, se);
    else {
      const o = /^([+-])(\d{2}):?(\d{2})$/.exec(z);
      t = Date.UTC(y, mo - 1, d, h, mi, se) - (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]) * 60000;
    }
    if (ok(t)) return t;
  }
  return null;
}

// 영상: 'mvhd' 상자 찾기 → creation_time
export function mvhdTimeFromBytes(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  for (let i = 4; i + 24 < buf.length; i++) {
    if (buf[i] === 0x6d && buf[i + 1] === 0x76 && buf[i + 2] === 0x68 && buf[i + 3] === 0x64) {
      const ver = buf[i + 4];
      const secs = ver === 1 ? Number(dv.getBigUint64(i + 8)) : dv.getUint32(i + 8);
      const t = ok((secs - 2082844800) * 1000);
      if (t) return t;
    }
  }
  return null;
}

const slice = async (file, a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());

// 파일(File/Blob) → 찍은 시각(ms) 또는 null
export async function captureTime(file) {
  try {
    const type = String(file.type || ''),
      name = String(file.name || '').toLowerCase();
    const isVid = type.startsWith('video/') || /\.(mp4|mov|m4v|3gp)$/.test(name);
    if (isVid) {
      const head = await slice(file, 0, Math.min(file.size, 1 << 20));
      const tail = file.size > 1 << 20 ? await slice(file, Math.max(0, file.size - (4 << 20)), file.size) : null; // moov가 뒤에 있는 파일
      return (
        qtCreationDateFromBytes(head) ??
        (tail && qtCreationDateFromBytes(tail)) ??
        mvhdTimeFromBytes(head) ??
        (tail && mvhdTimeFromBytes(tail)) ??
        null
      );
    }
    const head = await slice(file, 0, Math.min(file.size, 256 << 10));
    let t = exifTimeFromBytes(head);
    if (!t && file.size > head.length && file.size <= 24 << 20) t = exifTimeFromBytes(await slice(file, 0, file.size)); // HEIC 등 정보가 뒤에 있는 사진
    return t;
  } catch (_) {
    return null;
  }
}

// 찍은 위치 { lat, lng } 또는 null
export async function captureLocation(file) {
  try {
    const type = String(file.type || ''),
      name = String(file.name || '').toLowerCase();
    const isVid = type.startsWith('video/') || /\.(mp4|mov|m4v|3gp)$/.test(name);
    if (isVid) {
      const head = await slice(file, 0, Math.min(file.size, 1 << 20));
      return (
        qtLocationFromBytes(head) ??
        (file.size > 1 << 20 ? qtLocationFromBytes(await slice(file, Math.max(0, file.size - (4 << 20)), file.size)) : null)
      );
    }
    const head = await slice(file, 0, Math.min(file.size, 256 << 10));
    let g = exifGpsFromBytes(head);
    if (!g && file.size > head.length && file.size <= 24 << 20) g = exifGpsFromBytes(await slice(file, 0, file.size));
    return g;
  } catch (_) {
    return null;
  }
}

// 여러 파일 → [시각|null] (순서 그대로)
export function captureTimes(files) {
  return Promise.all([...files].map(captureTime));
}
