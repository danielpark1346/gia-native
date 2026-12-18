import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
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
import * as ChatBits from './ChatBits.jsx';
import { Viewer } from './Viewer.jsx';
import { StoryViewer } from './StoryViewer.jsx';
import { NewPost, PostEdit, MediaSheet, ChatAttach, PendBar, OnbBaby } from './Upload.jsx';
import { ActionsCtx } from './actions.js';

// 기존 앱에서 호출: GiaReact.renderFeed / renderChat / renderInbox / openSheet
const roots = new WeakMap();
function mount(container, el, actions) {
  let root = roots.get(container);
  if (!root) { container.textContent = ''; root = createRoot(container); roots.set(container, root); }
  flushSync(() => root.render(<ActionsCtx.Provider value={actions}>{el}</ActionsCtx.Provider>));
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
  calTab: Cal.CalTab, calTodo: Cal.TodoForm, calDetail: Cal.EventDetail, calEvent: Cal.EventForm, healthAdd: Cal.HealthAdd, healthDetail: Cal.HealthDetail };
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
export const version = 'react-20';
