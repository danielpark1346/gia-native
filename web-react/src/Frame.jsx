import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useActions } from './actions.js';
import { Viewer } from './Viewer.jsx';
import { Typing, ReplyBar, StickerPanel } from './ChatBits.jsx';
import { PendBar } from './Upload.jsx';

// 앱 틀(그릇)과 브라우저 장치: 바텀시트 틀, 사진 뷰어 틀, 채팅 아래 줄들, 알림 문구(토스트),
// 채팅 모드 표시, 그리고 화면을 그리지 않는 장치들(키보드·뒤로가기·붙여넣기·영상 하나만 재생·전화번호 하이픈)

/* ----- 바텀시트 틀: 어두운 배경 + 시트 그릇. 안쪽은 시트마다 따로 그림 ----- */
export function ModalFrame({ m }) {
  const act = useActions();
  return (
    <div id="modal" className={'modal' + (m.open ? '' : ' hidden')} onClick={e => { if (e.target === e.currentTarget) act.backdrop(); }}>
      <div className={'sheet' + (m.tall ? ' tall' : '')} id="sheet" />
    </div>
  );
}

/* ----- 사진·영상 뷰어 틀 ----- */
export function ViewerFrame({ m }) {
  return <div id="viewer" className={'viewer' + (m.open ? '' : ' hidden')}>{m.open ? <Viewer key={m.v.key} m={m.v} /> : null}</div>;
}

/* ----- 채팅 아래 줄들: 입력 중 · 답장 · 보낼 사진 · 스티커 패널 ----- */
export function ChatBars({ m }) {
  return (
    <>
      <div className={'typing-bar' + (m.typing ? '' : ' hidden')} id="typingBar">{m.typing ? <Typing m={m.typing} /> : null}</div>
      <div className={'rbar' + (m.reply ? '' : ' hidden')} id="replyBar">{m.reply ? <ReplyBar m={m.reply} /> : null}</div>
      <div className={'pendbar' + (m.pend ? '' : ' hidden')} id="pendBar">{m.pend ? <PendBar m={m.pend} /> : null}</div>
      <div className={'stkpanel' + (m.stk.open ? '' : ' hidden')} id="stkPanel">{m.stk.ids ? <StickerPanel m={m.stk} /> : null}</div>
    </>
  );
}

/* ----- 화면 아래 잠깐 뜨는 알림 문구 ----- */
export function Toasts({ m }) {
  return <>{m.list.map(t => <div key={t.id} className="toast">{t.msg}</div>)}</>;
}

/* ----- 화면을 그리지 않는 장치 모음 (앱 시작 때 한 번 붙임) ----- */
export function AppEnv({ m }) {
  const act = useActions();
  // 채팅 모드 표시: 앱 맨 바깥 틀(#s-app)과 채팅 칸(#aside)의 표시를 지금 상태에 맞춤
  useLayoutEffect(() => {
    const app = document.getElementById('s-app'), aside = document.getElementById('aside');
    if (app) { app.classList.toggle('chat-mode', m.chatMode); app.classList.toggle('room-mode', m.roomMode); }
    if (aside && m.inboxMode != null) aside.classList.toggle('inbox-mode', m.inboxMode);
  }, [m.chatMode, m.roomMode, m.inboxMode]);
  useEffect(() => {
    const off = [];
    const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); off.push(() => t.removeEventListener(ev, fn, o)); };
    // 전화번호 칸: 입력하면서 하이픈 자동
    on(document, 'input', e => { const t = e.target; if (!t || t.tagName !== 'INPUT' || t.type !== 'tel') return;
      const atEnd = t.selectionStart === t.value.length, f = act.fmtPhone(t.value);
      if (f !== t.value) { t.value = f; if (atEnd) { try { t.selectionStart = t.selectionEnd = f.length; } catch (_) {} } } });
    // 영상은 한 번에 하나만 재생
    on(document, 'play', e => { if (e.target.tagName === 'VIDEO') document.querySelectorAll('video').forEach(v => v !== e.target && v.pause()); }, true);
    // 클립보드 이미지 붙여넣기 (Ctrl+V) → 채팅 보낼 사진
    on(document, 'paste', e => {
      if (!act.inRoom()) return; const items = e.clipboardData && e.clipboardData.items; if (!items) return;
      const imgs = []; for (const it of items) { if (it.kind === 'file' && it.type.startsWith('image/')) { const f = it.getAsFile(); if (f) imgs.push(f); } }
      if (!imgs.length) return; e.preventDefault(); act.addFiles(imgs); });
    // PC: 채팅 칸에 파일 끌어다 놓기
    const zone = document.getElementById('aside');
    if (zone) {
      const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
      ['dragenter', 'dragover'].forEach(ev => on(zone, ev, e => { if (!act.inRoom() || !hasFiles(e)) return; e.preventDefault(); zone.classList.add('aside-drop'); }));
      ['dragleave', 'dragend'].forEach(ev => on(zone, ev, e => { if (e.target === zone) zone.classList.remove('aside-drop'); }));
      on(zone, 'drop', e => { zone.classList.remove('aside-drop'); if (!act.inRoom()) return; const fs = [...(e.dataTransfer?.files || [])]; if (!fs.length) return; e.preventDefault(); act.addFiles(fs.slice(0, 10)); });
    }
    // 키보드: 웹은 입력칸 포커스로, 앱(네이티브)은 키보드 플러그인으로. 앱 높이를 실제 보이는 영역에 맞춤
    const vv = window.visualViewport;
    if (vv) on(vv, 'resize', () => { act.setAppH(); if (!m.native) { const ae = document.activeElement, typing = !!(ae && ae.closest && ae.closest('.chat-f, .cmt-f'));
      document.body.classList.toggle('kb-open', typing); if (typing) act.scrollChatInRoom(); } });
    on(document, 'focusin', e => { if (!m.native && e.target.closest && e.target.closest('.chat-f, .cmt-f')) { document.body.classList.add('kb-open'); setTimeout(() => act.scrollChatInRoom(true), 60); } });
    on(document, 'focusout', e => { if (!m.native && e.target.closest && e.target.closest('.chat-f, .cmt-f')) setTimeout(() => { if (!document.querySelector('.chat-f textarea:focus, .cmt-f input:focus')) document.body.classList.remove('kb-open'); }, 120); });
    ['resize', 'orientationchange', 'pageshow'].forEach(ev => on(window, ev, () => { act.setAppH(); setTimeout(act.setAppH, 250); }));
    on(document, 'visibilitychange', () => { if (document.visibilityState === 'visible') { act.setAppH(); setTimeout(act.setAppH, 250); } });
    act.setAppH(); [120, 400, 900].forEach(t => setTimeout(act.setAppH, t));
    // 뒤로가기: 브라우저 뒤로(popstate)·주소 바뀜(hashchange)·안드로이드 버튼
    on(window, 'popstate', () => act.popState());
    on(window, 'hashchange', () => act.hashChange());
    const handles = act.nativeListeners();   // 앱 전용 리스너(키보드·뒤로가기 버튼)는 앱이 붙이고 떼는 손잡이를 돌려줌
    return () => { off.forEach(f => f()); (handles || []).forEach(h => { try { h.remove(); } catch (_) {} }); };
  }, []);
  return null;
}
