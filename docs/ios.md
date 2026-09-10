# Building the iOS app

The repository contains a complete native iOS project (`ios/`) generated with Capacitor. The web app runs inside it as an installed app — no hosting, no browser chrome, your icon on the home screen.

## Requirements

- A Mac with **Xcode** (free, from the App Store)
- An iPhone and a cable
- An Apple ID. A free account is enough to install on your own phone; the App Store and TestFlight need the paid developer programme.

## First build

```bash
npm install
npm run ios        # builds the web app, syncs it into ios/, opens Xcode
```

In Xcode:

1. Select the **App** project → **Signing & Capabilities** → add your Apple ID under Team and let Xcode fix signing.
2. Plug in your iPhone and choose it as the run target.
3. Press **Run**. On the first install, go to Settings → General → VPN & Device Management on the phone and trust your developer certificate.

With a free Apple ID the install expires after seven days; re-run from Xcode to renew. The paid programme removes that limit.

### From the terminal

Once signing is set up, builds can be driven without opening Xcode:

```bash
npm run build && npx cap sync ios
xcrun xctrace list devices                      # find your device id
xcodebuild -workspace ios/App/App.xcworkspace -scheme App \
  -destination 'id=<udid>' -allowProvisioningUpdates build
xcrun devicectl device install app --device <udid> \
  "$(ls -d ~/Library/Developer/Xcode/DerivedData/App-*/Build/Products/Debug-iphoneos/App.app | head -1)"
```

## Every update after that

```bash
npm run ios
```

## Native pieces

**Speech recognition.** WKWebView does not expose the Web Speech recognition API, so the app routes through `@capacitor-community/speech-recognition`. That package ships CocoaPods-only and this project uses Swift Package Manager, so the plugin class is vendored at `ios/App/App/SpeechRecognitionPlugin.swift` and registered through `packageClassList`. The vendored copy is extended with:

- a synthesis bridge (`listSynthesisVoices`, `speakNative`, `stopNative`) so enhanced and premium voices the webview cannot see can still be played;
- `voiceProcessing` on `start()` to enable echo cancellation for barge-in;
- `setIdleTimerDisabled` so the screen stays awake in ambient (wake-word) mode.

`src/speech/native.ts` declares the extended interface. If the upstream package gains SPM support, delete the vendored file and drop the extra declarations.

**Streaming.** Capacitor's HTTP plugin patches `fetch` and buffers whole responses. The assistant's streamed replies use the original WebKit fetch that Capacitor preserves as `window.CapacitorWebFetch`.

**Notifications.** Local notifications (`@capacitor/local-notifications`) are scheduled from the web layer and rebuilt whenever settings or data change. Permission is requested the first time notifications are switched on, never at launch.

**Permissions.** `Info.plist` declares microphone, speech recognition, camera and photo-library usage strings; all four are needed for dictation and snap-and-ask.
