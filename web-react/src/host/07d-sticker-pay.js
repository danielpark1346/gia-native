/* 이모티콘 결제 */
// ── 스토어 결제(1회 이용권). 부품: cordova-plugin-purchase(새 앱 빌드에만 있음). 결제가 진짜인지는 서버(iap-verify)가 애플·구글에 물어 확인한 뒤 이용권을 줌
const PAY = { init: null, wait: null, want: '', ids: {}, pf: null, price: {} }; // ids·price: me 나만 쓰기 · space 같이 쓰기 · up 같이 쓰기로 바꾸기
const payPf = () => {
  try {
    const C = window.Capacitor;
    const p = C && C.isNativePlatform && C.isNativePlatform() ? C.getPlatform() : null;
    return p === 'ios' || p === 'android' ? p : null;
  } catch (_) {
    return null;
  }
};
const payKind = id => Object.keys(PAY.ids).find(k => PAY.ids[k] === id);
const payDone = (r, kind) => {
  if (kind && PAY.want && kind !== PAY.want) return;
  const w = PAY.wait;
  PAY.wait = null;
  if (w) w(r);
}; // 지난번에 못 끝낸 다른 상품이 뒤늦게 확인된 것이면 지금 결제는 그대로 기다림
async function payVerify(t) {
  // 결제된 거래 하나 확인. 확인되면 끝내기(finish). 못 하면 끝내지 않고 둠 → 다음에 창을 열 때 다시 확인함(돈만 나가는 일 없음)
  const product = (t.products || []).map(p => p.id).find(payKind),
    kind = product && payKind(product);
  if (!kind) return;
  const tx = PAY.pf === 'ios' ? t.transactionId : (t.nativePurchase && t.nativePurchase.purchaseToken) || t.purchaseId;
  if (!tx) return;
  let d = null;
  for (let k = 0; k < 4; k++) {
    try {
      const r = await DB.rpc.iapVerify({ platform: PAY.pf, tx: String(tx), product });
      d = r && !r.error ? r.data : null;
    } catch (_) {}
    if (d && (d.ok || !d.retry)) break;
    await mkWait(1500 * (k + 1));
  }
  if (d && d.ok) {
    try {
      await t.finish();
    } catch (_) {}
    if (d.status === 'paid') {
      MK.cr[kind] = Math.max(1, MK.cr[kind] || 0);
      mkEmit();
    }
    payDone(d.status === 'paid' ? { ok: true } : { err: '이미 쓴 결제예요. 다시 눌러 주세요.' }, kind);
    return;
  }
  if (!(d && d.why === 'pending'))
    window.giaLogError && giaLogError('pay', '결제 확인 못 함: ' + ((d && d.why) || '응답 없음'), '', PAY.pf + ' ' + product); // 돈이 걸린 일이라 꼭 남김
  payDone(
    {
      err:
        d && d.why === 'pending'
          ? '결제가 아직 처리 중이에요. 끝나면 이 창을 다시 열어 주세요.'
          : d && d.why === 'other_user'
            ? '다른 계정에서 결제한 거예요. 그 계정으로 로그인해 주세요.'
            : '결제는 됐는데 확인이 늦어지고 있어요. 다시 결제하지 말고, 잠시 뒤 이 창을 다시 열어 주세요.',
    },
    kind,
  );
}
function payInit(pay) {
  // pay: 서버가 준 상품 셋 { product, me: { product }, up: { product } }
  const P = window.CdvPurchase,
    pf = payPf();
  if (!P || !P.store || !pf) return Promise.resolve(false);
  if (PAY.init) {
    try {
      P.store.update();
    } catch (_) {}
    return PAY.init;
  }
  PAY.ids = { me: pay.me.product, space: pay.product, up: pay.up.product };
  PAY.pf = pf;
  const plat = pf === 'ios' ? P.Platform.APPLE_APPSTORE : P.Platform.GOOGLE_PLAY;
  return (PAY.init = (async () => {
    try {
      P.store.register(Object.values(PAY.ids).map(id => ({ id, type: P.ProductType.CONSUMABLE, platform: plat })));
      P.store
        .when()
        .productUpdated(() => payPrice(plat))
        .approved(t => {
          payVerify(t);
        })
        .pending(() => payDone({ err: '결제가 승인을 기다리고 있어요. 승인되면 이 창을 다시 열어 주세요.' }));
      await P.store.initialize([pf === 'ios' ? { platform: plat, options: { needAppReceipt: false } } : plat]);
      payPrice(plat);
      return true;
    } catch (e) {
      console.warn('pay init', e);
      PAY.init = null;
      return false;
    }
  })());
}
function payPrice(plat) {
  for (const k in PAY.ids)
    try {
      const o = window.CdvPurchase.store.get(PAY.ids[k], plat).getOffer(),
        p = o && o.pricingPhases[0];
      if (p && p.price && p.price !== PAY.price[k]) {
        PAY.price[k] = p.price;
        mkEmit();
      }
    } catch (_) {}
}
const payWon = (k, pay) => {
  const n = !pay ? 0 : k === 'space' ? pay.krw : (pay[k] || {}).krw;
  return PAY.price[k] || (n ? n.toLocaleString('ko-KR') + '원' : '');
};
async function payBuy(kind) {
  // → { ok } | { cancel } | { err }
  if (PAY.wait) return { err: '결제가 진행 중이에요.' };
  await Promise.race([PAY.init, mkWait(8000)]);
  if (MK.cr[kind] > 0) return { ok: true }; // 지난번 결제가 방금 확인됨
  const P = window.CdvPurchase,
    plat = PAY.pf === 'ios' ? P.Platform.APPLE_APPSTORE : P.Platform.GOOGLE_PLAY,
    prod = P.store.get(PAY.ids[kind], plat),
    offer = prod && prod.getOffer();
  if (!offer) return { err: '스토어에서 상품을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.' };
  return new Promise(ok => {
    const tm = setTimeout(() => payDone({ err: '결제 확인이 늦어지고 있어요. 결제했다면 다시 결제하지 말고 이 창을 다시 열어 주세요.' }), 300e3);
    PAY.want = kind;
    PAY.wait = r => {
      clearTimeout(tm);
      PAY.want = '';
      ok(r);
    };
    P.store.order(offer).then(
      e => {
        if (!e) return;
        payDone(Number(e.code) === P.ErrorCode.PAYMENT_CANCELLED ? { cancel: true } : { err: '결제하지 못했어요. 다시 해 주세요.' });
      },
      () => payDone({ err: '결제하지 못했어요. 다시 해 주세요.' }),
    );
  });
}
