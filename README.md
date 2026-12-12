# Gia — 네이티브 앱 (iOS / Android) 빌드 가이드

이 폴더는 **Gia 가족 앨범 웹앱을 Capacitor로 감싼 네이티브 앱** 프로젝트예요.
웹 코드(`www/`)를 그대로 담고, 겉을 진짜 iOS·안드로이드 앱으로 만들어 **앱스토어·플레이스토어**에 올립니다.

핵심 추가 기능: **네이티브 푸시 알림(FCM/APNs)**, **네이티브 연락처 불러오기**.

---

## 0. 준비물

| 항목 | 용도 | 비고 |
|---|---|---|
| Node.js 18+ | 빌드 도구 | https://nodejs.org |
| Android Studio | 안드로이드 빌드 | 무료 |
| Xcode (Mac 필요) | iOS 빌드 | **Mac 없으면 7번의 클라우드 빌드 참고** |
| Apple Developer ($99/년) | 앱스토어 등록 | 보유 ✅ |
| Google Play ($25 1회) | 플레이스토어 등록 | 보유 ✅ |
| Firebase 프로젝트(무료) | 푸시(FCM/APNs 중계) | 아래 4번 |

---

## 1. 설치 & 플랫폼 추가

```bash
cd gia-native
npm install
npx cap add ios        # Mac에서만
npx cap add android
npx cap sync
```

> `www/` 에는 이미 최신 웹앱이 들어 있어요.
> 나중에 웹앱이 업데이트되면, 최신 `index.html`·`sw.js` 등을 `www/` 에 덮어쓰고 `npx cap sync` 하면 앱에 반영돼요.
> (제가 웹을 배포할 때마다 새 `www`를 드릴 수 있어요.)

---

## 2. 앱 식별자 / 이름

`capacitor.config.json`:
- `appId`: **`com.giafamily.gia`** ← 원하는 값으로 바꾸세요 (예: `com.yourname.gia`). **스토어 최초 제출 전에만** 바꿀 수 있어요.
- `appName`: `Gia`

바꿨으면 `npx cap sync` 다시 실행.

---

## 3. 아이콘 / 스플래시

`resources/` 에 `icon.png`(1024×1024)과 `splash.png`(2732×2732)를 넣고:

```bash
npm i -D @capacitor/assets
npx capacitor-assets generate
```

→ iOS/Android 모든 사이즈가 자동 생성돼요. (지금 웹의 `www/icons/gia-192.png` 를 1024로 키워서 써도 됩니다.)

---

## 4. 푸시 알림 설정 (가장 중요)

네이티브 푸시는 **Firebase(FCM)**가 중계해요. 안드로이드는 FCM, iOS는 FCM이 APNs로 전달.

### 4-1. Firebase 프로젝트 만들기
1. https://console.firebase.google.com → **프로젝트 추가** (이름: Gia 등)
2. 왼쪽 **프로젝트 설정 → 일반**:
   - **Android 앱 추가** → 패키지명 = 위 `appId`(`com.giafamily.gia`) → `google-services.json` 다운로드 → `android/app/google-services.json` 에 넣기
   - **iOS 앱 추가** → 번들 ID = `appId` → `GoogleService-Info.plist` 다운로드 → Xcode로 `ios/App/App/` 에 넣기

### 4-2. iOS APNs 키 (Mac/Apple 계정)
1. https://developer.apple.com → Certificates, IDs & Profiles → **Keys** → **+** → **Apple Push Notifications service (APNs)** 체크 → 키(.p8) 다운로드 (Key ID 기록)
2. Firebase → 프로젝트 설정 → **Cloud Messaging → Apple 앱** → APNs 인증 키(.p8) 업로드 (Key ID, Team ID 입력)
3. Xcode → App 타깃 → **Signing & Capabilities → + Capability → Push Notifications** 추가, **Background Modes → Remote notifications** 체크

### 4-3. 서버(제가 하는 부분)
푸시를 "보내는" 쪽은 Supabase Edge Function이에요. 저에게 **Firebase 서비스 계정 JSON**만 주시면 서버에서 FCM으로 발송하도록 연결할게요.
- Firebase → 프로젝트 설정 → **서비스 계정 → 새 비공개 키 생성** → JSON 다운로드
- 이 JSON을 저에게 주시면(또는 Supabase 시크릿 `FCM_SA_JSON`, `FCM_PROJECT_ID`로 등록) `notify` 함수가 네이티브 토큰으로 발송하게 마무리합니다.

> 앱 쪽 코드(토큰 등록·권한 요청·알림 탭 이동)는 **이미 다 들어가 있어요.** 서버 발송만 Firebase 키가 있으면 켜집니다.

---

## 5. 연락처 불러오기
`@capacitor-community/contacts` 플러그인으로 이미 연결돼 있어요.
- 설정 → 가족 초대 → 📇 버튼 → 네이티브 연락처 선택 → 번호·이름 자동 입력
- iOS는 `ios/App/App/Info.plist` 에 사용 사유 문구가 필요해요(아래 6번).

---

## 6. iOS Info.plist 권한 문구 (Xcode에서)
`ios/App/App/Info.plist` 에 추가:
```xml
<key>NSContactsUsageDescription</key>
<string>가족을 초대할 때 연락처에서 번호를 불러오기 위해 사용해요.</string>
```
카메라·사진을 쓰면 `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription` 도 추가.

---

## 7. 빌드 & 제출

### 안드로이드 (Mac 없이 가능)
```bash
npx cap open android      # Android Studio 열림
```
- Android Studio → Build → **Generated Signed Bundle / APK** → **Android App Bundle(.aab)** → 키스토어 생성/서명 → `.aab` 생성
- https://play.google.com/console → 앱 만들기 → 프로덕션 → `.aab` 업로드 → 스토어 등록정보(스크린샷·설명·개인정보) 작성 → 심사 제출

### iOS (Mac + Xcode)
```bash
npx cap open ios          # Xcode 열림
```
- Xcode → 팀(Apple 계정) 선택 → 서명 자동 → **Product → Archive** → **Distribute App → App Store Connect** 업로드
- https://appstoreconnect.apple.com → 앱 만들기 → 빌드 선택 → 스토어 정보 작성 → 심사 제출

### Mac 없이 iOS 빌드 (클라우드 Mac)
**Codemagic**(추천) 또는 GitHub Actions macOS 러너:
- Codemagic(https://codemagic.io) → 이 저장소 연결 → iOS 워크플로우 → App Store Connect API 키 등록 → 클라우드에서 `.ipa` 빌드 & TestFlight/앱스토어 자동 업로드
- API 키: App Store Connect → 사용자 및 액세스 → **통합 → App Store Connect API** 키 발급
- 원하시면 `codemagic.yaml` 도 만들어 드릴게요.

---

## 8. 업데이트 흐름
- **웹 로직만 바뀜** → `www/` 교체 + `npx cap sync` + 재빌드·재제출 (스토어 심사). 또는 Capacitor Live Update(Appflow 등)로 심사 없이 업데이트 — 원하면 세팅해 드려요.
- 지금 테스트 서버(Netlify)는 그대로 유지돼요. 네이티브 앱은 `www/`에 담긴 버전을 사용해요.

---

## 지금 상태 요약
- ✅ 앱 코드: 푸시 등록 / 알림 탭 이동 / 연락처 불러오기 — 완료
- ✅ 서버: 네이티브 토큰 저장 컬럼 — 완료
- ⏳ 남은 것: **Firebase 서비스 계정 키** 주시면 서버 FCM 발송 연결 (제가 마무리)
- ⏳ 아이콘/스플래시 1024px 이미지, 스토어 스크린샷·설명(사장님)

문의: 막히는 단계 알려주시면 그 부분 명령어·설정을 콕 집어 드릴게요.
