/* 앨범: 글 메뉴·고치기·영상 자르기 */

function openPostMenu(id) {
  const p0 = S.posts.find(x => x.id === id);
  if (!p0) return;
  // 메뉴는 "내 글이냐"로만 판단: 내 글=수정/삭제, 남의 글=신고/차단(+부모는 관리 삭제)
  const mine = p0.created_by === S.me.user_id || (S.members[p0.created_by]?.phone && S.members[p0.created_by].phone === S.me.phone);
  const mod = !mine && isParent();
  {
    const ap = S.members[p0.created_by];
    const ph = ap?.phone,
      nk = ap?.nickname || '작성자';
    return openReactSheet(
      'postMenu',
      { mine, mod },
      {
        edit: () => openPostEdit(id),
        del: () => deletePost(id),
        report: () => reportContent('post', id, ph, '이 게시물'),
        block: () => toggleBlock(ph, nk),
      },
    );
  }
}
async function deletePost(id) {
  const p0 = S.posts.find(x => x.id === id);
  if (!p0) return;
  if (
    !(await ask(`이 게시물을 삭제할까요?\n사진·영상 ${p0.post_photos.length}개와 댓글·하트도 함께 삭제되고 되돌릴 수 없어요.`, {
      ok: '삭제',
      bad: true,
    }))
  )
    return;
  const { error } = await DB.posts.deleteById(id);
  if (error) return toast('삭제 실패: ' + error.message);
  removeUnshared(p0.post_photos.flatMap(ph => [ph.path, ph.poster]));
  S.posts = S.posts.filter(x => x.id !== id);
  renderAlbum();
  closeModal();
  toast('게시물을 삭제했어요');
}
function openPostEdit(id) {
  const p0 = S.posts.find(x => x.id === id);
  if (!p0) return;
  const photos = [...p0.post_photos].sort((a, b) => a.sort - b.sort);
  return openReactSheet(
    'postEdit',
    {
      key: 'pe' + id,
      photos: photos.map(ph => ({ id: ph.id, thumb: thumbOf(ph), vid: isVid(ph) })),
      date: p0.taken_on,
      today: dkey(new Date()),
      accept: mediaAccept(),
      caption: p0.caption || '',
      baby: (p0.category || 'baby') === 'baby',
      tags: p0.tags || [],
      tagEnv: reactTagEnv(),
      visEnv: visEnvMe(),
      maxVideoMB: MAX_VIDEO_MB,
      vis: { max: p0.max_chon ?? 99, side: p0.vis_side, peopleSel: (p0.allow_phones || []).length > 0 },
      allow: p0.allow_phones || [],
      people: isFriendMe() ? [] : pickPeople(),
      poll: p0.poll,
      hadVotes: (p0.post_votes || []).length > 0,
    },
    {
      toast,
      who: whoCanSee,
      editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => keepTaken(f, editedFile(blob)).then(ok))),
      trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => (nf ? keepTaken(f, nf) : Promise.resolve(null)).then(ok))),
      editExisting: async pid => {
        const ph = photos.find(p => p.id === pid);
        if (!ph) return null;
        if (isVid(ph))
          return new Promise(ok =>
            openVideoTrimmer(
              async () => {
                const { data, error } = await DB.storage.download(ph.path);
                if (error || !data) throw error || new Error('no data');
                return new File([data], 'v.mp4', { type: data.type || 'video/mp4' });
              },
              nf => ok(nf || null),
            ),
          );
        toast('사진 불러오는 중…');
        const { data, error } = await DB.storage.download(ph.path);
        if (error || !data) {
          toast('사진을 불러오지 못했어요');
          return null;
        }
        return new Promise(ok => openPhotoEditor(data, blob => ok(editedFile(blob))));
      },
      save: async (d, setBtn) => {
        const { caption, taken_on, poll, category, tags } = d,
          removed = new Set(d.removed),
          addFiles = d.addFiles,
          hadVotes = (p0.post_votes || []).length > 0;
        const fr = isFriendMe(),
          max_chon = fr ? 99 : d.vis.people ? -1 : d.vis.max_chon,
          vis_side = fr ? null : d.vis.people ? null : d.vis.vis_side,
          allow_phones = fr ? [] : d.vis.people ? d.allow : [];
        try {
          const { error } = await DB.posts.updateById({ caption, taken_on, max_chon, vis_side, allow_phones, category, tags, poll }, id);
          if (error) throw error;
          if (!poll && hadVotes) await DB.postVotes.deleteByPostId(id);
          // 날짜를 직접 바꿨으면 그 날짜가 우선: 사진별 찍은 시각을 비워서 앨범에서도 고른 날짜에 보이게
          if (d.manualDate && photos.some(ph => ph.taken_at)) {
            const { error: et } = await DB.rpc.clearPostTaken({ p_post: id });
            if (et) toast('사진 날짜 바꾸기 실패: ' + et.message);
            else
              p0.post_photos.forEach(ph => {
                ph.taken_at = null;
              });
          }
          if (removed.size) {
            const gone = photos.filter(ph => removed.has(ph.id));
            const { error: e2 } = await DB.postPhotos.deleteByIdIn([...removed]);
            if (e2) toast('사진 빼기 실패: ' + e2.message);
            else {
              removeUnshared(gone.flatMap(ph => [ph.path, ph.poster]));
              p0.post_photos = p0.post_photos.filter(ph => !removed.has(ph.id));
            }
          }
          if (addFiles.length) {
            const dir = `${S.me.user_id}/${taken_on}`;
            let sort = photos.reduce((m, ph) => Math.max(m, ph.sort), -1) + 1;
            const newRows = [];
            for (let i = 0; i < addFiles.length; i++) {
              const f = addFiles[i];
              if (f.type.startsWith('video/')) {
                setBtn(`영상 올리는 중... ${i + 1}/${addFiles.length}`);
                const meta = await videoPoster(f),
                  taken_at = d.manualDate ? null : await takenAtOf(f);
                const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
                const vid = crypto.randomUUID(),
                  path = `${dir}/${vid}.${ext}`;
                await uploadResumable(path, f, f.type || 'video/mp4', (a, t) =>
                  setBtn(`영상 ${i + 1}/${addFiles.length} · ${Math.floor((a / t) * 100)}%`),
                );
                let poster = null;
                if (meta.blob) {
                  poster = `${dir}/${vid}-poster.jpg`;
                  const { error: pe } = await DB.storage.upload(poster, meta.blob);
                  if (pe) poster = null;
                }
                newRows.push({
                  post_id: id,
                  path,
                  poster,
                  kind: 'video',
                  width: meta.w,
                  height: meta.h,
                  duration: meta.duration,
                  sort: sort++,
                  taken_at,
                  src_key: await GiaReact.bulk.fileKey(f),
                  ...(await locOf(f)),
                });
              } else {
                setBtn(`사진 올리는 중... ${i + 1}/${addFiles.length}`);
                const path = `${dir}/${crypto.randomUUID()}.jpg`,
                  taken_at = d.manualDate ? null : await takenAtOf(f);
                const { w, h } = await uploadImage(f, path);
                newRows.push({
                  post_id: id,
                  path,
                  kind: 'image',
                  width: w,
                  height: h,
                  sort: sort++,
                  taken_at,
                  src_key: await GiaReact.bulk.fileKey(f),
                  ...(await locOf(f)),
                });
              }
            }
            const { error: ie } = await DB.postPhotos.insert(newRows);
            if (ie) throw ie;
          }
        } catch (err) {
          return '수정 실패: ' + String(err.message || err);
        }
        Object.assign(p0, { caption, taken_on, max_chon, vis_side, allow_phones, category, tags, poll });
        if (!poll) p0.post_votes = [];
        closeModal();
        toast('게시물을 수정했어요');
        if (addFiles.length) await loadPosts();
        else {
          S.posts.sort((a, b) => b.taken_on.localeCompare(a.taken_on) || b.created_at.localeCompare(a.created_at));
          renderAlbum();
        }
        setTimeout(() => focusCard(id, 'center', 0), 100);
        return null;
      },
    },
  );
}

/* =========================================================
 *  영상 자르기 (앞뒤 트리밍) — 선택 구간을 재생하며 녹화해 저장
 *  onSave(file|null): null이면 원본 그대로 사용
 * ========================================================= */
function openVideoTrimmer(source, onSave) {
  {
    // React 편집기 (web-react/src/VideoTrimmer.jsx)
    const it = {
      key: 'p' + ++_lyN,
      kind: 'videoTrimmer',
      m: { key: 'vt', source },
      act: {
        toast,
        save: onSave,
        close: () => {
          LY.ped = LY.ped.filter(x => x !== it);
          renderLayers();
        },
      },
    };
    LY.ped.push(it);
    renderLayers(); // 그릇(.ped)은 main.jsx Layers
    return;
  }
}
