// 사람 사진·이름을 누르면 프로필 열기. 앱이 setProfileOpener로 여는 함수를 한 번 넘겨줌.
// 바텀시트(#sheet) 안에서는 열지 않음 — 시트 줄(PersonRow 등)이 직접 처리 (기존과 같음)
let opener = null;
export const setProfileOpener = fn => {
  opener = fn;
};
export const profProps = uid => ({
  'data-act': 'prof',
  'data-u': uid,
  onClick: e => {
    if (!opener || e.currentTarget.closest('#sheet')) return;
    e.stopPropagation();
    opener(uid);
  },
});
