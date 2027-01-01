# 오늘의탑 모바일 앱 (Capacitor 8)

`app/` 원본을 수정하지 않고 `mobile/www/`로 복사한 뒤, 앱 전용 기능(`src/`)만 주입해 Android·iOS 앱으로 묶습니다.
최신 글은 실시간 `feed` 브랜치 raw(`https://raw.githubusercontent.com/seongjoocho/oneultop/feed/app/data/feed.json`)와 `main` raw 중 더 최신 것을 먼저 읽고(1.1.0), 둘 다 실패하면 `https://oneultop.vercel.app/data/feed.json` 미러를 시도합니다. 그래도 실패하면 마지막으로 받은 목록이나 앱에 포함된 목록을 표시합니다.

Capacitor 9는 iOS 16 이상을 요구하므로, iOS 15를 지원하는 8 버전을 사용합니다.

## 명령

Node 22 이상이 필요합니다. Android 빌드에는 Android Studio(JDK 21), iOS 빌드에는 Mac과 Xcode 26 이상이 필요합니다.

```bash
cd mobile
npm ci
npm run sync           # app/ 복사 + 브리지 주입 + 네이티브 프로젝트 반영
npm run open:android   # Android Studio 열기
npm run open:ios       # Xcode 열기 (Mac)
npm test
npm run check:release  # 테스트 광고 ID·미입력 이메일이 남아 있으면 실패
```

`app/`이나 `app.config.json`을 바꾼 뒤에는 항상 `npm run sync`를 다시 실행합니다.
`app/`의 화면 코드 변경은 앱에 자동 반영되지 않으므로 새 버전을 스토어에 올려야 합니다. 글 목록은 앱 업데이트 없이 갱신됩니다.

## 설정: `app.config.json` 한 곳

| 항목 | 설명 |
|---|---|
| `version.name` / `version.build` | 스토어 버전입니다. 새로 올릴 때마다 `build`를 1씩 올립니다. |
| `linkMode` | `inapp`은 인앱 브라우저, `external`은 기기 기본 브라우저로 원문을 엽니다. |
| `oneSignal.appId` | OneSignal App ID입니다. iOS 1.4+ 푸시 알림에 쓰며, 비어 있으면 알림 기능 없이 빌드됩니다. |
| `admob.useTestAds` | `true`이면 Google 테스트 광고를 사용합니다. |
| `admob.android` / `admob.ios` | 실제 `appId`(`~` 포함), `bannerId`, `nativeId`(`/` 포함)를 입력합니다. |

### 실제 광고로 바꾸기

1. AdMob에서 Android 앱과 iOS 앱을 각각 등록하고, 앱마다 배너와 네이티브 광고 단위를 만듭니다.
2. 네이티브 광고 단위는 미디어 유형에서 **동영상을 제외**합니다. 피드에 쓰는 소형 템플릿은 동영상 광고를 표시하지 못합니다.
3. AdMob의 "개인정보 보호 및 메시지"에서 GDPR 메시지를 게시합니다. **동의 정보를 확인하지 못하면 앱은 실제 광고를 요청하지 않습니다.**
4. 발급받은 ID를 `app.config.json`에 넣고 `useTestAds`를 `false`로 바꾼 뒤 `npm run sync`를 실행합니다.

출시 전 개발 중에는 실제 광고를 직접 누르지 않습니다. 무효 트래픽으로 계정이 제한될 수 있습니다.

## Android 서명된 AAB 만들기

```bash
cd mobile/android
keytool -genkeypair -v -keystore upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
cp keystore.properties.example keystore.properties   # 비밀번호 입력
./gradlew bundleRelease                               # Windows: gradlew.bat bundleRelease
```

결과물은 `app/build/outputs/bundle/release/app-release.aab`입니다.
키 파일과 `keystore.properties`는 git에 올라가지 않으므로 따로 백업합니다. 두 파일이 없으면 서명되지 않은 AAB가 만들어지며 Play Console에 올릴 수 없습니다.

## iOS 푸시 알림 (OneSignal · 1.4+)

- SDK: `@onesignal/capacitor-plugin` (Capacitor 8 SPM · `cap sync ios`가 `CapApp-SPM/Package.swift`에 연결)
- 앱 시작 시에는 `OneSignal.initialize(appId)`만 하고, **시스템 알림 권한 팝업은 설정 시트의 「알림」 스위치를 사용자가 직접 켤 때만** 띄웁니다(`src/push.js` · `src/native.js`).
- iOS 프로젝트: `App/App.entitlements`(`aps-environment`) · `Info.plist` `UIBackgroundModes=remote-notification` · `capacitor.config.json` `ios.handleApplicationNotifications: false`
- 실제 발송을 받으려면 Apple Developer에서 `com.oneultop.app` App ID의 **Push Notifications** capability(프로파일 재발급)와 OneSignal 앱(`oneultop`)에 APNs `.p8` 키가 등록되어 있어야 합니다.

## 공유 (Capacitor Share · 1.4.1+)

- SDK: `@capacitor/share` (Capacitor 8 · `cap sync ios/android`가 `CapApp-SPM/Package.swift`·`capacitor.settings.gradle`에 연결)
- `src/native.js`가 앱에서 `navigator.share`를 Capacitor Share(OS 공유 시트)로 덮어씁니다. `app/js/app.js`의 공유 버튼(순위+제목+웹 링크)이 웹(Web Share API·클립보드 폴백)과 같은 코드로 동작합니다.
- 인자 정리는 `src/share.js`(`toSharePayload`·`canShare`).

## iOS 올리기

Xcode에서 App 타깃 → Signing & Capabilities → Team을 선택한 뒤 Product → Archive → Distribute App을 실행합니다.

## CI

GitHub → Actions → "오늘의탑 앱 빌드 검증" → Run workflow로 수동 실행합니다. 서명 없이 빌드 여부만 확인합니다.
비공개 저장소에서 macOS 러너를 쓰면 Linux보다 Actions 사용 시간이 빠르게 소진됩니다. Android는 실행할 때 `ubuntu-latest`를 고를 수 있습니다.

## 알려진 제한

- 네이티브 광고는 웹 화면 위에 겹쳐 그려지므로 빠르게 스크롤하면 위치가 약간 늦게 따라올 수 있습니다.
- iOS에서는 네이티브 광고 위에서 시작한 스크롤 동작이 목록에 전달되지 않을 수 있습니다.
