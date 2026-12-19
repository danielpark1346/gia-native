import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExifDate, exifTimeFromBytes, mvhdTimeFromBytes, captureTime } from '../src/data/mediaTime.js';

// 최소 EXIF(TIFF) 만들기: IFD0 → ExifIFD(0x8769) → DateTimeOriginal(0x9003) [+ OffsetTimeOriginal 0x9011]
function makeExif({ le = true, date = '2026:12:19 14:03:22', off = null, prefix = [0xff, 0xd8, 0xff, 0xe1, 0, 0] } = {}) {
  const tiff = []; const w16 = v => le ? tiff.push(v & 255, v >> 8) : tiff.push(v >> 8, v & 255);
  const w32 = v => le ? tiff.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24) : tiff.push(v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255);
  tiff.push(...(le ? [0x49, 0x49] : [0x4d, 0x4d])); w16(42); w32(8);
  // IFD0: 항목 1개 (ExifIFD 위치)
  w16(1); w16(0x8769); w16(4); w32(1); w32(26); w32(0);
  // ExifIFD @26
  const n = off ? 2 : 1; w16(n);
  const dataAt = 26 + 2 + n * 12 + 4;
  w16(0x9003); w16(2); w32(20); w32(dataAt);
  if (off) { w16(0x9011); w16(2); w32(7); w32(dataAt + 20); }
  w32(0);
  for (const c of date) tiff.push(c.charCodeAt(0)); tiff.push(0);
  if (off) { for (const c of off) tiff.push(c.charCodeAt(0)); tiff.push(0); }
  return new Uint8Array([...prefix, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0, 0, 0, 0]);
}

test('EXIF 날짜 문자열', () => {
  assert.equal(parseExifDate('2026:12:19 14:03:22', '+09:00'), Date.UTC(2026, 11, 19, 5, 3, 22));
  assert.equal(parseExifDate('2026:12:19 14:03:22'), new Date(2026, 11, 19, 14, 3, 22).getTime());
  assert.equal(parseExifDate('0000:00:00 00:00:00'), null);
  assert.equal(parseExifDate('1990:01:01 00:00:00'), null);   // 너무 옛날 = 잘못된 값
  assert.equal(parseExifDate(''), null);
});

test('JPEG EXIF (작은끝·큰끝, 시간대 있음/없음)', () => {
  assert.equal(exifTimeFromBytes(makeExif({ off: '+09:00' })), Date.UTC(2026, 11, 19, 5, 3, 22));
  assert.equal(exifTimeFromBytes(makeExif({ le: false, off: '+09:00' })), Date.UTC(2026, 11, 19, 5, 3, 22));
  assert.equal(exifTimeFromBytes(makeExif()), new Date(2026, 11, 19, 14, 3, 22).getTime());
  assert.equal(exifTimeFromBytes(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])), null);
});

test('HEIC처럼 앞에 다른 바이트가 있어도 찾음', () => {
  assert.equal(exifTimeFromBytes(makeExif({ prefix: new Array(5000).fill(7), off: '+00:00' })), Date.UTC(2026, 11, 19, 14, 3, 22));
});

test('영상 mvhd creation_time (v0, v1)', () => {
  const secs = Math.floor(Date.UTC(2026, 5, 1, 3, 0, 0) / 1000) + 2082844800;
  const v0 = new Uint8Array(64); v0.set([0x6d, 0x76, 0x68, 0x64], 10); new DataView(v0.buffer).setUint32(10 + 8, secs);
  assert.equal(mvhdTimeFromBytes(v0), Date.UTC(2026, 5, 1, 3, 0, 0));
  const v1 = new Uint8Array(64); v1.set([0x6d, 0x76, 0x68, 0x64, 1], 10); new DataView(v1.buffer).setBigUint64(10 + 8, BigInt(secs));
  assert.equal(mvhdTimeFromBytes(v1), Date.UTC(2026, 5, 1, 3, 0, 0));
  const zero = new Uint8Array(64); zero.set([0x6d, 0x76, 0x68, 0x64], 10);   // 0 = 기록 없음
  assert.equal(mvhdTimeFromBytes(zero), null);
});

test('파일(Blob) 통째로', async () => {
  const f = new Blob([makeExif({ off: '+09:00' })], { type: 'image/jpeg' });
  assert.equal(await captureTime(f), Date.UTC(2026, 11, 19, 5, 3, 22));
  assert.equal(await captureTime(new Blob([new Uint8Array(100)], { type: 'image/png' })), null);
});
