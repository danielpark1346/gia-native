/* 서버 요청 모듈 묶음. host에서는 DB.<표/rpc/storage/auth/realtime>.<이름>(...) 으로 씀 */
import { createAdmin } from './admin.js';
import { createAuth } from './auth.js';
import { createCalendar } from './calendar.js';
import { createChat } from './chat.js';
import { createFamily } from './family.js';
import { createFeed } from './feed.js';
import { createMedia } from './media.js';
import { createPush } from './push.js';
import { createStory } from './story.js';
import { createToday } from './today.js';
export function createDB(sb) {
  const out = {};
  for (const part of [
    createAdmin(sb),
    createAuth(sb),
    createCalendar(sb),
    createChat(sb),
    createFamily(sb),
    createFeed(sb),
    createMedia(sb),
    createPush(sb),
    createStory(sb),
    createToday(sb),
  ])
    for (const [ns, fns] of Object.entries(part)) out[ns] = Object.assign(out[ns] || {}, fns);
  return out;
}
