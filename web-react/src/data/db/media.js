/* 서버 요청 모음: 사진·영상 저장소(서명 링크·업로드)
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createMedia(sb) {
  return {
    // 파일 저장소 'photos'
    storage: {
      createSignedUrl: (a0, a1) => sb().storage.from('photos').createSignedUrl(a0, a1),
      createSignedUrl2: (a0, a1, a2) => sb().storage.from('photos').createSignedUrl(a0, a1, a2),
      upload: (a0, a1) => sb().storage.from('photos').upload(a0, a1, { contentType: 'image/jpeg', cacheControl: '31536000' }),
      createSignedUrls: (a0, a1) => sb().storage.from('photos').createSignedUrls(a0, a1),
      download: (a0) => sb().storage.from('photos').download(a0),
      upload2: (a0, a1, a2) => sb().storage.from('photos').upload(a0, a1, a2),
      remove: (a0) => sb().storage.from('photos').remove(a0),
    },
  };
}
