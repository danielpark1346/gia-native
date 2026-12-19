// 테스트 전용: 옛 앱(v351)의 기본 아기 이름(박지아)과 같게 맞춰 화면 비교가 이름 차이로 흔들리지 않게 함
try { Object.assign(S.fam, { baby_name: '박지아', baby_first: '지아', baby_surname: '박' }); } catch (e) {}
const _tfName = () => { try { window.GiaReact && GiaReact.setBabyName && GiaReact.setBabyName('지아'); } catch (e) {} };
_tfName(); addEventListener('DOMContentLoaded', _tfName); addEventListener('load', _tfName);
