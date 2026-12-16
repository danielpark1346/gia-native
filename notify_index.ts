// 웹 푸시(VAPID) + 네이티브 FCM(안드로이드) + 네이티브 APNs(iOS). 가족 단위 발송.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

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
    const pem = sa.private_key.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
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
    const body = { message: { token, notification: { title: m.title, body: String(m.body ?? "").slice(0, 140) }, data: { url: m.url || "./", room: m.room || "", target: m.target || "", tag: m.tag || "" }, android: { priority: "high", notification: { sound: "default", tag: m.tag || undefined } }, apns: { headers: { "apns-priority": "10" }, payload: { aps: { sound: "default", "thread-id": m.tag || undefined } } } } };
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return 1;
    const t = await res.text();
    if (res.status === 404 || /not.?registered|invalid.?argument|unregistered/i.test(t)) return -1;
    console.error("fcmSend", res.status, t.slice(0, 200)); return 0;
  } catch (e) { console.error("fcmSend ex", String(e)); return 0; }
}

// ===== APNs (네이티브 iOS, .p8 토큰 인증) =====
// JWT는 최대 60분 재사용 가능(애플 권장: 20분 이상 간격 갱신). 40분 캐시.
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
    const pem = String(cfg.apns_key).replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", der.buffer, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const sigBuf = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
    const sig = b64url(String.fromCharCode(...new Uint8Array(sigBuf)));
    const jwt = `${unsigned}.${sig}`;
    _apnsTok = { t: jwt, exp: Date.now() + 40 * 60 * 1000 };
    return jwt;
  } catch (e) { console.error("apnsAuthJwt", String(e)); return null; }
}
// 반환: 1 성공 / -1 토큰 폐기(삭제) / -2 환경 불일치(반대 환경 재시도) / 0 기타 오류
async function apnsSend(jwt: string, cfg: any, deviceToken: string, m: any, prod: boolean): Promise<number> {
  const host = prod ? "api.push.apple.com" : "api.sandbox.push.apple.com";
  const payload = JSON.stringify({
    aps: { alert: { title: m.title, body: String(m.body ?? "").slice(0, 140) }, sound: "default", "thread-id": m.tag || undefined, badge: (typeof m.badge === "number" ? m.badge : undefined) },
    url: m.url || "./", room: m.room || "", target: m.target || "", tag: m.tag || "",
  });
  try {
    const res = await fetch(`https://${host}/3/device/${deviceToken}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}`, "apns-topic": cfg.apns_bundle_id || "com.giafamily.gia", "apns-push-type": "alert", "apns-priority": "10", "Content-Type": "application/json" },
      body: payload,
    });
    if (res.ok) return 1;
    const t = await res.text();
    if (res.status === 410 || /Unregistered/i.test(t)) return -1;
    if (res.status === 400 && /BadDeviceToken|BadEnvironment|DeviceTokenNotForTopic/i.test(t)) return -2;
    console.error("apnsSend", res.status, t.slice(0, 200)); return 0;
  } catch (e) { console.error("apnsSend ex", String(e)); return 0; }
}

Deno.serve(async (req) => {
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cfg } = await sb.from("push_config").select("*").eq("id", 1).single();
    if (!cfg || req.headers.get("x-push-secret") !== cfg.hook_secret) return json({ error: "forbidden" }, 403);

    const { table, record: r } = await req.json();
    webpush.setVapidDetails(cfg.contact, cfg.vapid_public, cfg.vapid_private);

    const { data: members } = await sb.from("members").select("user_id,phone,nickname,role,chon,side,family_id");
    const all = members ?? [];
    const fam = all.filter((m: any) => !r || !r.family_id || m.family_id === r.family_id);
    const byId: Record<string, any> = Object.fromEntries(all.map((m: any) => [m.user_id, m]));
    const author = r?.created_by ? byId[r.created_by] : null;
    const nick = author?.nickname || "가족";
    const notMe = (m: any) => !author || m.phone !== author.phone;
    const canSee = (m: any, post: any) => m.role === "parent" || m.user_id === post.created_by || (sideOK(m, post.vis_side) && m.chon <= post.max_chon);

    const results: any[] = [];
    async function send(recipients: string[], pref: string, msg: { title: string; body: string; url: string; tag: string; room?: string; target?: string }) {
      if (!recipients.length) return { sent: 0 };
      const { data: subs } = await sb.from("push_subscriptions").select("*").in("user_id", recipients).eq(pref, true);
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
          const rr = await fcmSend(at, cfg.fcm_project_id || "gia-4733f", s.native_token, msg);
          if (rr === 1) sent++; else if (rr === -1) { await sb.from("push_subscriptions").delete().eq("native_token", s.native_token); removed++; }
        }));
      }
      if (iosSubs.length) {
        const jwt = await apnsAuthJwt(cfg);
        if (jwt) {
          const prodFirst = cfg.apns_production !== false;
          const badgeMap: Record<string, number> = {};
          try { const { data: bd } = await sb.rpc("users_unread", { p_uids: iosSubs.map((s: any) => s.user_id) }); (bd || []).forEach((r: any) => { badgeMap[r.uid] = r.cnt; }); } catch (_) {}
          await Promise.all(iosSubs.map(async (s: any) => {
            const mb = { ...msg, badge: badgeMap[s.user_id] ?? 0 };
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
      // 스토리 정리(24h 후 게시글 전환 / 만료 삭제) — 먼저 실행해 다른 로직 오류의 영향 안 받게
      try {
        const nowIso = new Date().toISOString();
        const { data: keepExp } = await sb.from("stories").select("*").eq("keep_as_post", true).lte("expires_at", nowIso);
        for (const s of keepExp ?? []) {
          const { data: np } = await sb.from("posts").insert({ caption: s.caption, taken_on: kstDay(s.created_at), created_at: s.created_at, category: s.post_category || "baby", tags: s.post_tags || [], max_chon: s.max_chon ?? 99, vis_side: s.vis_side, created_by: s.created_by, family_id: s.family_id }).select("id").single();
          if (np) await sb.from("post_photos").insert({ post_id: np.id, path: s.media_path, poster: s.media_poster, kind: s.kind, width: s.width, height: s.height, sort: 0, family_id: s.family_id });
          // 스토리 댓글 → 게시글 댓글로 가져오기 (스토리 삭제 전에 복사; 삭제 시 cascade로 사라지므로)
          if (np) { try { const { data: scs } = await sb.from("story_comments").select("*").eq("story_id", s.id); if (scs && scs.length) await sb.from("post_comments").insert(scs.map((sc: any) => ({ post_id: np.id, body: sc.body, created_by: sc.created_by, max_chon: sc.max_chon ?? 99, vis_side: sc.vis_side, created_at: sc.created_at, family_id: s.family_id }))); } catch (e) { console.error("story cmt carry", String(e)); } }
          await sb.from("stories").delete().eq("id", s.id);
        }
        await sb.from("stories").delete().eq("keep_as_post", false).lte("expires_at", nowIso);
      } catch (e) { console.error("story cleanup", String(e)); }
      // 아기별 수유 리마인더
      try {
      const { data: babies } = await sb.from("babies").select("id,family_id,baby_first,baby_name,feed_interval_min,last_feed_notified");
      for (const b of babies ?? []) {
        const { data: last } = await sb.from("baby_logs").select("id,started_at").eq("baby_id", b.id).in("kind", ["breast", "formula", "pumped"]).order("started_at", { ascending: false }).limit(1).maybeSingle();
        if (!last) continue;
        const interval = b.feed_interval_min ?? 180;
        const due = new Date(last.started_at).getTime() + interval * 60000;
        if (now >= due && now - due <= 60 * 60000 && b.last_feed_notified !== last.id) {
          await sb.from("babies").update({ last_feed_notified: last.id }).eq("id", b.id);
          const name = String(b.baby_first || b.baby_name || "아기").replace(/^박/, "");
          const parents = all.filter((m: any) => m.role === "parent" && m.family_id === b.family_id).map((m: any) => m.user_id);
          await send(parents, "notify_feed", {
            title: `🍼 ${name} 수유 시간이에요`, body: `마지막 수유(${kst(last.started_at)}) 후 ${hm(interval)}이 지났어요.`, url: "./#today", tag: "feed-" + b.id, target: "today" });
        }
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
        const creator = byId[ev.created_by];
        const evFam = all.filter((m: any) => m.family_id === ev.family_id);
        const rec = evFam.filter((m: any) => {
          if (!sideOK(m, ev.vis_side) && m.role !== "parent" && !(creator && m.phone === creator.phone)) return false;
          switch (ev.notify_scope) {
            case "me": return !!creator && m.phone === creator.phone;
            case "parents": return m.role === "parent";
            case "chon": return m.role === "parent" || m.chon <= (ev.notify_chon ?? 99);
            case "people": return (ev.notify_phones || []).includes(m.phone);
            default: return true;
          }
        }).map((m: any) => m.user_id);
        await send(rec, "notify_cal", { title: `${icon[ev.kind] || "📅"} ${ev.title}`, body: `${when}${ev.memo ? " · " + ev.memo : ""}`, url: "./#cal", tag: "cal-" + ev.id, target: "cal-" + ev.id });
      }
      } catch (e) { console.error("feed/cal push", String(e)); }
      return json({ table, results });
    }

    if (table === "invites") {
      const phone = String(r.phone || "").replace(/\D/g, "");
      const fid = r.family_id;
      const accts = all.filter((m: any) => m.phone === phone);
      const inFam = new Set(accts.filter((m: any) => m.family_id === fid).map((m: any) => m.user_id));
      const recipients = [...new Set(accts.map((m: any) => m.user_id))].filter((u) => !inFam.has(u));
      if (!recipients.length) return json({ table, skipped: "no_account" });
      const { data: fam2 } = await sb.from("families").select("baby_name").eq("id", fid).maybeSingle();
      const bn = String(fam2?.baby_name || "가족").replace(/^박/, "");
      return json(await send(recipients, "notify_msg", {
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
        recipients = fam.filter((m: any) => notMe(m) && (m.role === "parent" || m.side === "B" || m.side === side)).map((m: any) => m.user_id);
        title = `💬 ${nick} · ${room === "paternal" ? "친가" : "외가"} 대화방`; tag = room;
      } else {
        const { data: fo } = await sb.from("family_room_out").select("phone").eq("family_id", r.family_id);
        const out = new Set((fo ?? []).map((x: any) => x.phone));
        recipients = fam.filter((m: any) => notMe(m) && !out.has(m.phone)).map((m: any) => m.user_id);
        title = `💬 ${nick} · 가족 대화방`; tag = "chat";
      }
      const body = r.kind === "sticker" ? "😊 스티커를 보냈어요" : r.kind === "file" ? ("📄 " + (r.file_name || "파일")) : r.kind === "poll" ? ("📊 " + ((r.poll && r.poll.q) || "투표")) : r.kind === "storyreply" ? ("💬 스토리에 답장: " + (r.body || "")) : (r.body || (r.kind === "video" ? "🎬 영상을 보냈어요" : r.kind === "image" ? "📷 사진을 보냈어요" : r.kind === "post" ? "📷 게시물을 보냈어요" : ""));
      return json(await send(recipients, "notify_msg", { title, body, url: "./#chat", tag, room }));
    }
    if (table === "baby_logs") {
      const KN: Record<string, string> = { breast: "🤱 모유수유", formula: "🍼 분유", pumped: "🥛 유축 모유", pump: "💧 유축", diaper: "🧩 기저귀", sleep: "😴 수면", bath: "🛁 목욕", temp: "🌡️ 체온", med: "💊 투약", note: "📝 메모" };
      const label = KN[r.kind] || "기록";
      const mc = r.max_chon ?? 99;
      const canSeeLog = (m: any) => m.role === "parent" || m.user_id === r.created_by || (sideOK(m, r.vis_side) && mc >= 0 && m.chon <= mc);
      const body = r.memo ? r.memo : (r.kind === "note" ? "메모를 남겼어요" : "기록했어요");
      return json(await send(fam.filter((m: any) => notMe(m) && canSeeLog(m)).map((m: any) => m.user_id), "notify_log", {
        title: `📋 ${nick}님· ${label} 기록`, body, url: "./#today", tag: "log-" + r.id, target: "log-" + r.id }));
    }
    if (table === "posts") {
      await new Promise((res) => setTimeout(res, 5000));
      const { data: post } = await sb.from("posts").select("id,caption,category,max_chon,vis_side,created_by,family_id").eq("id", r.id).maybeSingle();
      if (!post) return json({ skipped: "deleted" });
      const { data: ph } = await sb.from("post_photos").select("kind").eq("post_id", r.id);
      const nV = (ph ?? []).filter((x: any) => x.kind === "video").length, nI = (ph ?? []).length - nV;
      const what = [nI ? `사진 ${nI}장` : "", nV ? `영상 ${nV}개` : ""].filter(Boolean).join(" · ");
      const pFam = all.filter((m: any) => m.family_id === post.family_id);
      return json(await send(pFam.filter((m: any) => notMe(m) && canSee(m, post)).map((m: any) => m.user_id), "notify_post", {
        title: `📷 ${nick}님이 새 게시물을 올렸어요`, body: post.caption || what || "새 게시물", url: "./#album", tag: "post-" + r.id, target: "post-" + r.id }));
    }
    if (table === "stories") {
      const mc = r.max_chon ?? 99;
      const canSeeSt = (m: any) => m.role === "parent" || m.user_id === r.created_by || (sideOK(m, r.vis_side) && m.chon <= mc);
      return json(await send(fam.filter((m: any) => notMe(m) && canSeeSt(m)).map((m: any) => m.user_id), "notify_story", {
        title: `✨ ${nick}님이 스토리를 추가했어요`, body: r.caption || "새 스토리", url: "./#album", tag: "story-" + (author?.phone || r.created_by), target: "album" }));
    }
    if (table === "story_comments") {
      const { data: story } = await sb.from("stories").select("id,created_by").eq("id", r.story_id).maybeSingle();
      if (!story) return json({ skipped: "no story" });
      const cmc = r.max_chon ?? 99;
      const canSeeCmt = (m: any) => m.role === "parent" || m.user_id === r.created_by || (sideOK(m, r.vis_side) && m.chon <= cmc);
      const { data: cs } = await sb.from("story_comments").select("created_by").eq("story_id", r.story_id);
      const phones = new Set([story.created_by, ...(cs ?? []).map((c: any) => c.created_by)].map((u) => byId[u]?.phone).filter(Boolean));
      return json(await send(fam.filter((m: any) => phones.has(m.phone) && notMe(m) && canSeeCmt(m)).map((m: any) => m.user_id), "notify_story", {
        title: `💬 ${nick}님이 스토리에 댓글을 남겼어요`, body: r.body, url: "./#album", tag: "story-cmt", target: "album" }));
    }
    if (table === "post_comments") {
      const { data: post } = await sb.from("posts").select("id,created_by,max_chon,vis_side,family_id").eq("id", r.post_id).maybeSingle();
      if (!post) return json({ skipped: "no post" });
      const cmc = r.max_chon ?? 99;
      const canSeeCmt = (m: any) => m.role === "parent" || m.user_id === r.created_by || (sideOK(m, r.vis_side) && m.chon <= cmc);
      const { data: cs } = await sb.from("post_comments").select("created_by").eq("post_id", r.post_id);
      const phones = new Set([post.created_by, ...(cs ?? []).map((c: any) => c.created_by)].map((u) => byId[u]?.phone).filter(Boolean));
      const pFam = all.filter((m: any) => m.family_id === post.family_id);
      return json(await send(pFam.filter((m: any) => phones.has(m.phone) && notMe(m) && canSee(m, post) && canSeeCmt(m)).map((m: any) => m.user_id), "notify_cmt", {
        title: r.parent_id ? `↪ ${nick}님이 답글을 남겼어요` : `💬 ${nick}님이 댓글을 남겼어요`, body: r.body, url: "./#album", tag: "cmt-" + r.post_id, target: "cmt-" + r.post_id }));
    }
    if (table === "broadcasts") {
      const { data: subs } = await sb.from("push_subscriptions").select("user_id").eq("notify_news", true);
      const recipients = [...new Set((subs ?? []).map((s: any) => s.user_id))];
      return json(await send(recipients, "notify_news", { title: r.title || "📢 Gia 소식", body: r.body || "", url: r.url || "./", tag: "broadcast-" + (r.id || Date.now()), target: "news" }));
    }
    return json({ skipped: "table" });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
