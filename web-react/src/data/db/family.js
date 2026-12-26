/* 서버 요청 모음: 가족·회원·초대·계정
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createFamily(sb) {
  return {
    // 서버 엣지 함수
    edge: {},
    // 표 invites
    invites: {
      upsert: a0 => sb().from('invites').upsert(a0),
      deleteByPhoneFamilyId: (a0, a1) => sb().from('invites').delete().eq('phone', a0).eq('family_id', a1),
      selectByPhoneFamilyIdOne: (a0, a1) => sb().from('invites').select('label').eq('phone', a0).eq('family_id', a1).maybeSingle(),
      select: () => sb().from('invites').select('*'),
      updateByPhone: (a0, a1) => sb().from('invites').update(a0).eq('phone', a1),
      deleteByPhone: a0 => sb().from('invites').delete().eq('phone', a0),
    },
    // 표 members
    members: {
      selectByUserIdFamilyIdOne: (a0, a1) => sb().from('members').select('*').eq('user_id', a0).eq('family_id', a1).maybeSingle(),
      select: () => sb().from('members').select('user_id,nickname,role,chon,side,phone,avatar_path,bio,last_seen,visit_count,active_sec,parent_kind'),
    },
    // 서버 함수(rpc)
    rpc: {
      phoneRegistered: a0 => sb().rpc('phone_registered', a0),
      joinByCode: a0 => sb().rpc('join_by_code', a0),
      mySpaces: () => sb().rpc('my_spaces'),
      joinFamily: a0 => sb().rpc('join_family', a0),
      joinInvited: a0 => sb().rpc('join_invited', a0),
      setNickname: a0 => sb().rpc('set_nickname', a0),
      claimMyMemberships: () => sb().rpc('claim_my_memberships'),
      reclaimIdentity: () => sb().rpc('reclaim_identity'),
      myPhone: () => sb().rpc('my_phone'),
      reclaimPhone: a0 => sb().rpc('reclaim_phone', a0),
      markPhoneVerified: () => sb().rpc('mark_phone_verified'),
      createFamily: a0 => sb().rpc('create_family', a0),
      updateFamily: a0 => sb().rpc('update_family', a0),
      setProfile: a0 => sb().rpc('set_profile', a0),
      bumpVisit: () => sb().rpc('bump_visit'),
      getBabies: () => sb().rpc('get_babies'),
      myBabies: () => sb().rpc('my_babies'),
      addActive: a0 => sb().rpc('add_active', a0),
      touchSeen: () => sb().rpc('touch_seen'),
      myPendingInvites: () => sb().rpc('my_pending_invites'),
      acceptInvite: a0 => sb().rpc('accept_invite', a0),
      declineInvite: a0 => sb().rpc('decline_invite', a0),
      getFamily: () => sb().rpc('get_family'),
      allSpaces: () => sb().rpc('all_spaces'),
      uidPhoneMap: () => sb().rpc('uid_phone_map'),
      friendPeers: () => sb().rpc('friend_peers'), // 같은 쪽 친구의 이름·사진(전화번호 없음)
      myBlocks: () => sb().rpc('my_blocks'),
      unblockUser: a0 => sb().rpc('unblock_user', a0),
      blockUser: a0 => sb().rpc('block_user', a0),
      setProfile2: () => sb().rpc('set_profile', { p_avatar_path: '', p_bio: null }),
      setMemberScope: a0 => sb().rpc('set_member_scope', a0),
      listInviteCodes: () => sb().rpc('list_invite_codes'),
      issueInviteCode: a0 => sb().rpc('issue_invite_code', a0),
      revokeInviteCode: a0 => sb().rpc('revoke_invite_code', a0),
      deleteAccount: () => sb().rpc('delete_account'),
      memberStats: () => sb().rpc('member_stats'),
      // 할머니·할아버지가 먼저 가입: 초대 요청 / 먼저 만들어 두기
      askSend: a0 => sb().rpc('ask_send', a0),
      askMine: () => sb().rpc('ask_mine'),
      askCancel: a0 => sb().rpc('ask_cancel', a0),
      familyAsks: () => sb().rpc('family_asks'),
      askAnswer: a0 => sb().rpc('ask_answer', a0),
      createFamilyKeeper: a0 => sb().rpc('create_family_keeper', a0),
    },
    // 표 visit_log
    visitLog: {
      selectByUserIdIn: a0 => sb().from('visit_log').select('visited_at').in('user_id', a0).order('visited_at', { ascending: false }).limit(120),
    },
  };
}
