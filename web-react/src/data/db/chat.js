/* 서버 요청 모음: 채팅·대화방·실시간
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createChat(sb) {
  return {
    // 표 chat_reads
    chatReads: {
      upsert: (a0) => sb().from('chat_reads').upsert(a0, { onConflict: 'family_id,user_id,room' }),
      select: () => sb().from('chat_reads').select('user_id,room,last_read_id'),
    },
    // 표 chat_room_members
    chatRoomMembers: {
      select: () => sb().from('chat_room_members').select('room,phone'),
    },
    // 표 chat_rooms
    chatRooms: {
      select: () => sb().from('chat_rooms').select('*'),
    },
    // 표 chat_state
    chatState: {
      select: () => sb().from('chat_state').select('room,cleared_at'),
    },
    // 표 family_room_out
    familyRoomOut: {
      select: () => sb().from('family_room_out').select('phone,by_self'),
    },
    // 표 side_room_out
    sideRoomOut: {
      select: () => sb().from('side_room_out').select('phone,room').eq('is_out', true),
    },
    // 표 message_reactions
    messageReactions: {
      selectByMessageIdGte: (a0) => sb().from('message_reactions').select('message_id,user_id,emoji').gte('message_id', a0),
      deleteByMessageIdUserId: (a0, a1) => sb().from('message_reactions').delete().eq('message_id', a0).eq('user_id', a1),
      upsert: (a0) => sb().from('message_reactions').upsert(a0),
    },
    // 표 messages
    messages: {
      insertSingle: (a0) => sb().from('messages').insert(a0).select().single(),
      insert: (a0) => sb().from('messages').insert(a0),
      updateById: (a0, a1) => sb().from('messages').update(a0).eq('id', a1),
      deleteById: (a0) => sb().from('messages').delete().eq('id', a0),
    },
    // 표 msg_votes
    msgVotes: {
      deleteByMessageIdOptionIdUserId: (a0, a1, a2) => sb().from('msg_votes').delete().eq('message_id', a0).eq('option_id', a1).eq('user_id', a2),
      deleteByMessageIdUserId: (a0, a1) => sb().from('msg_votes').delete().eq('message_id', a0).eq('user_id', a1),
      insert: (a0) => sb().from('msg_votes').insert(a0),
      selectByMessageIdIn: (a0) => sb().from('msg_votes').select('message_id,option_id,user_id').in('message_id', a0),
    },
    // 실시간
    realtime: {
      channel: (a0) => sb().channel('family-room', a0),
      // 가족별 비공개 채널(접속중 표시·입력중): 그 가족 회원만 들어올 수 있음(realtime.messages 권한 규칙)
      famChannel: (fid, cfg) => sb().channel('fam:' + fid, { ...(cfg || {}), config: { ...((cfg && cfg.config) || {}), private: true } }),
      remove: (ch) => sb().removeChannel(ch),
    },
    // 서버 함수(rpc)
    rpc: {
      sideRoomSet: (a0) => sb().rpc('side_room_set', a0),
      sideRoomAdd: (a0) => sb().rpc('side_room_add', a0),
      myStickerPacks: () => sb().rpc('my_sticker_packs'), stickerOrder: (a0) => sb().rpc('sticker_order', a0 || {}),   // 묶음 순서(사람마다)
      stickerPackMake2: (a0) => sb().rpc('sticker_pack_make2', a0), stickerPackUp: (a0) => sb().rpc('sticker_pack_up', a0),   // 다 그린 묶음 저장(나만·같이·선물) / 나만 → 같이 쓰기로 바꾸기
      stickerPackMake: (a0) => sb().rpc('sticker_pack_make', a0), stickerPackGift: (a0) => sb().rpc('sticker_pack_gift', a0),   // 새 묶음(추가·선물·나만) / 내 묶음 선물하기
      stickerPackSaveTo: (a0) => sb().rpc('sticker_pack_save_to', a0),   // 여러 집의 친척: 고른 가족 것으로
      stickerPackSave: (a0) => sb().rpc('sticker_pack_save', a0),
      stickerPackShare: (a0) => sb().rpc('sticker_pack_share', a0),   // 쓸 수 있는 사람 보기·바꾸기(만든 사람만)
      stickerPackInfo: (a0) => sb().rpc('sticker_pack_info', a0), stickerSpaceHide: (a0) => sb().rpc('sticker_pack_space_hide', a0), stickerSpaceHidden: () => sb().rpc('sticker_space_hidden'),   // 부모가 우리 스페이스에서 숨기기·다시 보이기
      stickerPackHide: (a0) => sb().rpc('sticker_pack_hide', a0),
      // 우리 가족 이모티콘 만들기(AI): 상태 · 그림 자리 · 문구 · 끝내기 · 그리기(sticker-ai 함수)
      stickerAiCandBad: (a0) => sb().rpc('sticker_ai_cand_bad', a0),
      stickerGift: () => sb().rpc('sticker_gift'),   // 가입 선물(가족당 1회) 확인
      stickerAiStatus: () => sb().rpc('sticker_ai_status'),
      stickerAiPut: (a0) => sb().rpc('sticker_ai_put', a0),
      stickerAiText: (a0) => sb().rpc('sticker_ai_text', a0),
      iapVerify: (a0) => sb().functions.invoke('iap-verify', { body: a0 }),   // 스토어 결제 확인 → 이용권
      stickerAiBad: (a0) => sb().rpc('sticker_ai_bad', a0),
      stickerAiFinish: (a0) => sb().rpc('sticker_ai_finish', a0),
      stickerAiDraw: (a0, fam) => sb().functions.invoke('sticker-ai', { body: a0, headers: fam ? { 'x-family-id': fam } : {} }),
      createRoom: (a0) => sb().rpc('create_room', a0),
      myChatConsents: () => sb().rpc('my_chat_consents'),
      setParentKind: (a0) => sb().rpc('set_parent_kind', a0),
      setMemberKind: (a0) => sb().rpc('set_member_kind', a0),
      mySpacePeople: () => sb().rpc('my_space_people'),
      myRoomSpaces: () => sb().rpc('my_room_spaces'),
      myRoomInvites: () => sb().rpc('my_room_invites'),
      roomInviteAnswer: (a0) => sb().rpc('room_invite_answer', a0),
      chatAnswer: (a0) => sb().rpc('chat_answer', a0),
      readNotisSection: (a0) => sb().rpc('read_notis_section', a0),
      myChatOverview: () => sb().rpc('my_chat_overview'),
      familyRoomAdd: (a0) => sb().rpc('family_room_add', a0),
      addRoomMembers: (a0) => sb().rpc('add_room_members', a0),
      clearChat: (a0) => sb().rpc('clear_chat', a0),
      familyRoomRemove: (a0) => sb().rpc('family_room_remove', a0),
      removeRoomMember: (a0) => sb().rpc('remove_room_member', a0),
      renameRoom: (a0) => sb().rpc('rename_room', a0),
      familyRoomLeave: () => sb().rpc('family_room_leave'),
      leaveRoom: (a0) => sb().rpc('leave_room', a0),
      readAllNotis: () => sb().rpc('read_all_notis'),
      readNoti: (a0) => sb().rpc('read_noti', a0),
    },
  };
}
