/* 서버 요청 모음: 알림
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createPush(sb) {
  return {
    // 표 push_subscriptions
    pushSubscriptions: {
      updateByUserIdEndpointLike: (a0, a1) => sb().from('push_subscriptions').update(a0).eq('user_id', a1).like('endpoint', 'native:%'),
      updateByEndpoint: (a0, a1) => sb().from('push_subscriptions').update(a0).eq('endpoint', a1),
      deleteByEndpoint: (a0) => sb().from('push_subscriptions').delete().eq('endpoint', a0),
    },
    // 서버 함수(rpc)
    rpc: {
      myNotis: () => sb().rpc('my_notis'),
      savePushSub: (a0) => sb().rpc('save_push_sub', a0),
    },
  };
}
