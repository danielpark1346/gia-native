// 지금 보고 있는 가족의 아기 이름(성 없이). 본체가 가족을 불러오거나 바꿀 때 setBabyName으로 알려 줌.
// 화면 문구("○○ 관심온도", "오늘의 ○○")에 씀. 모르면 '아기'.
let name = '';
export function setBabyName(n) {
  name = String(n || '').trim();
}
export function babyName() {
  return name || '아기';
}
// 받침에 맞는 '이가/가' ("도윤이가", "지아가")
export function withIga(n) {
  const s = String(n || '');
  const c = s.charCodeAt(s.length - 1);
  return s + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이가' : '가');
}
// 받침에 맞는 '이는/는' ("도윤이는", "지아는")
export function withNeun(n) {
  const s = String(n || '');
  const c = s.charCodeAt(s.length - 1);
  return s + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이는' : '는');
}
