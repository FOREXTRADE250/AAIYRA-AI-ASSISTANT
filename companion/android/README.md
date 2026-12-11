# Aaiyra AI Assistant — Android Kotlin + Jetpack Compose Project

Built exclusively for **Prince** · Made by **sudhanshu**

## Architecture & Upgraded Features
- **Always-Available Access**:
  - **App Shortcuts (`res/xml/shortcuts.xml`)**: Long-press the Aaiyra app icon to pin **"Talk to Aaiyra"** or **"Quick Connect"** directly onto your Android home screen.
  - **Quick Settings Tile (`AaiyraQuickTileService`)**: Add the **Aaiyra AI** tile to your Android notification shade for one-tap voice launch from any app.
  - **Automatic Session Restoration**: Encrypted pairing credentials persist in `EncryptedSharedPreferences` and auto-reconnect on launch with exponential backoff (`Connected` / `Reconnecting` / `Disconnected`).
- **Aaiyra Quick Connect (`QrScannerScreen` + `PhoneConnectClient`)**:
  - Real **CameraX + Google ML Kit Barcode Scanning** QR scanner.
  - Validates short-lived single-use cryptographic QR tokens (`pairingSessionId`, `oneTimeToken`, `nonce`), displays *"QR code detected. Connecting to Aaiyra PC..."*, waits for explicit PC/Dashboard approval, and establishes persistent bidirectional PC ↔ Phone synchronization (`conversation:sync`, `command:relay`, battery & Wi-Fi/Cellular telemetry).
- **Voice & AI**: `LiveSessionManager` + `GeminiLiveClient` (connects over secure WebSocket `/ws/live` — zero API keys stored inside the APK).
- **Audio & Wake Word**: `AudioStreamManager` (16kHz PCM16 capture, 24kHz playback, barge-in flush), `WakeWordDetector`, `BackgroundAudioService` (Foreground Service with persistent notification).
- **Device Tools & Sensors**: `ToolExecutionEngine`, `PermissionManager`, `LocationManager` (GPS + Geocoder), `MarketDataManager`, `SettingsRepository`.

## Building the Debug APK in Android Studio
1. Open the `companion/android` folder in **Android Studio Ladybug (2024.2+)**.
2. In `app/build.gradle.kts`, set `AAIYRA_SERVER_URL` to your deployed Aaiyra Server URL (or pair instantly using **Scan QR Code** against your Windows PC / Web Dashboard).
3. Sync Gradle and run **Build > Build Bundle(s) / APK(s) > Build APK(s)** to generate `app-debug.apk`.
