// 테스트 전용: 옛 앱(v351)의 기본 아기 이름(박지아)과 같게 맞춰 화면 비교가 이름 차이로 흔들리지 않게 함
try { Object.assign(S.fam, { baby_name: '박지아', baby_first: '지아', baby_surname: '박' }); } catch (e) {}
const _tfName = () => { try { window.GiaReact && GiaReact.setBabyName && GiaReact.setBabyName('지아'); } catch (e) {} };
_tfName(); addEventListener('DOMContentLoaded', _tfName); addEventListener('load', _tfName);
// 테스트 전용: 실제 앱은 시작(startApp) 때 탭별 본체 파일을 미리 읽음 — 테스트는 시작 과정을 건너뛰므로 여기서 미리 읽음
try { TAB.preload(); } catch (e) {}
