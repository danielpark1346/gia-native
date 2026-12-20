// 아이폰 원본 사진(HEIC)에서 찍은 시각 읽기 (v378)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { captureTime } from '../src/data/mediaTime.js';

const heic = readFileSync(new URL('./fixtures/taken.heic', import.meta.url));   // EXIF 2026:11:03 14:05:09 +09:00

test('HEIC 사진의 찍은 시각(시간대 포함)', async () => {
  const t = await captureTime(new File([heic], 'IMG_0001.HEIC', { type: 'image/heic' }));
  assert.equal(new Date(t).toISOString(), '2026-11-03T05:05:09.000Z');
});

test('찍은 시각 정보가 파일 뒤쪽(256KB 넘어)에 있어도 찾음', async () => {
  const pad = new Uint8Array(400 << 10);
  const t = await captureTime(new File([pad, heic], 'IMG_0002.HEIC', { type: 'image/heic' }));
  assert.equal(new Date(t).toISOString(), '2026-11-03T05:05:09.000Z');
});

test('정보 없는 사진은 null', async () => {
  assert.equal(await captureTime(new File([new Uint8Array(1000)], 'x.jpg', { type: 'image/jpeg' })), null);
});

// 아이폰 영상: 앱에 넘길 때 복사본이 되어 mvhd 시각은 '넘긴 시각' → 메타데이터의 진짜 촬영 시각을 먼저 봄 (v378)
test('아이폰 영상은 com.apple.quicktime.creationdate(촬영 시각)를 씀', async () => {
  const enc = new TextEncoder();
  // mvhd(넘긴 시각: 2026-12-20 08:30:16 UTC) + 메타데이터(촬영: 2026-12-19 20:57:43 +09:00)
  const mvhd = new Uint8Array(32); mvhd.set(enc.encode('mvhd'), 4); new DataView(mvhd.buffer).setUint32(12, Math.floor(Date.UTC(2026, 11, 20, 8, 30, 16) / 1000) + 2082844800);
  const meta = enc.encode('..keys..mdtacom.apple.quicktime.creationdate..ilst..data....2026-12-19T20:57:43+0900..');
  const t = await captureTime(new File([mvhd, meta], 'IMG_1.MOV', { type: 'video/quicktime' }));
  assert.equal(new Date(t).toISOString(), '2026-12-19T11:57:43.000Z');
});
test('메타데이터 없는 영상은 mvhd 시각', async () => {
  const mvhd = new Uint8Array(32); mvhd.set(new TextEncoder().encode('mvhd'), 4); new DataView(mvhd.buffer).setUint32(12, Math.floor(Date.UTC(2026, 11, 1, 3, 0, 0) / 1000) + 2082844800);
  const t = await captureTime(new File([mvhd], 'a.mp4', { type: 'video/mp4' }));
  assert.equal(new Date(t).toISOString(), '2026-12-01T03:00:00.000Z');
});
