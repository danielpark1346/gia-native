// 웹 푸시(VAPID) + 네이티브 FCM(안드로이드) + 네이티브 APNs(iOS). 가족 단위 발송. // v53: 친구끼리만 댓글(min_chon)은 친구·부모에게만
// v52: 지아 AI 알림(ai_push) — 아침 브리핑·신청 기한을 그 사람에게만
// v51: 차단한 사이(서로)에는 알림 없음, 하루 기록 알림은 부모와 가족·친척을 따로(가족·친척은 notify_log_kin — 처음엔 꺼짐, 알림함엔 그대로 남음)
// v50: 앨범 한꺼번에 추가 알림(album_batch), 지정한 사람만 보는 글은 그 사람에게만 알림
// v49: 알림에 어느 스페이스인지(fam) 담음, 친가·외가 방 나간 사람 제외
// v48: 친구(99촌)는 하루 기록·일정 알림 제외
// v46: 메시지 요청 — 거절한 방은 알림 없음, 허용 전에는 '메시지 요청' 한 번만
// v45: 이유식(solid) 기록 알림 — 이름 '🥣 이유식', 메모 없으면 먹은 재료·양을 내용으로
// v44: 알림 처리를 동시에 최대 4곳(밀리면 하나씩 더), 각자 자리(slot) 표시
// v42: 알림 대기열(drain) — 트리거가 쌓은 알림을 한 번 실행에 묶어 처리, 실패 시 다시 시도, 수유 점검 후 처리 끝난 기록 정리
// v41: 광고 공지(is_ad)는 광고 수신 동의자에게만, 제목 앞 (광고)·수신거부 안내, 밤 9시~아침 8시엔 안 보냄
// v40: 전체 공지를 500명씩 나눠 보냄(시간 넘으면 이어서 다시 부름), 가족 정보 없는 기록은 전체 회원을 읽지 않음, 아기 이름은 저장된 이름 그대로(성 떼기 제거)
// v39: 수유 알림 점검을 질의 1번으로(feed_due_claim) — 아기 수만큼 DB를 왕복하던 것 제거
// v38: 메시지 알림 묶기(카톡처럼) — 같은 방은 하나로 교체(APNs collapse-id, FCM tag), 안 읽은 2개 이상이면 "새 메시지 N개"
// v37: 회원 목록을 '해당 가족'만 불러옴(전체 회원 조회 제거), 스토리→피드 전환 시 게시 시간 = 전환 시각
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const PEM_HEAD = new RegExp("-----BEGIN " + "PRIVATE " + "KEY-----"), PEM_TAIL = new RegExp("-----END " + "PRIVATE " + "KEY-----");
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const kst = (t: string) => new Date(t).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" });
const kstDay = (t: string | number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
const hm = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`; };
const sideOK = (m: any, vs: string | null) => !vs || m.side === "B" || m.side === vs;

// ===== FCM (네이티브 안드로이드) =====
let _fcmTok: { t: string; exp: number } | null = null;
async function fcmAccessToken(cfg: any): Promise<string | null> {
  try {
    if (!cfg?.fcm_service_account) return null;
    if (_fcmTok && _fcmTok.exp > Date.now() + 60000) return _fcmTok.t;
    const sa = typeof cfg.fcm_service_account === "string" ? JSON.parse(cfg.fcm_service_account) : cfg.fcm_service_account;
    const now = Math.floor(Date.now() / 1000);
    const b64url = (s: string) => btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: sa.token_uri || "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
    const unsigned = `${header}.${claim}`;
    const pem = sa.private_key.replace(PEM_HEAD, "").replace(PEM_TAIL, "").replace(/\s+/g, "");
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", der.buffer, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    const sigBuf = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
    const sig = btoa(String.fromCharCode(...new Uint8Array(sigBuf))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    const jwt = `${unsigned}.${sig}`;
    const res = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
    const j = await res.json();
    if (!j.access_token) { console.error("fcm token err", JSON.stringify(j)); return null; }
    _fcmTok = { t: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
    return j.access_token;
  } catch (e) { console.error("fcmAccessToken", String(e)); return null; }
}
async function fcmSend(accessToken: string, projectId: string, token: string, m: any): Promise<number> {
  try {
    const body = { message: { token, notification: { title: m.title, body: String(m.body ?? "").slice(0, 140) }, data: { url: m.url || "./", room: m.room || "", target: m.target || "", tag: m.tag || "", fam: m.fam || "" }, android: { priority: "high", notification: { sound: "default", tag: m.collapse || m.tag || undefined } }, apns: { headers: { "apns-priority": "10" }, payload: { aps: { sound: "default", "thread-id": m.tag || undefined } } } } };
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return 1;
    const t = await res.text();
    if (res.status === 404 || /not.?registered|invalid.?argument|unregistered/i.test(t)) return -1;
    console.error("fcmSend", res.status, t.slice(0, 200)); return 0;
  } catch (e) { console.error("fcmSend ex", String(e)); return 0; }
}

// ===== APNs (네이티브 iOS, .p8 토큰 인증) =====
let _apnsTok: { t: string; exp: number } | null = null;
async function apnsAuthJwt(cfg: any): Promise<string | null> {
  try {
    if (!cfg?.apns_key || !cfg?.apns_key_id || !cfg?.apns_team_id) return null;
    if (_apnsTok && _apnsTok.exp > Date.now()) return _apnsTok.t;
    const now = Math.floor(Date.now() / 1000);
    const b64url = (s: string) => btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    const header = b64url(JSON.stringify({ alg: "ES256", kid: cfg.apns_key_id }));
    const claim = b64url(JSON.stringify({ iss: cfg.apns_team_id, iat: now }));
    const unsigned = `${header}.${claim}`;
    const pem = String(cfg.apns_key).replace(PEM_HEAD, "").replace(PEM_TAIL, "").replace(/\s+/g, "");
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", der.buffer, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const sigBuf = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
    const sig = b64url(String.fromCharCode(...new Uint8Array(sigBuf)));
    const jwt = `${unsigned}.${sig}`;
    _apnsTok = { t: jwt, exp: Date.now() + 40 * 60 * 1000 };
    return jwt;
  } catch (e) { console.error("apnsAuthJwt", String(e)); return null; }
}
async function apnsSend(jwt: string, cfg: any, deviceToken: string, m: any, prod: boolean): Promise<number> {
  const host = prod ? "api.push.apple.com" : "api.sandbox.push.apple.com";
  const payload = JSON.stringify({
    aps: { alert: { title: m.title, body: String(m.body ?? "").slice(0, 140) }, sound: "default", "thread-id": m.tag || undefined, badge: (typeof m.badge === "number" ? m.badge : undefined) },
    url: m.url || "./", room: m.room || "", target: m.target || "", tag: m.tag || "", fam: m.fam || "",
  });
  try {
    const res = await fetch(`https://${host}/3/device/${deviceToken}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}`, "apns-topic": cfg.apns_bundle_id || "com.giafamily.gia", "apns-push-type": "alert", "apns-priority": "10", "Content-Type": "application/json", ...(m.collapse ? { "apns-collapse-id": String(m.collapse).slice(0, 64) } : {}) },
      body: payload,
    });
    if (res.ok) return 1;
    const t = await res.text();
    if (res.status === 410 || /Unregistered/i.test(t)) return -1;
    if (res.status === 400 && /BadDeviceToken|BadEnvironment|DeviceTokenNotForTopic/i.test(t)) return -2;
    console.error("apnsSend", res.status, t.slice(0, 200)); return 0;
  } catch (e) { console.error("apnsSend ex", String(e)); return 0; }
}

// v55: 아이폰 잠금화면 큰 카드(실시간 현황). 1 보냄 · -1 치워진 카드(다시 안 보냄) · 0 실패
async function apnsLive(jwt: string, cfg: any, x: any, prod: boolean): Promise<number> {
  const now = Math.floor(Date.now() / 1000);
  const aps: any = { timestamp: now, event: x.event, "content-state": x.state, "relevance-score": 100 };
  if (x.event === "start") {
    aps["attributes-type"] = "GiaLiveAttributes"; aps.attributes = { baby: x.baby };
    if (Number(x.os) >= 18) aps["input-push-token"] = 1;
    aps.alert = { title: "🍼 수유를 시작했어요", body: "잠금화면에서 바로 기록할 수 있어요" };
  }
  if (x.event === "end") aps["dismissal-date"] = now - 1;   // v58: '수유 중에만'인 폰은 수유가 끝나면 바로 치움
  try {
    const res = await fetch(`https://${prod ? "api.push.apple.com" : "api.sandbox.push.apple.com"}/3/device/${x.apns}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}`, "apns-topic": (cfg.apns_bundle_id || "com.giafamily.gia") + ".push-type.liveactivity", "apns-push-type": "liveactivity", "apns-priority": "10", "Content-Type": "application/json" },
      body: JSON.stringify({ aps }),
    });
    if (res.ok) { console.log("apnsLive", x.event, 200); return 1; }
    const t = await res.text(); console.error("apnsLive", x.event, res.status, t.slice(0, 160));
    return res.status === 410 || /Unregistered|BadDeviceToken|ExpiredToken|DeviceTokenNotForTopic/i.test(t) ? -1 : 0;
  } catch (e) { console.error("apnsLive ex", String(e)); return 0; }
}

// v56: 홈 화면 위젯을 새로 그리라는 조용한 신호(알림 없음). 안드로이드는 GiaPushReceiver, 아이폰은 AppDelegate가 받음.
// 급하지 않은 것(normal)으로 보냄: 화면이 켜져 있으면 바로 오고, 자는 폰은 깨어날 때 마지막 하나만 옴. 급한 것으로 보내면 채팅 알림까지 늦춰질 수 있음
async function wakeAndroid(at: string, project: string, token: string): Promise<number> {
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, { method: "POST", headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { token, data: { gw: "1" }, android: { priority: "NORMAL", collapse_key: "gw", ttl: "3600s" } } }) });
    if (res.ok) { await res.body?.cancel(); return 1; }
    const t = await res.text(); console.error("wakeAndroid", res.status, t.slice(0, 160)); return 0;
  } catch (e) { console.error("wakeAndroid ex", String(e)); return 0; }
}
async function wakeIos(jwt: string, cfg: any, token: string, prod: boolean): Promise<number> {
  try {
    const res = await fetch(`https://${prod ? "api.push.apple.com" : "api.sandbox.push.apple.com"}/3/device/${token}`, { method: "POST",
      headers: { Authorization: `Bearer ${jwt}`, "apns-topic": cfg.apns_bundle_id || "com.giafamily.gia", "apns-push-type": "background", "apns-priority": "5", "apns-collapse-id": "gw", "apns-expiration": String(Math.floor(Date.now() / 1000) + 3600), "Content-Type": "application/json" },
      body: JSON.stringify({ aps: { "content-available": 1 }, gw: "1" }) });
    if (res.ok) { await res.body?.cancel(); return 1; }
    const t = await res.text(); console.error("wakeIos", res.status, t.slice(0, 160)); return 0;
  } catch (e) { console.error("wakeIos ex", String(e)); return 0; }
}
async function wakeWidgets(sb: any, cfg: any, family: string): Promise<any> {
  const { data, error } = await sb.rpc("widget_wake", { p_family: family });
  if (error) { console.error("widget_wake", error.message); return 0; }
  const l: any[] = data ?? [], an = l.filter((x) => x.platform === "android"), io = l.filter((x) => x.platform === "ios");
  const [at, jwt] = await Promise.all([an.length ? fcmAccessToken(cfg) : null, io.length ? apnsAuthJwt(cfg) : null]);
  const res = await Promise.all([...(at ? an.map((x) => wakeAndroid(at, cfg.fcm_project_id || "gia-4733f", x.token)) : []), ...(jwt ? io.map((x) => wakeIos(jwt, cfg, x.token, cfg.apns_production !== false)) : [])]);
  return { android: `${res.slice(0, at ? an.length : 0).filter((n) => n === 1).length}/${an.length}`, ios: `${res.slice(at ? an.length : 0).filter((n) => n === 1).length}/${io.length}` };
}

const cmtText = (r: any) => r.sticker && r.body === "(이모티콘)" ? "😊 이모티콘을 남겼어요" : r.body;   // 이모티콘만 남긴 댓글
Deno.serve(async (req) => {
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cfg } = await sb.from("push_config").select("*").eq("id", 1).single();
    if (!cfg || req.headers.get("x-push-secret") !== cfg.hook_secret) return json({ error: "forbidden" }, 403);

    const { table, record: r, slot: slot0 } = await req.json();
    webpush.setVapidDetails(cfg.contact, cfg.vapid_public, cfg.vapid_private);

    // v42: 대기열 처리 — 트리거가 쌓아둔 알림을 묶어서 처리 (여러 건을 한 번 실행으로)
    if (table === "drain") {
      const t0 = Date.now(), BUDGET = 100000; let done = 0, failed = 0;
      const slot = Math.min(4, Math.max(1, Number(slot0) || 1));   // v44: 동시에 최대 4곳 — 각자 자기 자리(slot)의 "돌고 있음" 표시만 관리
      const beat = () => sb.from("notify_workers").update({ running_until: new Date(Date.now() + 30000).toISOString() }).eq("slot", slot);
      const free = () => sb.from("notify_workers").update({ running_until: null }).eq("slot", slot);
      await beat();
      while (Date.now() - t0 < BUDGET) {
        const { data: jobs, error } = await sb.rpc("notify_claim", { p_n: 20 });
        if (error) { console.error("notify_claim", error.message); await free(); return json({ error: error.message }, 500); }   // 다시 부르지 않음(실패가 반복되면 무한 호출되므로) — 1분 안전망이 다시 깨움
        if (!jobs || !jobs.length) {
          // 곧 처리할 것(새 게시물 5초 대기)이 남았으면 잠깐 기다렸다 다시
          const { data: soon } = await sb.from("notify_queue").select("id").is("done_at", null).lt("attempts", 3)
            .lte("run_after", new Date(Date.now() + 8000).toISOString()).is("claimed_at", null).limit(1);
          if (soon && soon.length) { await new Promise((res) => setTimeout(res, 1000)); await beat(); continue; }
          // 끝내기 전: '돌고 있음' 표시를 먼저 지우고 한 번 더 확인 (그 사이 들어온 것 놓치지 않게)
          await free();
          const { data: last } = await sb.from("notify_queue").select("id").is("done_at", null).lt("attempts", 3)
            .lte("run_after", new Date().toISOString()).is("claimed_at", null).limit(1);
          if (last && last.length) { await beat(); continue; }
          return json({ drained: done, failed });
        }
        await Promise.all(jobs.map(async (j: any) => {
          try {
            let out: any;
            if (j.tbl === "broadcasts") {   // 전체 공지는 오래 걸리니 따로 실행 (메시지 알림이 기다리지 않게)
              const go = fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/notify", { method: "POST", headers: { "Content-Type": "application/json", "x-push-secret": cfg.hook_secret },
                body: JSON.stringify({ table: "broadcasts", record: j.record }) }).catch((e) => console.error("broadcast spawn", String(e)));
              try { (globalThis as any).EdgeRuntime.waitUntil(go); } catch (_) { await go; }
              out = { spawned: true };
            } else out = await handle(j.tbl, j.record, true);
            await sb.from("notify_queue").update({ done_at: new Date().toISOString(), err: null }).eq("id", j.id); done++;
            return out;
          } catch (e) {
            failed++; console.error("queue job", j.id, j.tbl, String(e));
            await sb.from("notify_queue").update({ err: String(e).slice(0, 500), claimed_at: null }).eq("id", j.id);
          }
        }));
        await beat();
      }
      // 시간이 다 되면 다음 실행에 넘김
      await free();
      try { await sb.rpc("notify_kick_now"); } catch (_) {}
      return json({ drained: done, failed, continued: true });
    }
    return json(await handle(table, r, false));

    async function handle(table: string, r: any, queued: boolean): Promise<any> {

      // 회원은 '필요한 가족'만 불러옴 (예전: 매 요청마다 전체 회원 조회)
      const COLS = "user_id,phone,nickname,role,chon,side,family_id";
      const memCache = new Map<string, any[]>();
      async function membersOf(fid: string): Promise<any[]> {
        if (!fid) return [];
        if (!memCache.has(fid)) { const { data } = await sb.from("members").select(COLS).eq("family_id", fid); memCache.set(fid, data ?? []); }
        return memCache.get(fid)!;
      }
      let fam: any[] = [];
      if (r?.family_id) fam = await membersOf(r.family_id);
      else if (!["feed_check", "invites", "broadcasts"].includes(table)) console.warn("family_id 없는 기록 — 알림 안 보냄", table);   // 예전엔 전체 회원을 읽었음(사용자 많으면 함수가 멈춤)
      const byId: Record<string, any> = Object.fromEntries(fam.map((m: any) => [m.user_id, m]));
      let author: any = r?.created_by ? byId[r.created_by] : null;
      if (r?.created_by && !author) { const { data } = await sb.from("members").select(COLS).eq("user_id", r.created_by).limit(1).maybeSingle(); author = data; }
      const nick = author?.nickname || "가족";
      const notMe = (m: any) => !author || m.phone !== author.phone;
      const close = (m: any) => m.role === "parent" || (m.chon ?? 99) <= 1;   // 가까운 가족(부모·가족)만 그룹 대화방
      const canSee = (m: any, post: any) => Array.isArray(post.allow_phones) && post.allow_phones.length ? (m.user_id === post.created_by || post.allow_phones.includes(m.phone)) : m.role === "parent" || m.user_id === post.created_by || (sideOK(m, post.vis_side) && m.chon <= post.max_chon);

      const results: any[] = [];
      async function send(recipients: string[], pref: string, msg: { title: string; body: string; url: string; tag: string; room?: string; target?: string; collapse?: string }, isMsg = false, section = "", famId = "", perUser?: (uid: string) => any) {
        msg = { ...msg, fam: famId || r?.family_id || "" } as any;   // 알림을 누르면 그 스페이스로 가도록
        const forUser = (uid: string) => (perUser ? { ...msg, ...(perUser(uid) || {}) } : msg);
        if (author?.phone && recipients.length) {   // 차단한 사이면 뺌 (어느 쪽이 차단했든)
          const { data: bl } = await sb.from("blocks").select("blocker_phone,blocked_phone").eq("active", true).or(`blocker_phone.eq.${author.phone},blocked_phone.eq.${author.phone}`);
          if (bl?.length) {
            const off = new Set(bl.map((b: any) => b.blocker_phone === author.phone ? b.blocked_phone : b.blocker_phone));
            const ph: Record<string, string> = Object.fromEntries((await membersOf(famId || r?.family_id)).map((m: any) => [m.user_id, m.phone]));
            recipients = recipients.filter((u) => !off.has(ph[u]));
          }
        }
        if (!recipients.length) return { sent: 0, recipients: 0 };
        if (section && famId) { try { await sb.rpc("add_notis", { p_uids: recipients, p_family: famId, p_section: section, p_title: msg.title, p_body: String(msg.body ?? "").slice(0, 140), p_url: msg.url || "./", p_target: msg.target || "", p_tag: msg.tag || "" }); } catch (_) {} }
        let sq = sb.from("push_subscriptions").select("*").in("user_id", recipients);
        if (pref) sq = sq.eq(pref, true);   // pref 비어있으면(중요 공지) 알림 설정 무시
        const { data: subs } = await sq;
        const payload = JSON.stringify({ ...msg, body: String(msg.body ?? "").slice(0, 140), room: msg.room || "", target: msg.target || "" });
        let sent = 0, removed = 0;
        const webSubs = (subs ?? []).filter((s: any) => s.endpoint && !s.native_token);
        const natSubs = (subs ?? []).filter((s: any) => s.native_token && s.platform === "android");
        const iosSubs = (subs ?? []).filter((s: any) => s.native_token && s.platform === "ios");
        await Promise.all(webSubs.map(async (s: any) => {
          try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high" }); sent++; }
          catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) { await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint); removed++; } }
        }));
        if (natSubs.length) {
          const at = await fcmAccessToken(cfg);
          if (at) await Promise.all(natSubs.map(async (s: any) => {
            const rr = await fcmSend(at, cfg.fcm_project_id || "gia-4733f", s.native_token, forUser(s.user_id));
            if (rr === 1) sent++; else if (rr === -1) { await sb.from("push_subscriptions").delete().eq("native_token", s.native_token); removed++; }
          }));
        }
        if (iosSubs.length) {
          const jwt = await apnsAuthJwt(cfg);
          if (jwt) {
            const prodFirst = cfg.apns_production !== false;
            const uids = iosSubs.map((s: any) => s.user_id);
            const badgeMap: Record<string, number> = {};
            try { const { data: bd } = await sb.rpc("users_unread", { p_uids: uids }); (bd || []).forEach((row: any) => { badgeMap[row.uid] = row.cnt; }); } catch (_) {}
            const extraMap: Record<string, number> = {};
            try { const { data: ex } = await sb.rpc("users_noti_count", { p_uids: uids }); (ex || []).forEach((row: any) => { extraMap[row.uid] = row.total; }); } catch (_) {}
            await Promise.all(iosSubs.map(async (s: any) => {
              const mb = { ...forUser(s.user_id), badge: (badgeMap[s.user_id] ?? 0) + (extraMap[s.user_id] ?? 0) };
              let rr = await apnsSend(jwt, cfg, s.native_token, mb, prodFirst);
              if (rr === -2) rr = await apnsSend(jwt, cfg, s.native_token, mb, !prodFirst);
              if (rr === 1) sent++; else if (rr === -1) { await sb.from("push_subscriptions").delete().eq("native_token", s.native_token); removed++; }
            }));
          }
        }
        const out = { tag: msg.tag, sent, removed, recipients: recipients.length }; results.push(out); return out;
      }

      if (table === "feed_check") {
        const now = Date.now();
        try {
          const nowIso = new Date().toISOString();
          const { data: keepExp } = await sb.from("stories").select("*").eq("keep_as_post", true).lte("expires_at", nowIso);
          for (const s of keepExp ?? []) {
            // 찍은 날(taken_on)은 스토리 올린 날 그대로, 피드 순서(created_at)는 피드로 넘어온 지금 → 피드 맨 위
            const { data: np } = await sb.from("posts").insert({ caption: s.caption, taken_on: kstDay(s.created_at), created_at: new Date().toISOString(), category: s.post_category || "baby", tags: s.post_tags || [], max_chon: s.max_chon ?? 99, vis_side: s.vis_side, created_by: s.created_by, family_id: s.family_id }).select("id").single();
            if (np) await sb.from("post_photos").insert({ post_id: np.id, path: s.media_path, poster: s.media_poster, kind: s.kind, width: s.width, height: s.height, sort: 0, family_id: s.family_id });
            if (np) { try { const { data: scs } = await sb.from("story_comments").select("*").eq("story_id", s.id); if (scs && scs.length) await sb.from("post_comments").insert(scs.map((sc: any) => ({ post_id: np.id, body: sc.body, sticker: sc.sticker ?? null, created_by: sc.created_by, max_chon: sc.max_chon ?? 99, vis_side: sc.vis_side, created_at: sc.created_at, family_id: s.family_id }))); } catch (e) { console.error("story cmt carry", String(e)); } }
            await sb.from("stories").delete().eq("id", s.id);
          }
          await sb.from("stories").delete().eq("keep_as_post", false).lte("expires_at", nowIso);
          try { await sb.from("notifications").delete().not("read_at", "is", null).lt("read_at", new Date(now - 14 * 864e5).toISOString()); } catch (_) {}
        try { await sb.from("notify_queue").delete().not("done_at", "is", null).lt("done_at", new Date(now - 864e5).toISOString()); } catch (_) {}   // 처리 끝난 알림 기록은 하루 뒤 정리
        } catch (e) { console.error("story cleanup", String(e)); }
        try {
        // 알림 보낼 아기만 DB에서 한 번에 골라 "보냄" 표시까지 끝낸 목록 (아기 수와 상관없이 질의 1번)
        const { data: due, error: dueErr } = await sb.rpc("feed_due_claim");
        if (dueErr) console.error("feed_due_claim", dueErr.message);
        for (const b of due ?? []) {
          const name = String(b.baby_first || b.baby_name || "아기");
          const parents = (await membersOf(b.family_id)).filter((m: any) => m.role === "parent").map((m: any) => m.user_id);
          await send(parents, "notify_feed", {
            title: `🍼 ${name} 수유 시간이에요`, body: `마지막 수유(${kst(b.last_at)}) 후 ${hm(b.interval_min)}이 지났어요.`, url: "./#today", tag: "feed-" + b.baby_id, target: "today" }, false, "today", b.family_id);
        }
        const { data: evs } = await sb.from("baby_events").select("*").not("remind_min", "is", null).is("notified_at", null)
          .gte("starts_at", new Date(now - 3 * 864e5).toISOString()).lte("starts_at", new Date(now + 8 * 864e5).toISOString());
        const icon: Record<string, string> = { vaccine: "💉", hospital: "🏥", checkup: "🩺", anniv: "🎉", family: "👨‍👩‍👧", etc: "📌" };
        for (const ev of evs ?? []) {
          const at = new Date(ev.starts_at).getTime(), fire = at - ev.remind_min * 60000;
          if (now < fire || now - fire > 2 * 3600e3) continue;
          await sb.from("baby_events").update({ notified_at: new Date().toISOString() }).eq("id", ev.id);
          const dayDiff = Math.round((new Date(kstDay(at)).getTime() - new Date(kstDay(now)).getTime()) / 864e5);
          const when = (dayDiff === 0 ? "오늘" : dayDiff === 1 ? "내일" : dayDiff === 2 ? "모레" : `${dayDiff}일 뒤`) + (ev.all_day ? "" : ` ${kst(ev.starts_at)}`);
          const evFam = await membersOf(ev.family_id);
          const creator = evFam.find((m: any) => m.user_id === ev.created_by);
          // 공개범위(RLS ev_select와 동일): 만든 사람 / 공개 촌수·쪽 안의 사람 / 직접 지정한 사람만 — 못 보는 일정 알림은 절대 안 감
          const vc = ev.vis_chon ?? 99;
          const canSeeEv = (m: any) => (!!creator && m.phone === creator.phone) || (vc >= 0 && (m.chon ?? 99) <= vc && (m.chon ?? 99) < 99 && sideOK(m, ev.vis_side)) || (ev.vis_phones || []).includes(m.phone);
          const rec = evFam.filter((m: any) => {
            if (!canSeeEv(m)) return false;
            switch (ev.notify_scope) {
              case "me": return !!creator && m.phone === creator.phone;
              case "parents": return m.role === "parent";
              case "chon": return m.role === "parent" || m.chon <= (ev.notify_chon ?? 99);
              case "people": return (ev.notify_phones || []).includes(m.phone);
              default: return true;
            }
          }).map((m: any) => m.user_id);
          await send(rec, "notify_cal", { title: `${icon[ev.kind] || "📅"} ${ev.title}`, body: `${when}${ev.memo ? " · " + ev.memo : ""}`, url: "./#cal", tag: "cal-" + ev.id, target: "cal-" + ev.id }, false, "cal", ev.family_id);
        }
        } catch (e) { console.error("feed/cal push", String(e)); }
        return ({ table, results });
      }

      if (table === "ai_push") {   // v52: 지아 AI가 먼저 건 말(아침 브리핑·신청 기한). 누구에게 보낼지·껐는지는 DB(ai_brief_run)에서 이미 정함 → 그 사람 기기에만 보냄
        if (!r?.user_id) return ({ table, skipped: "no_user" });
        return (await send([r.user_id], "", { title: String(r.title || "지아 AI"), body: String(r.body || ""), url: "./#chat", tag: "ai-" + r.user_id, target: "ai" }, false, "", r.family_id));
      }

      if (table === "live") {   // v55: 잠금화면 큰 카드(누구에게 무엇을 보낼지는 DB의 live_plan이 정함) · v56: 홈 화면 위젯 새로 그리기
        const card = async () => {
          const { data: plan, error } = await sb.rpc("live_plan", { p_family: r.family_id, p_baby: r.baby_id });
          if (error) { console.error("live_plan", error.message); return 0; }
          if (!plan?.length) return 0;
          const jwt = await apnsAuthJwt(cfg); if (!jwt) return 0;
          const res = await Promise.all(plan.map(async (x: any) => { const n = await apnsLive(jwt, cfg, x, cfg.apns_production !== false); if (n === -1) await sb.rpc("live_gone", { p_apns: x.apns }); return n; }));
          return res.filter((n: number) => n === 1).length;
        };
        const [cards, widgets] = await Promise.all([card(), wakeWidgets(sb, cfg, r.family_id)]);
        console.log("live", JSON.stringify({ cards, widgets }));   // 몇 곳에 갔는지(누구인지는 적지 않음)
        return ({ table, cards, widgets });
      }
      if (table === "sticker_gift") {   // v54: 이모티콘 선물 → 받은 스페이스의 엄마·아빠에게
        if (r.to) return (await send([r.to], "", { title: `🎁 ${nick}님이 이모티콘을 선물했어요`, body: `'${r.name}' ${r.n}개 · 나만 쓸 수 있어요`, url: "./#chat", tag: "stk-" + r.id, target: "stk-" + r.id }, false, "chat", r.family_id));   // 한 사람에게 준 선물
        return (await send(fam.filter((m: any) => notMe(m) && m.role === "parent").map((m: any) => m.user_id), "", {
          title: `🎁 ${nick}님이 이모티콘을 선물했어요`, body: `'${r.name}' ${r.n}개`, url: "./#chat", tag: "stk-" + r.id, target: "stk-" + r.id }, false, "chat", r.family_id));
      }
      if (table === "invites") {
        const phone = String(r.phone || "").replace(/\D/g, "");
        const fid = r.family_id;
        const { data: accts0 } = await sb.from("members").select(COLS).eq("phone", phone);
        const accts = accts0 ?? [];
        const inFam = new Set(accts.filter((m: any) => m.family_id === fid).map((m: any) => m.user_id));
        const recipients = [...new Set(accts.map((m: any) => m.user_id))].filter((u) => !inFam.has(u));
        if (!recipients.length) return ({ table, skipped: "no_account" });
        const { data: fam2 } = await sb.from("families").select("baby_first,baby_name").eq("id", fid).maybeSingle();
        const bn = String(fam2?.baby_first || fam2?.baby_name || "가족");
        // 다른 스페이스 단체방 초대 (chat_add_outsider 가 직접 넣은 알림): 누가 어느 방에 초대했는지 알려줌
        if (r.room_name) return (await send(recipients, "notify_msg", {
          title: "💌 대화방 초대", body: `${r.by_name || "가족"}님이 '${r.room_name}' 대화방에 초대했어요. (${bn}네)`, url: "./#chat", tag: "invite-" + fid, target: "invite" }));
        if (Number(r.chon) === 99) {   // 방 초대로 같이 만들어진 초대 줄이면 위 알림 하나만 보냄
          const { data: rc } = await sb.from("chat_consents").select("room").eq("family_id", fid).eq("phone", phone).gte("created_at", new Date(Date.now() - 60000).toISOString()).limit(1);
          if (rc && rc.length) return ({ table, skipped: "room_invite" });
        }
        return (await send(recipients, "notify_msg", {
          title: "💌 가족 초대", body: `${bn}네 가족 앨범에 초대받았어요. 앱에서 수락해주세요.`, url: "./", tag: "invite-" + fid, target: "invite" }));
      }
      if (table === "messages") {
        const room = r.room || "family";
        let recipients: string[] = [], title = "", tag = "";
        if (room.startsWith("dm:")) {
          const phones = room.slice(3).split("-");
          recipients = fam.filter((m: any) => phones.includes(m.phone) && notMe(m)).map((m: any) => m.user_id);
          title = `💌 ${nick}`; tag = room;
        } else if (room.startsWith("r:")) {
          const { data: rm } = await sb.from("chat_room_members").select("phone").eq("room", room);
          const phones = (rm ?? []).map((x: any) => x.phone);
          const { data: info } = await sb.from("chat_rooms").select("name").eq("id", room).maybeSingle();
          recipients = fam.filter((m: any) => phones.includes(m.phone) && notMe(m)).map((m: any) => m.user_id);
          title = `💬 ${nick} · ${info?.name || "단체 대화방"}`; tag = room;
        } else if (room === "paternal" || room === "maternal") {
          const side = room === "paternal" ? "P" : "M";
          const { data: so } = await sb.from("side_room_out").select("phone").eq("family_id", r.family_id).eq("room", room).eq("is_out", true);
          const sout = new Set((so ?? []).map((x: any) => x.phone));   // 방을 나간 사람
          recipients = fam.filter((m: any) => notMe(m) && close(m) && !sout.has(m.phone) && (m.role === "parent" || m.side === "B" || m.side === side)).map((m: any) => m.user_id);
          title = `💬 ${nick} · ${room === "paternal" ? "친가" : "외가"} 대화방`; tag = room;
        } else {
          const { data: fo } = await sb.from("family_room_out").select("phone").eq("family_id", r.family_id);
          const out = new Set((fo ?? []).map((x: any) => x.phone));
          recipients = fam.filter((m: any) => notMe(m) && close(m) && !out.has(m.phone)).map((m: any) => m.user_id);
          title = `💬 ${nick} · 가족 대화방`; tag = "chat";
        }
        // v46 메시지 요청: 거절한 사람에겐 알림 없음, 아직 허용 전인 사람에겐 "메시지 요청" 알림 한 번만(내용은 안 보임)
        if (room.startsWith("dm:") || room.startsWith("r:")) {
          const { data: cs } = await sb.from("chat_consents").select("phone,status,notified").eq("family_id", r.family_id).eq("room", room);
          const st: Record<string, any> = Object.fromEntries((cs ?? []).map((c: any) => [c.phone, c]));
          const stOf = (uid: string) => st[byId[uid]?.phone];
          const ask = recipients.filter((u) => stOf(u)?.status === "pending" && !stOf(u)?.notified);
          recipients = recipients.filter((u) => !stOf(u) || stOf(u).status === "accepted");
          if (ask.length) {
            await sb.from("chat_consents").update({ notified: true }).eq("family_id", r.family_id).eq("room", room).in("phone", ask.map((u) => byId[u].phone));
            await send(ask, "notify_msg", { title: `💌 ${nick}님의 메시지 요청`, body: room.startsWith("r:") ? "단체 대화방에 초대받았어요. 앱에서 허용하면 들어가요." : "앱에서 허용하면 대화를 시작할 수 있어요.", url: "./#chat", tag: "req-" + room, room }, true);
          }
        }
        const body = r.kind === "sticker" ? "😊 스티커를 보냈어요" : r.kind === "file" ? ("📄 " + (r.file_name || "파일")) : r.kind === "poll" ? ("📊 " + ((r.poll && r.poll.q) || "투표")) : r.kind === "storyreply" ? ("💬 스토리에 답장: " + (r.body || "")) : (r.body || (r.kind === "video" ? "🎬 영상을 보냈어요" : r.kind === "image" ? "📷 사진을 보냈어요" : r.kind === "post" ? "📷 게시물을 보냈어요" : ""));
        // 카톡처럼 묶기: 같은 방 알림은 하나로 교체되고(가족별 구분), 안 읽은 게 2개 이상이면 개수를 보여줌
        const collapse = (String(r.family_id || "").slice(0, 8) + ":" + room).slice(0, 64);
        const unread: Record<string, number> = {};
        try { const { data: ur } = await sb.rpc("room_unread_for", { p_uids: recipients, p_room: room, p_family: r.family_id }); (ur || []).forEach((x: any) => { unread[x.uid] = x.cnt; }); } catch (_) {}
        const perUser = (uid: string) => { const n = unread[uid] || 0; return n > 1 ? { body: `💬 새 메시지 ${n >= 999 ? "999+" : n}개 · ${body}` } : null; };
        return (await send(recipients, "notify_msg", { title, body, url: "./#chat", tag, room, collapse }, true, "", "", perUser));
      }
      if (table === "baby_logs") {
        const KN: Record<string, string> = { breast: "🤱 모유수유", formula: "🍼 분유", pumped: "🥛 유축 모유", pump: "💧 유축", solid: "🥣 이유식", diaper: "🧩 기저귀", sleep: "😴 수면", bath: "🛁 목욕", temp: "🌡️ 체온", med: "💊 투약", note: "📝 메모" };
        const label = KN[r.kind] || "기록";
        const mc = r.max_chon ?? 99;
        const canSeeLog = (m: any) => m.role === "parent" || m.user_id === r.created_by || (sideOK(m, r.vis_side) && mc >= 0 && m.chon <= mc && (m.chon ?? 99) < 99);   // 친구(99촌)는 하루 기록 알림 제외
        let solidTxt = "";
        if (r.kind === "solid") { try { const o = JSON.parse(r.detail || "{}"); solidTxt = [Array.isArray(o.f) ? o.f.join(", ") : "", r.amount_ml ? `${r.amount_ml}${o.u === "g" ? "g" : "ml"}` : ""].filter(Boolean).join(" · "); } catch (_) { solidTxt = String(r.detail || ""); } }
        const body = r.memo ? r.memo : (r.kind === "note" ? "메모를 남겼어요" : (solidTxt || "기록했어요"));
        const who = fam.filter((m: any) => notMe(m) && canSeeLog(m)), uids = (p: boolean) => who.filter((m: any) => (m.role === "parent") === p).map((m: any) => m.user_id);
        const msg = { title: `📋 ${nick}님· ${label} 기록`, body, url: "./#today", tag: "log-" + r.id, target: "log-" + r.id };
        const p1 = await send(uids(true), "notify_log", msg, false, "today", r.family_id);
        const p2 = await send(uids(false), "notify_log_kin", msg, false, "today", r.family_id);
        return { parents: p1, kin: p2 };
      }
      if (table === "posts") {
        if (!queued) await new Promise((res) => setTimeout(res, 5000));   // 대기열로 오면 이미 5초 뒤에 옴
        const { data: post } = await sb.from("posts").select("id,caption,category,max_chon,vis_side,allow_phones,created_by,family_id").eq("id", r.id).maybeSingle();
        if (!post) return ({ skipped: "deleted" });
        const { data: ph } = await sb.from("post_photos").select("kind").eq("post_id", r.id);
        const nV = (ph ?? []).filter((x: any) => x.kind === "video").length, nI = (ph ?? []).length - nV;
        const what = [nI ? `사진 ${nI}장` : "", nV ? `영상 ${nV}개` : ""].filter(Boolean).join(" · ");
        const pFam = await membersOf(post.family_id);
        return (await send(pFam.filter((m: any) => notMe(m) && canSee(m, post)).map((m: any) => m.user_id), "notify_post", {
          title: `📷 ${nick}님이 새 게시물을 올렸어요`, body: post.caption || what || "새 게시물", url: "./#album", tag: "post-" + r.id, target: "post-" + r.id }, false, "album", post.family_id));
      }
      if (table === "album_batch") {   // 앨범에 한꺼번에 추가: 묶음에 알림 한 번
        const { data: ps } = await sb.from("posts").select("id,taken_on,max_chon,vis_side,allow_phones,created_by,family_id").eq("batch_id", r.id).eq("album_only", true).order("taken_on", { ascending: false });
        if (!ps?.length) return ({ skipped: "deleted" });
        const { data: ph } = await sb.from("post_photos").select("kind").in("post_id", ps.map((x: any) => x.id));
        const nV = (ph ?? []).filter((x: any) => x.kind === "video").length, nI = (ph ?? []).length - nV;
        if (!nV && !nI) return ({ skipped: "empty" });
        const what = [nI ? `사진 ${nI}장` : "", nV ? `영상 ${nV}개` : ""].filter(Boolean).join(" · ");
        const pFam = await membersOf(ps[0].family_id);
        return (await send(pFam.filter((m: any) => notMe(m) && canSee(m, ps[0])).map((m: any) => m.user_id), "notify_post", {
          title: `🖼 ${nick}님이 앨범에 사진을 추가했어요`, body: what, url: "./#album", tag: "album-" + r.id, target: "album-" + ps[0].taken_on }, false, "album", ps[0].family_id));
      }
      if (table === "stories") {
        const mc = r.max_chon ?? 99;
        const canSeeSt = (m: any) => m.role === "parent" || m.user_id === r.created_by || (sideOK(m, r.vis_side) && m.chon <= mc);
        return (await send(fam.filter((m: any) => notMe(m) && canSeeSt(m)).map((m: any) => m.user_id), "notify_story", {
          title: `✨ ${nick}님이 스토리를 추가했어요`, body: r.caption || "새 스토리", url: "./#album", tag: "story-" + (author?.phone || r.created_by), target: "album" }, false, "album", r.family_id));
      }
      if (table === "story_comments") {
        const { data: story } = await sb.from("stories").select("id,created_by").eq("id", r.story_id).maybeSingle();
        if (!story) return ({ skipped: "no story" });
        const cmc = r.max_chon ?? 99;
        const canSeeCmt = (m: any) => m.role === "parent" || m.user_id === r.created_by || (sideOK(m, r.vis_side) && m.chon <= cmc);
        const { data: cs } = await sb.from("story_comments").select("created_by").eq("story_id", r.story_id);
        const phones = new Set([story.created_by, ...(cs ?? []).map((c: any) => c.created_by)].map((u) => byId[u]?.phone).filter(Boolean));
        return (await send(fam.filter((m: any) => phones.has(m.phone) && notMe(m) && canSeeCmt(m)).map((m: any) => m.user_id), "notify_story", {
          title: `💬 ${nick}님이 스토리에 댓글을 남겼어요`, body: cmtText(r), url: "./#album", tag: "story-cmt", target: "album" }, false, "album", r.family_id));
      }
      if (table === "post_comments") {
        const { data: post } = await sb.from("posts").select("id,created_by,max_chon,vis_side,allow_phones,family_id").eq("id", r.post_id).maybeSingle();
        if (!post) return ({ skipped: "no post" });
        const cmc = r.max_chon ?? 99, cmn = r.min_chon ?? 0; // min_chon 99 = 친구끼리만
        const canSeeCmt = (m: any) => m.role === "parent" || m.user_id === r.created_by || (sideOK(m, r.vis_side) && m.chon <= cmc && m.chon >= cmn);
        const pFam = await membersOf(post.family_id);
        const pById: Record<string, any> = Object.fromEntries(pFam.map((m: any) => [m.user_id, m]));
        const { data: cs } = await sb.from("post_comments").select("created_by").eq("post_id", r.post_id);
        const phones = new Set([post.created_by, ...(cs ?? []).map((c: any) => c.created_by)].map((u) => pById[u]?.phone).filter(Boolean));
        return (await send(pFam.filter((m: any) => phones.has(m.phone) && notMe(m) && canSee(m, post) && canSeeCmt(m)).map((m: any) => m.user_id), "notify_cmt", {
          title: r.parent_id ? `↪ ${nick}님이 답글을 남겼어요` : `💬 ${nick}님이 댓글을 남겼어요`, body: cmtText(r), url: "./#album", tag: "cmt-" + r.post_id, target: "cmt-" + r.post_id }, false, "album", post.family_id));
      }
      if (table === "broadcasts") {
        // 운영 공지 푸시: 대상 가족(family_ids, 비어있으면 전체) × 대상(전체/부모만) × 알림설정 존중(중요공지는 무시)
        // 사용자가 많아도 되게 500명씩 나눠 보내고, 함수 시간(약 100초)이 다 되면 다음 순번부터 자기 자신을 다시 부름
        const fids: string[] = Array.isArray(r.family_ids) ? r.family_ids : [];
        const PAGE = 500, BUDGET = 100000, t0 = Date.now();
        let sentTot = Number(r._sent || 0), recTot = Number(r._rec || 0), last = String(r._last || "");
        const isAd = !!r.is_ad;
        if (isAd) {   // 광고: 밤 9시~아침 8시(한국)엔 보내지 않음 (별도 야간 동의를 받지 않으므로)
          const h = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hour12: false })) % 24;
          if (h >= 21 || h < 8) { console.warn("night ad blocked", r.id); return ({ skipped: "night_ad" }); }
        }
        const msg = { title: (isAd ? "(광고) " : "") + (r.title || "📢 Gia 소식"), body: (r.body || "") + (isAd ? "\n수신거부: 앱 설정 › 알림 › 광고성 정보 받기" : ""), url: r.url || "./", tag: "broadcast-" + (r.id || Date.now()), target: "news" };
        while (true) {
          let mq = sb.from("members").select("user_id").order("user_id").limit(PAGE);   // 마지막 사람 다음부터 (건너뛰기 없이 → 많아도 빠름)
          if (last) mq = mq.gt("user_id", last);
          if (fids.length) mq = mq.in("family_id", fids);
          if (r.audience === "parents") mq = mq.eq("role", "parent");
          const { data: rows, error } = await mq; if (error) { console.error("broadcast page", error.message); break; }
          const all = [...new Set((rows ?? []).map((m: any) => m.user_id))] as string[];   // 여러 가족 회원은 같은 사람 한 번만
          let ids = all;
          if (isAd && all.length) {   // 광고는 광고 수신에 동의한 사람만
            const { data: ok } = await sb.from("user_consents").select("user_id").in("user_id", all).eq("marketing", true);
            const yes = new Set((ok ?? []).map((x: any) => x.user_id)); ids = all.filter((u) => yes.has(u));
          }
          if (all.length) last = all[all.length - 1];
          if (ids.length) { const out: any = await send(ids, r.ignore_pref ? "" : "notify_news", msg); sentTot += out.sent ?? 0; recTot += ids.length; }
          if ((rows ?? []).length < PAGE) break;
          if (Date.now() - t0 > BUDGET) {
            try { await sb.from("broadcasts").update({ sent: sentTot, recipients: recTot }).eq("id", r.id); } catch (_) {}
            const next = fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/notify", { method: "POST", headers: { "Content-Type": "application/json", "x-push-secret": cfg.hook_secret },
              body: JSON.stringify({ table: "broadcasts", record: { ...r, _sent: sentTot, _rec: recTot, _last: last } }) }).catch((e) => console.error("broadcast next", String(e)));
            try { (globalThis as any).EdgeRuntime.waitUntil(next); } catch (_) { await next; }
            return ({ continued: last, sent: sentTot });
          }
        }
        try { await sb.from("broadcasts").update({ sent: sentTot, recipients: recTot }).eq("id", r.id); } catch (_) {}
        return ({ sent: sentTot, recipients: recTot });
      }
      return ({ skipped: "table" });
    }
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
