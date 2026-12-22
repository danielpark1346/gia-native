// 피드 데이터 계층 시험
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeedData, PAGE } from '../src/data/feedData.js';

function fake(rows) {
  const calls = [];
  const chain = (name, result) => { const o = { eq: (...a) => (calls.push(name + '.eq' + JSON.stringify(a)), o), order: (...a) => (calls.push(name + '.order' + JSON.stringify(a)), o), range: async (f, t) => (calls.push(`${name}.range(${f},${t})`), { data: result(f, t), error: null }) }; return o; };
  const db = {
    posts: { select: () => chain('posts', (f, t) => rows.slice(f, t + 1).map(r => ({ ...r, post_comments: [{ count: 2 }] }))) },
    postVotes: { selectByPostIdIn: async ids => (calls.push('votes' + JSON.stringify(ids)), { data: [{ post_id: ids[0], option_id: 'o1', user_id: 'u-mom' }] }),
      deleteByPostIdOptionIdUserId: async (...a) => calls.push('vdel1' + JSON.stringify(a)), deleteByPostIdUserId: async (...a) => calls.push('vdelAll' + JSON.stringify(a)),
      insert: async r => (calls.push('vins' + JSON.stringify(r)), { error: null }) },
    postLikes: { deleteByPostIdUserId: async (...a) => calls.push('ldel' + JSON.stringify(a)), insert: async r => calls.push('lins' + JSON.stringify(r)) },
    postComments: { selectByPostId: async id => (calls.push('cmts:' + id), { data: [{ id: 'c1' }, { id: 'c2' }] }) },
    rpc: { memberStats: async () => ({ data: { cmt: { 'u-me': 3 } }, error: null }) },
  };
  const st = { postsRaw: [], postsHasMore: false }, changed = [], toasts = [];
  const phone = { 'u-me': 'P1', 'u-me-old': 'P1', 'u-mom': 'P2' };
  const fd = createFeedData({ db, st, me: () => ({ user_id: 'u-me', phone: 'P1' }), personOf: u => phone[u], onChange: id => changed.push(id), toast: m => toasts.push(m) });
  return { fd, st, calls, changed, toasts };
}
const posts = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, post_photos: [], post_likes: [], poll: i === 0 ? { multi: false } : null }));

test('첫 페이지: PAGE개, 댓글은 개수만, 투표는 따로 받음', async () => {
  const { fd, st, calls } = fake(posts(30)); await fd.fetchPage({ view: 'feed' });
  assert.equal(st.postsRaw.length, PAGE); assert.equal(st.postsHasMore, true);
  assert.equal(st.postsRaw[0]._cmtN, 2); assert.deepEqual(st.postsRaw[0].post_comments, []); assert.equal(st.postsRaw[0].post_votes.length, 1);
  assert.deepEqual(calls.slice(0, 3), ['posts.eq["album_only",false]', 'posts.order["created_at",{"ascending":false}]', `posts.range(0,${PAGE - 1})`]);
});
test('앨범은 찍은 날짜순, 더 받기는 이어 붙이고 끝을 앎', async () => {
  const { fd, st, calls } = fake(posts(30)); await fd.fetchPage({ view: 'grid' }); await fd.fetchPage({ more: true, view: 'grid' });
  assert.ok(calls[0].startsWith('posts.order["taken_on"')); assert.equal(st.postsRaw.length, 30); assert.equal(st.postsHasMore, false);
  assert.equal(await fd.fetchPage({ more: true }), null);   // 더 없음
});
test('좋아요: 먼저 화면, 다른 기기에서 누른 것도 내 것으로', async () => {
  const { fd, calls, changed } = fake([]); const p = { id: 'p1', post_likes: [{ user_id: 'u-me-old' }] };
  assert.ok(fd.iLiked(p.post_likes)); await fd.toggleLike(p, true); assert.equal(calls.length, 0);   // 이미 누름 + 강제 켜기 → 아무것도 안 함
  await fd.toggleLike(p); assert.deepEqual(p.post_likes, []); assert.deepEqual(changed, ['p1']); assert.equal(calls[0], 'ldel["p1","u-me"]');
  await fd.toggleLike(p); assert.deepEqual(p.post_likes, [{ user_id: 'u-me' }]); assert.equal(calls[1], 'lins{"post_id":"p1"}');
});
test('투표: 하나만 고르는 투표는 이전 표를 지우고 새로, 같은 칸은 취소', async () => {
  const { fd, calls } = fake([]); const p = { id: 'p1', poll: { multi: false }, post_votes: [{ option_id: 'a', user_id: 'u-me' }, { option_id: 'a', user_id: 'u-mom' }] };
  await fd.toggleVote(p, 'b'); assert.deepEqual(calls, ['vdelAll["p1","u-me"]', 'vins{"post_id":"p1","option_id":"b"}']);
  assert.deepEqual(p.post_votes.map(v => v.option_id + v.user_id), ['au-mom', 'bu-me']);
  await fd.toggleVote(p, 'b'); assert.equal(calls[2], 'vdel1["p1","b","u-me"]'); assert.deepEqual(p.post_votes.map(v => v.user_id), ['u-mom']);
});
test('댓글: 한 번만 받음', async () => {
  const { fd, calls } = fake([]); const p = { id: 'p1' }; await fd.loadComments(p); await fd.loadComments(p);
  assert.equal(p._cmtN, 2); assert.deepEqual(calls, ['cmts:p1']);
});
test('통계', async () => { const { fd, st } = fake([]); await fd.loadStats(); assert.deepEqual(st.cmtByUid, { 'u-me': 3 }); });

test('받는 사이에 목록이 다른 보기 것으로 바뀌면 받은 결과를 버림', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const o = { eq: () => o, order: () => o, range: async () => { await gate; return { data: [{ id: 'x', post_comments: [{ count: 0 }] }], error: null }; } };
  const st = { postsRaw: [{ id: 'old' }], postsHasMore: false };
  const fd = createFeedData({ db: { posts: { select: () => o }, postVotes: { selectByPostIdIn: async () => ({ data: [] }) } }, st, me: () => ({}), personOf: u => u, onChange: () => {}, toast: () => {} });
  const p = fd.fetchPage({ view: 'feed' }); const other = [{ id: 'grid1' }]; st.postsRaw = other; release();
  assert.equal(await p, null); assert.equal(st.postsRaw, other);
});
