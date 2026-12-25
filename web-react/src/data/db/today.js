/* 서버 요청 모음: 오늘(아기의 하루)·수유·성장
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createToday(sb) {
  return {
    // 표 baby_growth
    babyGrowth: {
      select: () =>
        sb().from('baby_growth').select('*').order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(60),
      updateById: (a0, a1) => sb().from('baby_growth').update(a0).eq('id', a1),
      insert: a0 => sb().from('baby_growth').insert(a0),
      deleteById: a0 => sb().from('baby_growth').delete().eq('id', a0),
    },
    // 표 baby_logs
    babyLogs: {
      selectByKindIn: a0 => sb().from('baby_logs').select('*').in('kind', a0).order('started_at', { ascending: false }).limit(40),
      insert: a0 => sb().from('baby_logs').insert(a0),
      selectByStartedAtGteStartedAtLt: (a0, a1) => sb().from('baby_logs').select('*').gte('started_at', a0).lt('started_at', a1).order('started_at'),
      selectByStartedAtGteStartedAtLt2: (a0, a1) => sb().from('baby_logs').select('started_at').gte('started_at', a0).lt('started_at', a1),
      selectByStartedAtGteStartedAtLt3: (a0, a1) =>
        sb().from('baby_logs').select('*').gte('started_at', a0).lt('started_at', a1).order('started_at', { ascending: true }),
      updateById: (a0, a1) => sb().from('baby_logs').update(a0).eq('id', a1),
      // 자는 중(끝 시각이 빈 수면 기록): 앱·위젯·다른 가족 폰이 같은 타이머를 보게 함
      openSleep: a0 =>
        sb()
          .from('baby_logs')
          .select('id,started_at,baby_id')
          .eq('kind', 'sleep')
          .is('ended_at', null)
          .gte('started_at', a0)
          .order('started_at', { ascending: false })
          .limit(1),
      endSleep: (a0, a1) => sb().from('baby_logs').update(a1).eq('id', a0).is('ended_at', null).select('id'),
      deleteById: a0 => sb().from('baby_logs').delete().eq('id', a0),
      selectByKindInStartedAtGteStartedAtLt: (a0, a1, a2) =>
        sb().from('baby_logs').select('*').in('kind', a0).gte('started_at', a1).lt('started_at', a2).order('started_at', { ascending: false }),
    },
    // 서버 함수(rpc)
    rpc: {
      logSmsSend: a0 => sb().rpc('log_sms_send', a0),
      updateBaby: a0 => sb().rpc('update_baby', a0),
      setBabyDue: a0 => sb().rpc('set_baby_due', a0), // 태어나기 전 아기의 출산 예정일
      addBaby: a0 => sb().rpc('add_baby', a0),
      deleteBaby: a0 => sb().rpc('delete_baby', a0),
      // 말로 기록 2단계 (규칙이 못 읽은 말): 배운 규칙 받기 · 처리 횟수 세기 · AI가 읽은 결과가 어떻게 됐는지 · AI 부르기(voice-ai 함수)
      voiceRules: () => sb().rpc('voice_rules_list'),
      voiceTick: a0 => sb().rpc('voice_tick', a0),
      voiceAiFeedback: a0 => sb().rpc('voice_ai_feedback', a0),
      // 홈 화면 위젯: 이 기기용 열쇠 받기·버리기, 위젯에서 누른 것 바로 확정
      widgetTokenIssue: a0 => sb().rpc('widget_token_issue', a0),
      widgetTokenRevoke: a0 => sb().rpc('widget_token_revoke', a0),
      widgetFlush: () => sb().rpc('widget_flush'),
      // 수유 타이머를 서버와 맞춤 (위젯·다른 폰과 같은 타이머)
      logHome: a0 => sb().rpc('log_home', a0), // 놀러 간 스페이스에서 잰 타이머를 내 스페이스의 아기에게
      feedTimerGet: a0 => sb().rpc('feed_timer_get', a0),
      feedTimerSet: a0 => sb().rpc('feed_timer_set', a0),
      // 나모: 방 열기·목록용 한 줄·말 남기기·표시·읽음·설정·기록 요약
      aiRoom: a0 => sb().rpc('ai_room', a0),
      aiPeek: () => sb().rpc('ai_peek'),
      aiSay: a0 => sb().rpc('ai_say', a0),
      aiMark: a0 => sb().rpc('ai_mark', a0),
      aiRead: () => sb().rpc('ai_read'),
      aiPrefsSet: a0 => sb().rpc('ai_prefs_set', a0),
      aiStats: a0 => sb().rpc('ai_stats', a0),
      homeList: () => sb().rpc('home_list'),
      finList: a0 => sb().rpc('fin_list', a0), // 청약 공고 · 은행 상품 공시
      aiConsentData: a0 => sb().rpc('ai_consent_data', a0), // [선택] 나모가 일정·기록 내용을 읽고 답하기
      aiConsentPhotos: a0 => sb().rpc('ai_consent_photos', a0),
      giaAlbum: a0 => sb().functions.invoke('gia-album', { body: a0 }),
      albumThemes: () => sb().rpc('album_themes'), // [선택] 앨범에 넣을 예쁜 사진을 AI가 고르기
      aiConsent: a0 => sb().rpc('ai_consent', a0 || {}),
      giaAi: a0 => sb().functions.invoke('gia-ai', { body: a0 }), // 자유 대화: 선택 동의 · 묻기
      giaRadio: a0 => sb().functions.invoke('gia-radio', { body: a0 || {} }), // 라디오: 방송사 목록 · 지금 열리는 주소
      giaHosp: a0 => sb().functions.invoke('gia-hosp', { body: a0 || {} }), // 동네 소아과(지금 여는 곳)
      aiInsight: a0 => sb().rpc('ai_insight', a0), // 지금까지의 기록을 센 값(재미있는 점 찾기)
      aiFind: a0 => sb().rpc('ai_find', a0), // 앱 자료 찾기(사진·댓글·일정…): 묻는 사람이 볼 수 있는 것만
      govHide: a0 => sb().rpc('gov_hide', a0), // 혜택 '관심 없음'
      govList: () => sb().rpc('gov_list'),
      govRegions: () => sb().rpc('gov_regions'), // 정부·지자체 혜택
      voiceAi: a0 => sb().functions.invoke('voice-ai', { body: a0 }),
    },
  };
}
