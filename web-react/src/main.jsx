import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { bump, useTopic } from './store.js';
import { Feed } from './Feed.jsx';
import { Profile } from './Profile.jsx';
import { PostMenu, Likers, MsgSheet, MsgEdit, RoomInfo } from './Sheets.jsx';
import { CommentSheet } from './Comments.jsx';
import * as Misc from './Misc.jsx';
import * as Album from './Album.jsx';
import * as Shell from './Shell.jsx';
import * as Frame from './Frame.jsx';
import { Install } from './Install.jsx';
import { Screens, ConsentSheet } from './Onboarding.jsx';
import * as ChatBits from './ChatBits.jsx';
import { Viewer } from './Viewer.jsx';
import { ActionsCtx } from './actions.js';
import { Boundary, reportError } from './Boundary.jsx';

/* 화면별로 나눠 불러오기: 앱을 켤 때 꼭 필요한 것(틀·피드·채팅·공통)만 먼저 받고,
   아래 화면들은 처음 열 때 받음. 켜고 조금 지나면 뒤에서 미리 받아 둠(preloadAll) → 열 때도 바로 뜸.
   (서비스워커·OTA 묶음에는 전부 들어 있어 오프라인에서도 됨) */
const LOADED = Object.create(null); // 이미 받아 둔 화면 묶음 → 다음부터는 기다림 없이 바로 그림
// 못 받으면(잠깐 끊김) 두 번 더 해 보고, 그래도 안 되면 기억을 지워서 다음에 누를 때 처음부터 다시 받음
//   (예전엔 한 번 실패하면 앱을 껐다 켤 때까지 그 화면이 안 열렸음)
const again = (load, n = 0) =>
  load().catch(e => {
    if (n >= 2) throw e;
    return new Promise(r => setTimeout(r, 700 * (n + 1))).then(() => again(load, n + 1));
  });
const once = (load, g) => {
  let p;
  return () =>
    (p ||= again(load).then(
      m => (LOADED[g] = m),
      e => {
        p = null;
        throw e;
      },
    ));
};
const LAZY = {
  settings: once(() => import('./Settings.jsx'), 'settings'),
  story: once(() => import('./Story.jsx'), 'story'),
  storyViewer: once(() => import('./StoryViewer.jsx'), 'storyViewer'),
  photoEditor: once(() => import('./PhotoEditor.jsx'), 'photoEditor'),
  videoTrimmer: once(() => import('./VideoTrimmer.jsx'), 'videoTrimmer'),
  chatSheets: once(() => import('./ChatSheets.jsx'), 'chatSheets'),
  stickerMaker: once(() => import('./StickerMaker.jsx'), 'stickerMaker'),
  legal: once(() => import('./Legal.jsx'), 'legal'),
  radio: once(() => import('./Radio.jsx'), 'radio'),
  calendar: once(() => import('./Calendar.jsx'), 'calendar'),
  upload: once(() => import('./Upload.jsx'), 'upload'),
  chat: once(() => import('./Chat.jsx'), 'chat'), // 채팅 화면: 처음 열 때 (켜자마자 뒤에서 먼저 받아 둠)
  today: once(() => import('./Today.jsx'), 'today'),
  grow: once(() => import('./Grow.jsx'), 'grow'),
  feedTab: once(() => import('./FeedTab.jsx'), 'feedTab'), // 오늘·수유 탭: 처음 열 때
};
// 나눠 받는 화면: 받아 둔 뒤면 바로(같은 순간에) 그리고, 아직이면 받는 동안만 잠깐 비워 둠
// (React.lazy는 받아 둔 뒤에도 처음 한 번은 한 박자 늦게 그려서, 채팅 맨 아래로 이동 같은 직후 동작이 어긋났음)
const L = (group, name) => {
  const Lz = lazy(() => LAZY[group]().then(m => ({ default: m[name] })));
  const C = props => {
    const m = LOADED[group];
    if (m) {
      const X = m[name];
      return <X {...props} />;
    }
    return <Lz {...props} />;
  };
  C.displayName = name;
  return C;
};
// 채팅 화면은 첫 화면 다음으로 많이 여니까 켜자마자(한가할 때) 먼저 받아 둠
export function preloadChat() {
  return LAZY.chat().catch(e => reportError(e, 'preload'));
}
// 다음에 열 것 같은 것만 미리 받기 (탭마다). 탭 화면들(오늘·수유·달력)은 탭 줄에서 바로 누를 수 있어 늘 받아 둠.
// 설정·사진/영상 편집·채팅 부가 창 등은 처음 열 때 받음(앱은 OTA 묶음, 웹은 서비스워커에 이미 있어 금방 뜸)
const NEXT = {
  album: ['upload', 'storyViewer', 'story', 'today', 'feedTab', 'calendar'],
  chat: ['upload', 'chatSheets', 'today', 'feedTab', 'calendar'],
  today: ['feedTab', 'calendar'],
  feed: ['today', 'calendar'],
  cal: ['today', 'feedTab'],
};
const warmed = new Set();
export function preloadFor(tab) {
  (NEXT[tab] || NEXT.album).forEach(g => {
    if (warmed.has(g)) return;
    warmed.add(g);
    LAZY[g]().catch(e => reportError(e, 'preload'));
  });
}
export function preloadAll() {
  return Promise.all(Object.values(LAZY).map(f => f().catch(e => reportError(e, 'preload'))));
}

// 기존 앱에서 호출: GiaReact.renderFeed / renderChat / renderInbox / openSheet
const roots = new WeakMap();
let rev = 0;
function mount(container, el, actions) {
  let root = roots.get(container);
  if (!root) {
    container.textContent = '';
    root = createRoot(container);
    roots.set(container, root);
  }
  const where = container.id || (container.className && String(container.className).split(' ')[0]) || 'root';
  flushSync(() =>
    root.render(
      <Boundary where={where} rev={++rev}>
        <ActionsCtx.Provider value={actions}>
          <Suspense fallback={null}>{el}</Suspense>
        </ActionsCtx.Provider>
      </Boundary>,
    ),
  );
}
export const renderFeed = (c, model, actions) => mount(c, <Feed model={model} />, actions);

// 바텀시트: React 시트를 #sheet에 그림. 기존 문자열 시트를 열 때는 unmountSheet로 React를 먼저 내려놓음
const SHEETS = {
  profile: Profile,
  settings: L('settings', 'Settings'),
  postMenu: PostMenu,
  likers: Likers,
  msgSheet: MsgSheet,
  msgEdit: MsgEdit,
  roomInfo: RoomInfo,
  comments: CommentSheet,
  story: L('story', 'StoryCompose'),
  storyToPost: L('story', 'StoryToPost'),
  photoEditor: L('photoEditor', 'PhotoEditor'),
  videoTrimmer: L('videoTrimmer', 'VideoTrimmer'),
  newChat: L('chatSheets', 'NewChat'),
  roomInvite: L('chatSheets', 'RoomInvite'),
  stickerPack: L('chatSheets', 'StickerPack'),
  stickerHidden: L('chatSheets', 'StickerHidden'),
  stickerMaker: L('stickerMaker', 'StickerMaker'),
  stickerGift: L('stickerMaker', 'StickerGift'),
  pollCompose: L('chatSheets', 'PollCompose'),
  pollVoters: L('chatSheets', 'PollVoters'),
  notiSettings: Misc.NotiSettings,
  notiInbox: Misc.NotiInbox,
  userActions: Misc.UserActions,
  report: Misc.Report,
  rename: Misc.Rename,
  avatarChooser: Misc.AvatarChooser,
  commentVis: Misc.CommentVis,
  gonggu: Misc.Gonggu,
  joinByCode: Misc.JoinByCode,
  iosGuide: Misc.IosGuide,
  pushAsk: Misc.PushAsk,
  pendingInvite: Misc.PendingInvite,
  joinAsk: Misc.JoinAsk,
  visitHistory: Misc.VisitHistory,
  godFamilies: Misc.GodFamilies,
  devPicker: Misc.DevPicker,
  radio: L('radio', 'Radio'),
  radioBar: L('radio', 'RadioBar'),
  newPost: L('upload', 'NewPost'),
  bulkAdd: L('upload', 'BulkAdd'),
  bulkBar: Shell.BulkBar,
  postEdit: L('upload', 'PostEdit'),
  mediaSheet: L('upload', 'MediaSheet'),
  chatAttach: L('upload', 'ChatAttach'),
  pendBar: L('upload', 'PendBar'),
  onbBaby: L('upload', 'OnbBaby'),
  babyNav: Album.BabyNav,
  myAv: Album.MyAv,
  stories: Album.Stories,
  filter: Album.Filter,
  albumCal: Album.AlbumCal,
  postShare: Album.PostShare,
  upProg: Album.UpProg,
  devBar: Album.DevBar,
  chatHead: ChatBits.ChatHead,
  replyBar: ChatBits.ReplyBar,
  typing: ChatBits.Typing,
  stickers: ChatBits.StickerPanel,
  viewer: Viewer,
  storyViewer: L('storyViewer', 'StoryViewer'),
  text: Shell.Text,
  chatBadge: Shell.ChatBadge,
  addBtn: Shell.AddBtn,
  wordmark: Shell.Wordmark,
  tabs: Shell.Tabs,
  topRight: Shell.TopRight,
  albumBar: Shell.AlbumBar,
  fab: Shell.Fab,
  panes: Shell.Panes,
  chatInput: Shell.ChatInput,
  modalFrame: Frame.ModalFrame,
  viewerFrame: Frame.ViewerFrame,
  chatBars: Frame.ChatBars,
  toasts: Frame.Toasts,
  appEnv: Frame.AppEnv,
  screens: Screens,
  legal: L('legal', 'Legal'),
  consent: ConsentSheet,
  install: Install,
  todayTab: L('today', 'TodayTab'),
  todayCal: L('today', 'TodayCal'),
  growthHistory: L('today', 'GrowthHistory'),
  growthForm: L('today', 'GrowthForm'),
  weekPattern: L('today', 'WeekPattern'),
  breastPattern: L('today', 'BreastPattern'),
  growNow: L('grow', 'GrowNow'),
  logForm: L('today', 'LogForm'),
  logPicker: L('today', 'LogPicker'),
  voiceLog: L('today', 'VoiceLog'),
  feedTab: L('feedTab', 'FeedTab'),
  feedPicker: L('feedTab', 'FeedPicker'),
  feedAlarm: L('feedTab', 'FeedAlarm'),
  bottle: L('feedTab', 'Bottle'),
  calTab: L('calendar', 'CalTab'),
  calTodo: L('calendar', 'TodoForm'),
  calDetail: L('calendar', 'EventDetail'),
  calEvent: L('calendar', 'EventForm'),
  healthAdd: L('calendar', 'HealthAdd'),
  healthDetail: L('calendar', 'HealthDetail'),
};
// 화면 위에 뜨는 층들: 개발자 바 · 올리기 진행 바 · 스토리 보기 · 댓글 시트 · 사진/영상 편집기.
// 앱은 무엇이 떠 있는지(목록)만 넘기고, 그릇(바깥 div)과 안쪽은 여기서 그림.
function LayerBody({ it }) {
  const C = SHEETS[it.kind];
  return (
    <ActionsCtx.Provider value={it.act}>
      <Suspense fallback={null}>
        <C key={it.kind + ':' + (it.m.key || '')} m={it.m} />
      </Suspense>
    </ActionsCtx.Provider>
  );
}
function CmtLayer({ it }) {
  // 아래에서 올라오는 효과: 처음엔 닫힌 상태로 그리고 다음 프레임에 open
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, []);
  return (
    <div id={it.closing ? undefined : 'cmtSheet'} className={'cs-ov' + (shown && !it.closing ? ' open' : '')}>
      <LayerBody it={it} />
    </div>
  );
}
function Layers({ m }) {
  return (
    <>
      {m.dev ? (
        <button id="devBar" onClick={() => m.dev.act.pick()}>
          <LayerBody it={m.dev} />
        </button>
      ) : null}
      {m.prog ? (
        <div id="upProg" className={'upprog' + (m.prog.hidden ? ' hidden' : '')}>
          <LayerBody it={m.prog} />
        </div>
      ) : null}
      {m.sv.map(it => (
        <div key={it.key} className="sv-ov">
          <LayerBody it={it} />
        </div>
      ))}
      {m.cmt.map(it => (
        <CmtLayer key={it.key} it={it} />
      ))}
      {m.ped.map(it => (
        <div key={it.key} className="ped">
          <LayerBody it={it} />
        </div>
      ))}
    </>
  );
}
SHEETS.layers = Layers;
SHEETS.feed = ({ m }) => <Feed model={m} />;
const ChatRoomL = L('chat', 'ChatRoom'),
  InboxL = L('chat', 'Inbox');
SHEETS.chatRoom = ({ m }) => <ChatRoomL model={m} />;
SHEETS.inbox = ({ m }) => <InboxL model={m} />;
const AiRoomL = L('chat', 'AiRoom');
SHEETS.aiRoom = ({ m }) => <AiRoomL model={m} />;
SHEETS.aiSet = L('chat', 'AiSettings');
SHEETS.aiAgree = L('chat', 'AiConsent');
export function openSheet(container, kind, model, actions) {
  const C = SHEETS[kind];
  if (!C) throw new Error('unknown sheet ' + kind);
  mount(container, <C key={kind + ':' + (model.key || '')} m={model} />, actions);
}
/* 살아 있는 화면: 본체의 상시 화면(머리줄·탭·앨범·채팅·오늘…)은 모두 이걸로 붙음.
   - 그릇(container)마다 한 번만 붙이고, 그 뒤 호출은 '바뀜' 신호(bump)만 → 화면이 스스로 값을 계산(o.get)해 다시 그림
   - o.get·actions는 늘 마지막으로 받은 것을 씀(본체 함수 안 지역값도 최신)
   - o.isOn이 있으면(탭) 한 번도 안 보인 동안은 그리지도 받지도 않고, 숨은 동안은 계산하지 않음 */
const specs = new WeakMap();
let liveSeq = 0;
function Live({ c }) {
  const sp = specs.get(c);
  useTopic(sp.topic);
  useTopic('tab');
  const on = !sp.o.isOn || sp.o.isOn();
  const seen = useRef(false),
    last = useRef(null);
  if (on) seen.current = true;
  if (!seen.current) return null;
  if (on || !last.current) last.current = sp.o.get();
  const C = SHEETS[sp.kind],
    m = last.current;
  if (!m) return null;
  return (
    <ActionsCtx.Provider value={sp.actions}>
      <C key={sp.kind + ':' + (m.key || '')} m={m} />
    </ActionsCtx.Provider>
  );
}
export function live(container, kind, o, actions) {
  if (!container) return;
  let sp = specs.get(container);
  if (sp && sp.kind === kind && roots.get(container)) {
    sp.o = o;
    sp.actions = actions;
    bump(sp.topic);
    return;
  }
  sp = { kind, o, actions, topic: 'live' + ++liveSeq };
  specs.set(container, sp);
  mount(container, <Live key={sp.topic} c={container} />, actions);
}
// 화면을 한꺼번에 다시 그리기(본체 상태를 크게 바꾼 뒤): 모든 살아 있는 화면에 신호
export function bumpAll() {
  for (let i = 1; i <= liveSeq; i++) bump('live' + i);
}
export { bump };
export * as radio from './radio.js';
export { ask } from './ask.jsx'; // 앱 모양 확인 창
export { setBabyName, withIga } from './babyName.js';
export function unmountSheet(container) {
  const root = roots.get(container);
  if (!root) return;
  flushSync(() => root.unmount());
  roots.delete(container);
}
export { setLinkFetcher } from './LinkCard.jsx';
export { liveNow } from './live.js';
export { setProfileOpener } from './profile.js';
export { parseHash } from './Frame.jsx';
export { runBack } from './backstack.js';
export { chatBottom } from './chatShared.jsx';
export const version = 'react-231';
export * as chatData from './data/chatSync.js'; // 채팅 데이터 계층 (host.js에서 GiaReact.chatData로 씀)
export * as feedData from './data/feedData.js'; // 피드 데이터 계층
export * as familyData from './data/familyData.js'; // 가족 데이터 계층
export * as bulk from './data/bulkUpload.js'; // 앨범에 한꺼번에 추가
export * as storyData from './data/storyData.js'; // 스토리 데이터 계층
export * as notiData from './data/notiData.js'; // 알림함 데이터 계층
export * as db from './data/db/index.js'; // 서버 요청 모듈 (host.js에서 GiaReact.db.createDB로 씀)
export * as models from './models/index.js';
export * as stickerAi from './stickerai.js'; // 우리 가족 이모티콘 만들기
export { regionOf, parseEvent, patchEvent, followUp, dayOf, momentOf, evKind } from './talk.js'; // 나모: 이어지는 대화·일정
export { findIntent, findLoose, cantSee, fixTypo, isRec, whenOf, pastOf, appWhat } from './find.js'; // 나모: 앱 자료를 묻는 말
export { nightSay, briefPick, briefMore } from './brief.js';
export { stageTip, ageText, pickFew } from './stage.js'; // 나모: 생후 시기별 인사·소식 추리기
export { FIRSTS, growPlan, growAsk, monthText, feedTip, namoSay, SEE_TEXT, FEED_TEXT } from './grow.js'; // 지금 지아는: 이맘때 이야기·처음 해낸 일
export { NAMO } from './namo.js'; // 육아 비서 나모의 얼굴
export * as voice from './voicelog.js'; // 말로 기록 (규칙으로 읽기)
export { setFrameHook } from './frames.js'; // 썸네일 없는 영상 고치기
export * as mediaTime from './data/mediaTime.js'; // 사진·영상 찍은 시각 읽기   // 화면 계산 모듈
export const book = () => import('./book.js'); // 나모: 기록 그림과 앨범 PDF (쓸 때만 받음)
export * as brain from './brain.js'; // 나모: 앱이 바로 답할 말인지, AI에게 맡길 말인지
export { KB_SVG } from './Shell.jsx';
