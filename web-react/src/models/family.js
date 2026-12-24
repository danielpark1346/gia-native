// 화면 계산: family — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.
 
export function createFamily(deps) {
  const D = deps; // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function babyNavModel() {
    const n = D.ageDays(D.dkey(new Date())),
      age = n != null && n >= 0 ? D.ageLabel(n) : D.dueLabel();
    const b = D.currentBaby();
    if (!b || !D.S.babies.length) return { key: 'bn', hiddenChip: true, age, groups: [] };
    const hasOwn = (D.S.spaces || []).some(s => s.is_parent);
    const hasMenu =
      (D.S.allBabies && D.S.allBabies.length > 1) || D.S.babies.length > 1 || (D.S.spaces && D.S.spaces.length > 1) || D.isParent() || !hasOwn;
    const all =
      D.S.allBabies && D.S.allBabies.length
        ? D.S.allBabies
        : (D.S.babies || []).map(x => ({ ...x, family_id: D.ACTIVE_FAM, space_name: D.S.fam.baby_name, my_role: D.S.me.role }));
    const groups = [];
    const byFam = {};
    all.forEach(x => {
      if (!byFam[x.family_id]) {
        byFam[x.family_id] = { fid: x.family_id, name: x.space_name || '가족', mine: x.my_role === 'parent', babies: [] };
        groups.push(byFam[x.family_id]);
      }
      byFam[x.family_id].babies.push({ id: x.id, img: D.babyAvatarFor(x), first: x.baby_first, on: x.id === D.S.babyId });
    });
    return {
      key: 'bn',
      age,
      hasMenu,
      hasOwn,
      parent: D.isParent(),
      dev: !!(D.S.me && D.isDev()),
      godView: !!D.S.godView,
      baby: { img: D.babyAvatarFor(b), first: b.baby_first },
      groups,
    };
  }
  return { babyNavModel };
}
