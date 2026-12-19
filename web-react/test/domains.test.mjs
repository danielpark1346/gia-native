// 가족·스토리·공구·채팅 표 시험
import test from 'node:test';
import assert from 'node:assert/strict';
import { indexMembers, pickBaby, createFamilyData } from '../src/data/familyData.js';
import { tallyStories, createStoryData } from '../src/data/storyData.js';
import { splitShop } from '../src/data/feedData.js';
import { readsIndex, reactionsIndex } from '../src/data/chatSync.js';

test('회원: 같은 전화번호는 별명 있는 쪽이 대표, 옛 계정도 전화번호로 연결', () => {
  const ix = indexMembers([{ user_id: 'u1', phone: 'P', nickname: '' }, { user_id: 'u2', phone: 'P', nickname: '엄마' }, { user_id: 'u3', phone: null }], [{ user_id: 'old', phone: 'P' }]);
  assert.equal(ix.memByPhone.P.user_id, 'u2'); assert.equal(ix.phoneOf.old, 'P'); assert.equal(ix.phoneOf.u3, undefined); assert.equal(Object.keys(ix.members).length, 3);
});
test('아기 고르기: 저장한 아기가 있으면 그 아기, 없으면 첫 아기', () => {
  assert.equal(pickBaby([{ id: 'a' }, { id: 'b' }], 'b'), 'b'); assert.equal(pickBaby([{ id: 'a' }], 'z'), 'a'); assert.equal(pickBaby([], 'z'), null);
});
test('회원 불러오기: 내 정보 합치기 + 사진 서명 + 순서', async () => {
  const order = [], st = { me: { user_id: 'u2', x: 1 } }, signed = [];
  const db = { members: { select: async () => (order.push('members'), { data: [{ user_id: 'u2', phone: 'P', nickname: '엄마', avatar_path: 'a.jpg' }] }) },
    rpc: { uidPhoneMap: async () => (order.push('map'), { data: [{ user_id: 'old', phone: 'P' }] }) } };
  await createFamilyData({ db, st, sign: async p => signed.push(...p) }).loadMembers();
  assert.deepEqual(order, ['members', 'map']); assert.equal(st.me.nickname, '엄마'); assert.equal(st.me.x, 1); assert.equal(st.phoneOf.old, 'P'); assert.deepEqual(signed, ['a.jpg']);
});
test('스토리: 좋아요·댓글 수와 내가 누른 것', () => {
  const t = tallyStories('me', [{ story_id: 's1', user_id: 'me' }, { story_id: 's1', user_id: 'x' }], [{ story_id: 's2' }]);
  assert.equal(t.likeCnt.s1, 2); assert.ok(t.liked.has('s1')); assert.equal(t.cmtCnt.s2, 1);
});
test('스토리 불러오기: 실패해도 빈 값으로 안전하게', async () => {
  const st = { me: { user_id: 'me' } };
  await createStoryData({ db: { stories: { selectByExpiresAtGt: async () => { throw new Error('x'); } } }, st, sign: async () => {}, signThumbs: async () => {} }).load();
  assert.deepEqual(st.stories, []); assert.ok(st.storySeen instanceof Set);
});
test('공구·쿠팡: 고정 상품은 안 본 사람에게만 맨 앞', () => {
  const all = [{ id: 'g', kind: 'gonggu' }, { id: 'c1', kind: 'coupang', image_url: 'x', sort: 1 }, { id: 'pin', kind: 'coupang', image_url: 'x', sort: -1 }, { id: 'noimg', kind: 'coupang' }];
  let r = splitShop(all, [], () => 0.5); assert.deepEqual(r.gg.map(g => g.id), ['g']); assert.equal(r.cp[0].id, 'pin'); assert.equal(r.cpPin, 'pin'); assert.equal(r.cp.length, 2);
  r = splitShop(all, ['pin'], () => 0.5); assert.equal(r.cpPin, null);
});
test('채팅 표', () => {
  assert.deepEqual(readsIndex([{ room: 'family', user_id: 'u', last_read_id: 5 }]), { family: { u: 5 } });
  assert.equal(reactionsIndex([{ message_id: 1 }, { message_id: 1 }])[1].length, 2);
});
import { countUnseen, createNotiData } from '../src/data/notiData.js';
test('알림: 지금 가족 탭별 개수, 탭 열면 그 탭만 읽음(지운 게 있을 때만 서버)', async () => {
  const notis = [{ id: 1, family_id: 'f1', section: 'album' }, { id: 2, family_id: 'f1', section: 'chat' }, { id: 3, family_id: 'f2', section: 'album' }];
  assert.deepEqual(countUnseen(notis, 'f1'), { unseen: { album: 1, chat: 1 }, extra: 3 });
  const calls = [], st = { me: { family_id: 'f1' }, notis: [...notis] }; let redraw = 0;
  const nd = createNotiData({ db: { rpc: { readNotisSection: async a => calls.push(a), readNoti: async a => calls.push(a) } }, st, famId: () => 'f1', onChange: () => redraw++ });
  await nd.readSection('album'); await nd.readSection('album');
  assert.deepEqual(calls, [{ p_family: 'f1', p_section: 'album' }]); assert.deepEqual(st.notis.map(n => n.id), [2, 3]); assert.equal(st.extra, 2); assert.equal(redraw, 2);
  await nd.readOne(2); assert.deepEqual(calls[1], { p_id: 2 }); assert.deepEqual(st.unseen, {});
});
