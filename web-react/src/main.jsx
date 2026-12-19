import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useState, useEffect } from 'react';
import { Feed } from './Feed.jsx';
import { ChatRoom, Inbox } from './Chat.jsx';
import { Profile } from './Profile.jsx';
import { Settings } from './Settings.jsx';
import { PostMenu, Likers, MsgSheet, MsgEdit, RoomInfo } from './Sheets.jsx';
import { CommentSheet } from './Comments.jsx';
import { StoryCompose, StoryToPost } from './Story.jsx';
import { PhotoEditor } from './PhotoEditor.jsx';
import { VideoTrimmer } from './VideoTrimmer.jsx';
import { NewChat, RoomInvite, PollCompose, PollVoters } from './ChatSheets.jsx';
import * as Misc from './Misc.jsx';
import * as Album from './Album.jsx';
import * as Shell from './Shell.jsx';
import * as Frame from './Frame.jsx';
import * as Cal from './Calendar.jsx';
import { Screens, Legal } from './Onboarding.jsx';
import * as Today from './Today.jsx';
import * as FeedT from './FeedTab.jsx';
import * as ChatBits from './ChatBits.jsx';
import { Viewer } from './Viewer.jsx';
import { StoryViewer } from './StoryViewer.jsx';
import { NewPost, PostEdit, MediaSheet, ChatAttach, PendBar, OnbBaby } from './Upload.jsx';
import { ActionsCtx } from './actions.js';
import { Boundary, reportError } from './Boundary.jsx';

// 기존 앱에서 호출: GiaReact.renderFeed / renderChat / renderInbox / openSheet
const roots = new WeakMap();
let rev = 0;
function mount(container, el, actions) {
  let root = roots.get(container);
  if (!root) { container.textContent = ''; root = createRoot(container); roots.set(container, root); }
  const where = container.id || (container.className && String(container.className).split(' ')[0]) || 'root';
  flushSync(() => root.render(<Boundary where={where} rev={++rev}><ActionsCtx.Provider value={actions}>{el}</ActionsCtx.Provider></Boundary>));
}
export const renderFeed = (c, model, actions) => mount(c, <Feed model={model} />, actions);
export const renderChat = (c, model, actions) => mount(c, <ChatRoom model={model} />, actions);
export const renderInbox = (c, model, actions) => mount(c, <Inbox model={model} />, actions);

// 바텀시트: React 시트를 #sheet에 그림. 기존 문자열 시트를 열 때는 unmountSheet로 React를 먼저 내려놓음
const SHEETS = { profile: Profile, settings: Settings, postMenu: PostMenu, likers: Likers, msgSheet: MsgSheet, msgEdit: MsgEdit, roomInfo: RoomInfo, comments: CommentSheet,
  story: StoryCompose, storyToPost: StoryToPost, photoEditor: PhotoEditor, videoTrimmer: VideoTrimmer,
  newChat: NewChat, roomInvite: RoomInvite, pollCompose: PollCompose, pollVoters: PollVoters,
  notiSettings: Misc.NotiSettings, notiInbox: Misc.NotiInbox, userActions: Misc.UserActions, report: Misc.Report, rename: Misc.Rename,
  avatarChooser: Misc.AvatarChooser, commentVis: Misc.CommentVis, gonggu: Misc.Gonggu, joinByCode: Misc.JoinByCode, iosGuide: Misc.IosGuide,
  pushAsk: Misc.PushAsk, pendingInvite: Misc.PendingInvite, visitHistory: Misc.VisitHistory, godFamilies: Misc.GodFamilies, devPicker: Misc.DevPicker, radio: Misc.Radio,
  newPost: NewPost, postEdit: PostEdit, mediaSheet: MediaSheet, chatAttach: ChatAttach, pendBar: PendBar, onbBaby: OnbBaby,
  babyNav: Album.BabyNav, myAv: Album.MyAv, stories: Album.Stories, filter: Album.Filter, albumCal: Album.AlbumCal, postShare: Album.PostShare, upProg: Album.UpProg, devBar: Album.DevBar,
  chatHead: ChatBits.ChatHead, replyBar: ChatBits.ReplyBar, typing: ChatBits.Typing, stickers: ChatBits.StickerPanel, viewer: Viewer, storyViewer: StoryViewer,
  text: Shell.Text, chatBadge: Shell.ChatBadge, addBtn: Shell.AddBtn, wordmark: Shell.Wordmark,
  tabs: Shell.Tabs, topRight: Shell.TopRight, albumBar: Shell.AlbumBar, fab: Shell.Fab, panes: Shell.Panes, chatInput: Shell.ChatInput,
  modalFrame: Frame.ModalFrame, viewerFrame: Frame.ViewerFrame, chatBars: Frame.ChatBars, toasts: Frame.Toasts, appEnv: Frame.AppEnv,
  screens: Screens, legal: Legal,
  todayTab: Today.TodayTab, todayCal: Today.TodayCal, growthHistory: Today.GrowthHistory, growthForm: Today.GrowthForm, weekPattern: Today.WeekPattern, logForm: Today.LogForm, logPicker: Today.LogPicker,
  feedTab: FeedT.FeedTab, feedPicker: FeedT.FeedPicker, bottle: FeedT.Bottle, calTab: Cal.CalTab, calTodo: Cal.TodoForm, calDetail: Cal.EventDetail, calEvent: Cal.EventForm, healthAdd: Cal.HealthAdd, healthDetail: Cal.HealthDetail };
// 화면 위에 뜨는 층들: 개발자 바 · 올리기 진행 바 · 스토리 보기 · 댓글 시트 · 사진/영상 편집기.
// 앱은 무엇이 떠 있는지(목록)만 넘기고, 그릇(바깥 div)과 안쪽은 여기서 그림.
function LayerBody({ it }) { const C = SHEETS[it.kind]; return <ActionsCtx.Provider value={it.act}><C key={it.kind + ':' + (it.m.key || '')} m={it.m} /></ActionsCtx.Provider>; }
function CmtLayer({ it }) {   // 아래에서 올라오는 효과: 처음엔 닫힌 상태로 그리고 다음 프레임에 open
  const [shown, setShown] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(r); }, []);
  return <div id={it.closing ? undefined : 'cmtSheet'} className={'cs-ov' + (shown && !it.closing ? ' open' : '')}><LayerBody it={it} /></div>;
}
function Layers({ m }) {
  return <>
    {m.dev ? <button id="devBar" onClick={() => m.dev.act.pick()}><LayerBody it={m.dev} /></button> : null}
    {m.prog ? <div id="upProg" className={'upprog' + (m.prog.hidden ? ' hidden' : '')}><LayerBody it={m.prog} /></div> : null}
    {m.sv.map(it => <div key={it.key} className="sv-ov"><LayerBody it={it} /></div>)}
    {m.cmt.map(it => <CmtLayer key={it.key} it={it} />)}
    {m.ped.map(it => <div key={it.key} className="ped"><LayerBody it={it} /></div>)}
  </>;
}
SHEETS.layers = Layers;
export function openSheet(container, kind, model, actions) {
  const C = SHEETS[kind]; if (!C) throw new Error('unknown sheet ' + kind);
  mount(container, <C key={kind + ':' + (model.key || '')} m={model} />, actions);
}
export function unmountSheet(container) {
  const root = roots.get(container); if (!root) return;
  flushSync(() => root.unmount()); roots.delete(container);
}
export { setLinkFetcher } from './LinkCard.jsx';
export { setProfileOpener } from './profile.js';
export { parseHash } from './Frame.jsx';
export { runBack } from './backstack.js';
export { chatBottom } from './Chat.jsx';
export const version = 'react-25';
export * as chatData from './data/chatSync.js';   // 채팅 데이터 계층 (host.js에서 GiaReact.chatData로 씀)
export * as feedData from './data/feedData.js';   // 피드 데이터 계층
export * as familyData from './data/familyData.js';   // 가족 데이터 계층
export * as storyData from './data/storyData.js';   // 스토리 데이터 계층
export * as notiData from './data/notiData.js';   // 알림함 데이터 계층
export * as db from './data/db/index.js';   // 서버 요청 모듈 (host.js에서 GiaReact.db.createDB로 씀)
