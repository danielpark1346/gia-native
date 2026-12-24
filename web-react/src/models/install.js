// 화면 계산: install — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.
 
export function createInstall(deps) {
  const D = deps; // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function installModel() {
    const url = location.href;
    let steps = [],
      btn = '',
      arrow = false,
      press = null;
    if (D.ENV.inapp) {
      steps = [
        '카카오톡·네이버 등 **앱 안의 브라우저**에서는 설치가 안 돼요.',
        D.ENV.ios ? '오른쪽 아래 **⋯** 또는 공유 버튼 → **Safari로 열기**' : '오른쪽 위 **⋮** → **다른 브라우저로 열기** → Chrome',
        '열린 화면에서 이 안내를 따라 설치해주세요.',
      ];
      btn = D.ENV.ios ? '🧭 Safari로 열기' : '🌐 Chrome으로 열기';
      press = () => {
        if (D.ENV.kakao) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
        else if (D.ENV.android) location.href = `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;end`;
        else {
          navigator.clipboard?.writeText(url);
          D.toast('주소를 복사했어요. Safari에 붙여넣어 주세요');
        }
      };
    } else if (D.ENV.ios) {
      steps = D.ENV.iosNotSafari
        ? [
            '아이폰은 **Safari**에서 설치하는 게 가장 확실해요. 주소를 복사해서 Safari로 열어주세요.',
            'Safari 아래 **공유 버튼 (□↑)** → **홈 화면에 추가**',
          ]
        : [
            '화면 아래 **공유 버튼 (□↑)**을 눌러주세요',
            '메뉴를 내려서 **홈 화면에 추가**를 누르세요',
            '오른쪽 위 **추가** → 홈 화면의 **지아 앨범** 아이콘으로 열기',
          ];
      arrow = !D.ENV.iosNotSafari;
      if (D.ENV.iosNotSafari) {
        btn = '📋 주소 복사하기';
        press = () => {
          navigator.clipboard?.writeText(url);
          D.toast('복사했어요! Safari 주소창에 붙여넣어 주세요');
        };
      } else {
        btn = '📲 홈 화면에 추가하기';
        press = D.openIosGuide;
      }
    } else if (D.deferredInstall) {
      steps = ['아래 **앱 설치하기** 버튼을 누르세요', '**설치**를 누르면 홈 화면에 아이콘이 생겨요'];
      btn = '📲 앱 설치하기';
      press = async () => {
        const d = D.deferredInstall;
        if (!d) return;
        d.prompt();
        const r = await d.userChoice;
        D.deferredInstall = null;
        if (r.outcome === 'accepted') D.showInstall(false);
        else D.renderInstall();
      };
    } else if (D.ENV.android) {
      steps = D.ENV.samsung
        ? ['아래 메뉴 **≡** 를 누르세요', '**현재 페이지 추가 → 홈 화면**을 누르세요']
        : ['오른쪽 위 **⋮** 메뉴를 누르세요', '**앱 설치** 또는 **홈 화면에 추가**를 누르세요', '홈 화면의 **지아 앨범** 아이콘으로 열기'];
    } else {
      steps = [
        'PC **크롬·엣지**: 주소창 오른쪽 **설치 아이콘(⊕)**을 누르면 바탕화면 앱으로 설치돼요.',
        '**Mac Safari**: 메뉴 **파일 → Dock에 추가**를 누르세요.',
        '휴대폰에서는 이 주소를 열거나 스토어에서 받으면 돼요.',
      ];
    }
    return { steps, btn, arrow, press };
  }
  return { installModel };
}
