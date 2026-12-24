/* 이모티콘 선물·보관·꾸러미 창 */
// 가입 축하 창: 새로 만든 가족의 부모에게 한 번. 줄지 말지는 서버가 정함(sticker_gift). 다른 창이 떠 있으면 닫힐 때까지 기다림
async function stickerGift() {
  const fam = ACTIVE_FAM,
    k = 'gia_gift_' + fam;
  if (!fam || isGod() || !isParent() || LS.get(k, false)) return;
  let d = null;
  try {
    const r = await DB.rpc.stickerGift();
    if (r.error) return;
    d = r.data;
  } catch (_) {
    return;
  }
  if (!d || !d.gift) return;
  for (let n = 0; RF.modal.open || document.hidden || (S.tab === 'chat' && S.chatView === 'room'); n++) {
    if (n > 200) return;
    await mkWait(1500);
  }
  if (fam !== ACTIVE_FAM || LS.get(k, false)) return;
  LS.set(k, true);
  openReactSheet(
    'stickerGift',
    { key: 'sg' },
    {
      make: () => {
        closeModal();
        setTimeout(openStickerMaker, 50);
      },
    },
  );
}
// 이모티콘을 누가 쓸지(＋를 누르면 먼저 고름): 나만 쓰기 · 우리 스페이스와 같이 쓰기(범위) · 선물하기(한 사람 / ○○네 스페이스)
// 고른 것 to = { mode: 'me'|'space'|'gift'|'to', fam, share, uid, name }. 나만·한 사람 = 'me' 이용권, 스페이스 = 'space' 이용권
const stkNm = f => {
  const x = (S.spaces || []).find(y => y.family_id === f);
  return ((x && x.baby_name) || '우리') + '네';
};
const stkGiftFam = () => {
  const f = stkHere(),
    x = (S.spaces || []).find(y => y.family_id === f);
  return x && !x.is_parent ? f : '';
};
const stkHomes = () => {
  const sp = S.spaces || [];
  return [...sp.filter(x => x.is_parent), ...sp.filter(x => !x.is_parent && (x.chon ?? 99) < 99)].map(x => ({
    fam: x.family_id,
    name: stkNm(x.family_id),
    mine: !!x.is_parent,
  }));
};
function stkPeople() {
  // 선물할 수 있는 사람: 지금 스페이스에 같이 있는 사람(나와 차단한 사람 빼고)
  const seen = new Set([S.me.phone]),
    l = [];
  for (const m of Object.values(S.members || {}).sort((a, b) => (b.role === 'parent') - (a.role === 'parent') || (a.chon ?? 99) - (b.chon ?? 99))) {
    if (m.user_id === S.me.user_id || seen.has(m.phone) || (m.family_id && m.family_id !== ACTIVE_FAM) || (S.blocked && S.blocked.has(m.phone)))
      continue;
    seen.add(m.phone);
    l.push({ uid: m.user_id, name: nameOf(m.user_id), url: avUrl(m.user_id) || '', sub: CHON[m.chon ?? 99]?.n || '' });
  }
  return l;
}
const stkTargets = () => ({
  fam: ACTIVE_FAM,
  homes: stkHomes(),
  gifts: (S.spaces || []).filter(x => !x.is_parent).map(x => ({ fam: x.family_id, name: stkNm(x.family_id) })),
  people: stkPeople(),
});
const giftAsk = f => ask(`${stkNm(f)}에 선물할까요?\n선물하면 그 스페이스의 이모티콘이 되고, 되돌릴 수 없어요.`, { ok: '선물하기' });
const toAsk = n => ask(`${n}님에게 선물할까요?\n${n}님만 쓸 수 있고, 되돌릴 수 없어요.`, { ok: '선물하기' });
const stkToKeep = () => {
  try {
    LS.set('gia_mk_to', MK.job && MK.to ? { job: MK.job, to: MK.to } : null);
  } catch (_) {}
}; // 앱을 껐다 켜도 고른 것이 남게
async function openStickerMaker() {
  if (roGuard()) return;
  if (openStickerMaker.busy) return;
  openStickerMaker.busy = true;
  try {
    const V = GiaReact.stickerAi,
      { data: st, error } = await DB.rpc.stickerAiStatus();
    if (error) return toast('연결을 확인하고 다시 눌러 주세요');
    if (!st || !st.ok)
      return toast(
        st && st.why === 'member'
          ? V.stickerErr('member')
          : st && st.why === 'paid'
            ? '이모티콘 만들기 결제는 아직 준비 중이에요'
            : '준비 중인 기능이에요',
      );
    const pf = payPf(),
      hasJob = !!(MK.job || st.job);
    MK.free = !!st.free;
    MK.cr = st.cr || { me: 0, space: st.credits || 0, up: 0 };
    MK.gift = !!st.gift;
    MK.pay = st.pay || null;
    MK.full = !!st.full;
    MK.canPay = false;
    if (!st.free && st.pay) {
      const on = pf && st.pay[pf];
      if (on && window.CdvPurchase && st.pay.me) {
        payInit(st.pay);
        MK.canPay = true;
      } else if (!MK.cr.me && !MK.cr.space && !hasJob)
        return toast(
          !pf ? '이모티콘 만들기는 휴대폰 앱에서 할 수 있어요' : on ? '앱을 최신 버전으로 업데이트하면 만들 수 있어요' : '준비 중인 기능이에요',
          4000,
        );
    }
    if (MK.fam && MK.fam !== ACTIVE_FAM) mkReset();
    MK.fam = ACTIVE_FAM;
    MK.regen = st.regen || 0;
    if (!MK.job && !MK.busy && st.job && (st.job.base_path || st.job.id)) {
      try {
        await mkResume(st.job);
        MK.plan = st.job.plan || 'space';
        const w = LS.get('gia_mk_to', null);
        if (w && w.job === MK.job) MK.to = w.to;
      } catch (e) {
        mkReset();
        console.warn('stk resume', e);
        return toast('만들던 이모티콘을 불러오지 못했어요. 연결을 확인하고 다시 눌러 주세요', 4000);
      }
    }
    if (!MK.job && !MK.busy) MK.to = null;
    openReactSheet(
      'stickerMaker',
      { key: 'mk' + Date.now(), allowChild: !!st.allow_child, left: st.left, t: stkTargets() },
      {
        payOk: t =>
          ask(
            (t.mode === 'to' || t.mode === 'gift'
              ? `🎁 받는 ${t.mode === 'to' ? '사람' : '곳'}: ${t.name}${t.mode === 'to' ? '님' : ' 스페이스'}\n선물은 보낸 뒤에 되돌릴 수 없어요.\n\n`
              : '') +
              '결제하기 전에 꼭 확인해 주세요.\n\n• 캐릭터가 나온 뒤에는 마음에 안 들어 취소해도 환불되지 않아요.\n• 만든 이모티콘을 빼거나 삭제하거나 선물해도 환불되지 않아요.\n• 캐릭터를 그리지 못하면 이용권을 돌려드려요.\n• 만들기 전이면 결제 후 7일 안에 환불받을 수 있어요.\n\n자세한 내용은 이용약관 제11조에 있어요.',
            { ok: '결제하기' },
          ),
        state: () => MK,
        sub: f => {
          MK.subs.add(f);
          return () => MK.subs.delete(f);
        },
        photos: async fs => {
          const list = [];
          let bad = 0;
          for (const f of fs) {
            const u = URL.createObjectURL(f);
            try {
              const im = await mkImg(u),
                r = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight)),
                c = document.createElement('canvas');
              c.width = Math.round(im.naturalWidth * r);
              c.height = Math.round(im.naturalHeight * r);
              c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
              list.push({ id: crypto.randomUUID(), url: c.toDataURL('image/jpeg', 0.88) });
            } catch (_) {
              bad++;
            } finally {
              URL.revokeObjectURL(u);
            }
          }
          return { list, bad };
        },
        begin: async f => {
          if (MK.busy) return null;
          const run = MK.run;
          MK.busy = true;
          mkEmit();
          const d = await mkCall({ action: 'begin', pick: true, consent: true, ...f });
          if (run !== MK.run) return null;
          MK.busy = false;
          if (d.err) {
            mkEmit();
            const e = V.stickerErr(d.err);
            if (!MK.subs.size) toast(e, 5000);
            return e;
          }
          MK.plan = d.plan || 'space';
          if (!MK.free) {
            const k = f.plan === 'me' && MK.cr.me > 0 ? 'me' : 'space';
            MK.cr = { ...MK.cr, [k]: Math.max(0, MK.cr[k] - 1) };
          }
          MK.job = d.job;
          stkToKeep();
          MK.who = f.who;
          MK.dropped = d.dropped || [];
          MK.items = d.items;
          MK.photos = f.photos;
          MK.wait = 'cut';
          mkEmit();
          MK.like = await mkLike(f.photos[0]);
          if (run !== MK.run) return null;
          MK.nCand = 1;
          mkKeep(-2, d.cands);
          const n = await mkCands(d.cands);
          if (run !== MK.run) return null;
          MK.wait = '';
          if (!n) await mkAgain();
          mkEmit();
          if (!MK.subs.size) toast('캐릭터가 나왔어요! 이모티콘 창의 ＋를 눌러 골라 주세요', 6000);
          return null;
        },
        pick: url => mkPick(url),
        again: () => mkAgain(),
        candBad: async () => {
          let back = false;
          try {
            const r = await DB.rpc.stickerAiCandBad({ p_job: MK.job });
            back = !!r.data;
          } catch (_) {}
          mkReset();
          closeModal();
          toast(back ? '이용권을 돌려드렸어요. 다른 사진으로 다시 해 주세요' : '다른 사진으로 다시 해 주세요', 5000);
        },
        agree: async () => {
          const k = 'gia_mk_ok_' + S.me.user_id;
          if (LS.get(k, false)) return true;
          if (
            !(await ask(
              '고른 사진을 OpenAI(미국)로 보내 그림을 그려요.\nGia에는 사진을 저장하지 않아요. OpenAI에는 안전 점검용으로 최대 30일 남을 수 있어요.\n\n사진 속 본인의 허락을 받았고, 이렇게 하는 데 동의하시나요?',
              { ok: '동의하고 만들기' },
            ))
          )
            return false;
          LS.set(k, true);
          return true;
        },
        pay: k => payBuy(k),
        price: k => payWon(k, MK.pay),
        redraw: i => mkOne(MK.items.find(x => x.i === i)),
        retry: () => {
          MK.items.forEach(x => {
            if (x.st === 'fail') x.st = 'todo';
          });
          mkEmit();
          mkRun();
        },
        text: (i, t) => {
          const it = MK.items.find(x => x.i === i);
          it.text = t;
          if (it.art) mkView(it);
          clearTimeout(it.tm);
          const job = MK.job;
          it.tm = setTimeout(() => {
            DB.rpc.stickerAiText({ p_job: job, p_i: i, p_text: t }).then(
              () => {},
              () => {},
            );
          }, 900);
        },
        toggle: i => {
          const it = MK.items.find(x => x.i === i);
          it.out = !it.out;
          mkEmit();
        },
        discard: async () => {
          if (
            !(await ask(
              MK.base
                ? '그린 이모티콘을 저장하지 않고 그만둘까요?' + (MK.free ? '' : '\n\n지금 취소해도 환불되지 않고, 쓴 이용권도 돌아오지 않아요.')
                : MK.free
                  ? '캐릭터를 고르지 않고 그만둘까요?'
                  : '캐릭터를 고르지 않고 그만둘까요?\n\n이미 캐릭터를 봤기 때문에 지금 취소해도 환불되지 않고, 쓴 이용권도 돌아오지 않아요.',
              { ok: '그만두기', no: '계속하기', bad: true },
            ))
          )
            return;
          try {
            await DB.rpc.stickerAiFinish({ p_job: MK.job, p_pack: null, p_discard: true });
          } catch (_) {}
          mkReset();
          stkToKeep();
          closeModal();
        },
        where: t => {
          MK.to = t;
          stkToKeep();
          mkEmit();
        },
        save: async (name, step, t) => {
          try {
            if ((t.mode === 'gift' && !(await giftAsk(t.fam))) || (t.mode === 'to' && !(await toAsk(t.name)))) return null;
            const list = MK.items.filter(x => x.blob && !x.out);
            await stkUpload(
              list
                .filter(x => x.upBlob !== x.blob)
                .map(x => {
                  const b = x.blob;
                  return {
                    blob: b,
                    ext: b.type === 'image/webp' ? 'webp' : 'png',
                    done: p => {
                      x.upBlob = b;
                      x.up = p;
                    },
                  };
                }),
              (n, all) => step(`저장하는 중… ${n}/${all}`),
            );
            const { data, error } = await DB.rpc.stickerPackMake2({
              p_job: MK.job,
              p_family: t.fam,
              p_name: name,
              p_paths: list.map(x => x.up),
              p_mode: t.mode,
              p_share: t.share || 'all',
              p_to: t.uid || null,
            });
            if (error) throw error;
            if (t.mode !== 'to') {
              S.stkPack = data;
              LS.set('gia_stk_pack', data);
            }
            mkReset();
            stkToKeep();
            await loadStickerPacks(true);
            closeModal();
            stkReopen();
            toast(
              t.mode === 'to'
                ? `🎁 ${t.name}님에게 선물했어요`
                : t.mode === 'gift'
                  ? `🎁 ${stkNm(t.fam)}에 선물했어요`
                  : `이모티콘 ${list.length}개를 저장했어요`,
            );
            return null;
          } catch (e) {
            return e.message === 'need_up' ? '이 이용권으로는 나만 쓰거나 한 사람에게 선물할 수 있어요.' : '저장 실패: ' + (e.message || e);
          }
        },
      },
      true,
    );
  } finally {
    openStickerMaker.busy = false;
  }
}
// 엄마·아빠: 다른 사람이 만든 묶음을 우리 스페이스에서 숨기기·다시 보이기. 만든(구매한) 사람은 숨겨져도 계속 쓸 수 있음
async function stkSpaceHide(id, on) {
  try {
    const { error } = await DB.rpc.stickerSpaceHide({ p_id: id, p_on: on });
    if (error) throw error;
  } catch (_) {
    toast(on ? '숨기지 못했어요. 다시 눌러 주세요.' : '바꾸지 못했어요. 다시 눌러 주세요.');
    return false;
  }
  await loadStickerPacks(true);
  toast(on ? '묶음을 숨겼어요' : '다시 보이게 했어요');
  return true;
}
async function hideStickerPack(id) {
  if (roGuard()) return;
  const p = (S.stkPacks || []).find(x => x.id === id);
  if (!p) return;
  if (p.can_edit) {
    if (
      await ask(`'${p.name}' 묶음을 숨길까요?\n모두의 이모티콘 창에서 사라져요. '숨긴 묶음'에서 언제든 다시 보이게 할 수 있어요.`, { ok: '숨기기' })
    )
      await stkSpaceHide(id, true);
    return;
  }
  if (
    !(await ask(
      `'${p.name}' 묶음을 우리 스페이스에서 숨길까요?\n만든 사람만 계속 쓸 수 있고, 다른 가족과 친구에게는 안 보여요. 이미 올린 이모티콘은 그대로 보여요. 언제든 다시 보이게 할 수 있어요.`,
      { ok: '숨기기' },
    ))
  )
    return;
  await stkSpaceHide(id, true);
}
async function dropStickerPack(id) {
  if (roGuard()) return;
  const p = (S.stkPacks || []).find(x => x.id === id);
  if (!p) return;
  if (
    !(await ask(
      `'${p.name}' 묶음을 삭제할까요?\n되돌릴 수 없어요. 잠깐 안 보이게만 하려면 숨기기를 눌러 주세요. 이미 올린 이모티콘은 그대로 보여요.`,
      { ok: '삭제', bad: true },
    ))
  )
    return;
  const { error } = await DB.rpc.stickerPackHide({ p_id: id });
  if (error) return toast('삭제하지 못했어요. 다시 눌러 주세요.');
  await loadStickerPacks(true);
  toast('묶음을 삭제했어요');
}
// 선물 알림을 누르면: 선물받은 묶음을 바로 보여 줌
async function openStickerGot(id) {
  await loadStickerPacks(true);
  if ((S.stkPacks || []).some(x => x.id === id && x.can_edit)) openStickerPack(id);
  else toast('지금은 볼 수 없는 이모티콘이에요');
}
async function openStickerHidden() {
  const l = S.stkHid || [];
  if (!l.length) return;
  try {
    await signUrls(l.map(x => x.path).filter(isOwnStk));
  } catch (_) {}
  const many = new Set(l.map(x => x.family_id)).size > 1;
  openReactSheet(
    'stickerHidden',
    {
      key: 'sh' + Date.now(),
      items: l.map(x => ({
        id: x.id,
        name: x.name,
        src: stkSrc(x.path),
        sub: [many && x.space, x.mine ? '내가 만듦' : x.by && `${x.by} ${x.gift ? '선물' : '만듦'}`, `${x.n}개`].filter(Boolean).join(' · '),
      })),
    },
    { back: id => stkSpaceHide(id, false) },
  );
}
function openStickerPack(id) {
  // 만든 사람만: 빼기 · 쓸 수 있는 사람 · 없애기
  if (roGuard()) return;
  const p = (S.stkPacks || []).find(x => x.id === id);
  if (!p) return;
  const gf = stkGiftFam(),
    mine = !(S.spaces || []).some(x => x.family_id === p.family_id && x.is_parent) || p.paths[0].startsWith(S.me.user_id + '/');
  openReactSheet(
    'stickerPack',
    {
      key: 'sp' + Date.now(),
      name: p.name,
      homes: stkHomes(),
      giftTo: gf && mine ? stkNm(gf) : '',
      items: p.paths.map(x => ({ id: x, src: stkSrc(x) })),
    },
    {
      cut: async (paths, n) => {
        if (!(await ask(`이모티콘 ${n}개를 뺄까요?\n다시 넣을 수 없어요. 이미 보낸 것은 그대로 보여요.`, { ok: '빼기', bad: true }))) return null;
        try {
          const { error } = await DB.rpc.stickerPackSave({ p_id: p.id, p_name: p.name, p_paths: paths });
          if (error) throw error;
          await loadStickerPacks(true);
          closeModal();
          stkReopen();
          toast(`이모티콘 ${n}개를 뺐어요`);
          return null;
        } catch (e) {
          return '빼지 못했어요. 다시 눌러 주세요.';
        }
      },
      info: async () => {
        try {
          const { data: d, error } = await DB.rpc.stickerPackInfo({ p_id: p.id });
          if (error) throw error;
          const u = d && d.up,
            pf = payPf();
          if (u) d.upPrice = u.free ? '무료' : u.credits > 0 ? '이용권 있음' : pf && u[pf] && window.CdvPurchase ? payWon('up', { up: u }) : '';
          return d;
        } catch (_) {
          return null;
        }
      },
      up: async (fam, share, name) => {
        // 나만 쓰는 묶음 → 스페이스와 같이 쓰기
        try {
          const { data: d } = await DB.rpc.stickerPackInfo({ p_id: p.id }),
            u = d && d.up;
          if (!u) return null;
          const need = !u.free && !(u.credits > 0);
          if (need) {
            const { data: st } = await DB.rpc.stickerAiStatus();
            if (!st || !st.pay || !st.pay.up || !st.pay[payPf()]) return '지금은 바꿀 수 없어요. 잠시 뒤 다시 해 주세요.';
            MK.cr = st.cr || MK.cr;
            payInit(st.pay);
          }
          if (
            !(await ask(
              `'${p.name}' 묶음을 ${stkNm(fam)}와 같이 쓸까요?\n\n• 쓸 수 있는 사람: ${name}\n• 쓸 수 있는 사람은 나중에 언제든 바꿀 수 있어요.${need ? '\n• 바꾼 뒤에는 환불되지 않아요.' : ''}`,
              { ok: need ? `${payWon('up', { up: u })} 결제하고 바꾸기` : '바꾸기' },
            ))
          )
            return null;
          if (need) {
            const r = await payBuy('up');
            if (!r.ok) return r.cancel ? null : r.err;
          }
          const { error } = await DB.rpc.stickerPackUp({ p_id: p.id, p_family: fam, p_share: share });
          if (error) throw error;
          MK.cr = { ...MK.cr, up: 0 };
          await loadStickerPacks(true);
          toast(`이제 ${stkNm(fam)}와 같이 써요`);
          return { ok: true };
        } catch (e) {
          return /꽉 찼어요/.test(e.message || '') ? e.message : '바꾸지 못했어요. 결제했다면 이용권이 남아 있으니 다시 눌러 주세요.';
        }
      },
      back: () => stkSpaceHide(p.id, false),
      share: async v => {
        try {
          const { data, error } = await DB.rpc.stickerPackShare({ p_id: p.id, p_share: v });
          if (error) throw error;
          toast('쓸 수 있는 사람을 바꿨어요');
          return data;
        } catch (_) {
          toast('바꾸지 못했어요. 다시 눌러 주세요.');
          return null;
        }
      },
      gift: async () => {
        if (!gf || !(await giftAsk(gf))) return;
        const { error } = await DB.rpc.stickerPackGift({ p_id: p.id, p_family: gf });
        if (error) return toast(/꽉 찼어요/.test(error.message) ? error.message : '선물하지 못했어요. 다시 눌러 주세요.');
        await loadStickerPacks(true);
        closeModal();
        toast(`🎁 ${stkNm(gf)}에 선물했어요`);
      },
    },
  );
}
