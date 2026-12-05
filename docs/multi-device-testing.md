# Multi-Device Visual Testing (Android & iOS on Windows)

This guide documents Zayto's zero-cost, local multi-device verification environment on Windows 11. It enables both human developers and AI coding agents to test Zayto across **Android Phone**, **Android Tablet**, **iPhone**, and **iPad**, capture screenshots and error logs into `.verify/latest/`, and iterate with live Metro Fast Refresh.

## 1. Architecture Overview

```mermaid
flowchart LR
    Agent["Developer / AI Agent"] --> CLI["npm run verify:devices"]
    CLI --> Metro["Expo Metro Server (Windows localhost:8081/8082)"]
    CLI --> Android["android-driver.mjs (Windows WHPX + adb reverse)"]
    CLI --> IOS["ios-driver.mjs (SSH :2222 + reverse tunnel)"]

    Android --> AP["zayto_pixel_9 (Android 15 Phone)"]
    Android --> AT["zayto_pixel_tablet (Android 15 Tablet)"]

    IOS --> MacVM["dockurr/macos (WSL2 KVM, macOS 15.8.3, 12 vCPU, 16 GB RAM)"]
    MacVM --> IP["iPhone 16 Pro (iOS 18.2 Simulator)"]
    MacVM --> IPD["iPad Pro 11-inch M4 (iOS 18.2 Simulator)"]

    AP --> Out[".verify/latest/ (PNGs + report.json)"]
    AT --> Out
    IP --> Out
    IPD --> Out
    Out --> Agent
```

Key design principles:
- **Staged execution for RAM safety:** On a 32 GB Windows host, the harness runs devices sequentially (Android Phone, Android Tablet, iPhone, iPad) and shuts down newly booted emulators/simulators on exit unless `--keep-alive` is passed.
- **Zero Windows Firewall friction:** Both Android (`adb reverse`) and iOS (`ssh -R 8081:127.0.0.1:<port>`) connect to Metro over localhost tunnels (`--localhost`).
- **Live Fast Refresh without rebuilding:** After the one-time native iOS Simulator `Debug` build (`com.zayto.app`), TypeScript and UI edits on Windows stream directly into the iOS Simulator via Metro.

---

## 2. Host Prerequisites (Windows 11)

- CPU virtualization (AMD-V / Intel VT-x) enabled in BIOS/UEFI.
- **WHPX** (Windows Hypervisor Platform) enabled for Android Emulator acceleration.
- **WSL2 (Ubuntu)** with `systemd=true` in `/etc/wsl.conf` and `/dev/kvm` exposed.
- `%USERPROFILE%\.wslconfig` configured with sufficient memory for the macOS container:
  ```ini
  [wsl2]
  memory=20GB
  swap=8GB
  networkingMode=mirrored
  ```
- **JDK 17** and **Node.js** installed on Windows.

---

## 3. Android Emulator Setup (CLI Only, No Android Studio)

Installed under `%LOCALAPPDATA%\Android\Sdk` with `ANDROID_HOME`, `ANDROID_SDK_ROOT`, and `PATH` (`platform-tools`, `emulator`, `cmdline-tools\latest\bin`) set permanently for the Windows user.

### Installed SDK Packages
- `cmdline-tools;latest`
- `platform-tools` (`adb`)
- `emulator` (QEMU + WHPX)
- `platforms;android-35` and `build-tools;35.0.0`
- `system-images;android-35;google_apis;x86_64`

### Configured AVD Profiles

| AVD Name | Device Profile | RAM | Purpose |
| :--- | :--- | :--- | :--- |
| `zayto_small_phone` | `small_phone` | 2 GB | Compact viewport overflow and keyboard checks |
| `zayto_pixel_9` | `pixel_9` | 3 GB | Standard modern Android phone (`1080x2424`) |
| `zayto_pixel_9_pro_xl` | `pixel_9_pro_xl` | 3 GB | Large flagship Android phone |
| `zayto_pixel_tablet` | `pixel_tablet` | 4 GB | Tablet and split-screen layout checks |

### Headless Rendering & Overlay Handling
- Headless captures pass `-no-window -gpu swiftshader_indirect` so SurfaceFlinger renders real frames instead of black buffers.
- `android-driver.mjs` sets `maxBuffer: 50 MB` for high-resolution `adb exec-out screencap -p` output and inspects `uiautomator dump` XML to automatically dismiss transient dialogs (Android 15 tablet `"Got it"` prompt and Expo Go's `"Continue"` / dev-menu sheet).

---

## 4. iOS Simulator Setup on Windows (WSL2 KVM + `dockurr/macos`)

Because Apple restricts the iOS Simulator to macOS/Xcode, the local iOS host runs inside an open-source QEMU/KVM Docker container (`dockurr/macos`) hosted by native Docker Engine (`docker.io` + `docker-compose-v2`) inside Ubuntu WSL2.

### Container Configuration (`/home/ewald/dockur-macos/compose.yml`)

```yaml
services:
  macos:
    image: dockurr/macos
    container_name: zayto-macos
    environment:
      VERSION: "15"
      RAM_SIZE: "16G"
      CPU_CORES: "12"
      DISK_SIZE: "120G"
    devices:
      - /dev/kvm
      - /dev/net/tun
    cap_add:
      - NET_ADMIN
    ports:
      - "8006:8006"
      - "5900:5900/tcp"
      - "5900:5900/udp"
      - "2222:22"
    volumes:
      - ./storage:/storage
    restart: "no"
    stop_grace_period: 2m
```

Important operational notes:
- **Use `http://127.0.0.1:8006` for web-VNC:** With WSL2 `networkingMode=mirrored`, `localhost:8006` may time out on IPv6 while `127.0.0.1:8006` connects immediately.
- **CPU core count:** macOS XNU requires a standard topology (`4`, `8`, `12`, `16`). Non-standard values such as `14` stall at UEFI handoff.
- **WSL2 idle shutdown:** Keep an Ubuntu WSL2 terminal open while running `zayto-macos`, otherwise Windows shuts down idle WSL2 distros after several seconds.

### One-Time macOS Guest Setup
1. **Install macOS 15 (Sequoia)** onto the 120 GB VirtIO disk formatted as APFS (`Macintosh HD`) via `http://127.0.0.1:8006`, create local user `zayto`, and enable **System Settings -> General -> Sharing -> Remote Login (SSH)**.
2. **Passwordless SSH & Speed Tweaks:** Add the Windows `%USERPROFILE%\.ssh\id_ed25519.pub` key to `~zayto/.ssh/authorized_keys` and disable heavy software-rendered UI effects:
   ```bash
   defaults write com.apple.universalaccess reduceTransparency -bool true
   defaults write com.apple.universalaccess reduceMotion -bool true
   sudo mdutil -a -i off
   ```
3. **Install Xcode 26.3 Universal (Swift 6.2):** Expo SDK 58 requires Swift 6.2 (`ExpoModulesJSI`). Install the standalone `xcodes` binary into `/usr/local/bin/xcodes`, unlock the login Keychain, and install Xcode 26.3 with a free Apple Account:
   ```bash
   security unlock-keychain -p <password> ~/Library/Keychains/login.keychain-db
   /usr/local/bin/xcodes install 26.3
   sudo xcode-select --switch /Applications/Xcode-26.3.0.app/Contents/Developer
   sudo xcodebuild -license accept
   sudo xcodebuild -runFirstLaunch
   ```
4. **Install iOS Simulator Runtime (Offline DMG Method):** When `xcodebuild -downloadPlatform iOS` stalls on `Preparing to download...` inside a VM, download the Simulator Runtime `.dmg` (e.g., `iOS_18.2_Simulator_Runtime.dmg`) from Apple Developer Downloads on Windows, copy it via `scp -P 2222`, install it, and map it to the Xcode SDK build:
   ```bash
   xcrun simctl runtime add /tmp/ios_runtime.dmg
   xcrun simctl runtime match set iphoneos<sdk> <runtimeBuild>
   ```
5. **Build Native `Zayto.app` (`com.zayto.app`) Once:**
   - Why native `dev-client` instead of Expo Go on iOS VM: On software-rendered CPU without Metal GPU, Expo Go runs a Home `RCTHost` and hits `RCTTurboModuleManager` invalidation timeouts when switching runtimes to Zayto. A native Debug `Zayto.app` launches directly into a single React Native runtime (`com.zayto.app`) and connects live to Windows Metro over the SSH reverse tunnel.
   - Install Node.js 22 (`darwin-x64`) into `/usr/local` and CocoaPods 1.15.2 (with `RUBYOPT="-rlogger"` for macOS system Ruby 2.6).
   - Sync `mobile/` to `~/zayto-ios/mobile`, run `npm ci`, `npx expo prebuild --platform ios`, `pod install`, and `xcodebuild -workspace Zayto.xcworkspace -scheme Zayto -configuration Debug -destination 'id=<SIM_UDID>' -derivedDataPath ~/zayto-ios/build CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=YES -jobs 12 build`.
   - Install the built `.app` onto both iPhone and iPad simulators via `xcrun simctl install <udid> <Zayto.app>`.

---

## 5. Daily Verification Commands

All commands run from `c:\coding\zayto\mobile` and write screenshots plus `report.json` to `c:\coding\zayto\.verify\latest\`:

```powershell
# Full 4-device run (Android Phone, Android Tablet, iPhone, iPad)
npm run verify:devices -- --headless --port 8082

# Android only (Phone + Tablet)
npm run verify:android -- --headless --port 8082

# All 4 Android AVD form factors
npm run verify:android -- --headless --all-android --port 8082

# iOS only (native dev-client com.zayto.app with live Metro Fast Refresh)
npm run verify:ios -- --mode dev-client --headless --port 8082

# Optional cross-platform Maestro interactive YAML flow
npm run verify:devices -- --headless --flow scripts/verify/maestro/smoke-nav.yaml
```

### Starting and Stopping the macOS Container (Ubuntu WSL2)

```bash
# Start macOS VM (allocates 16 GB RAM)
cd ~/dockur-macos && docker compose up -d

# Stop macOS VM cleanly (frees 16 GB RAM when not testing iOS)
cd ~/dockur-macos && docker compose down
```

### Verification Harness Files
- [verify-devices.mjs](file:///c:/coding/zayto/mobile/scripts/verify-devices.mjs): CLI entry point and staged orchestrator.
- [metro-manager.mjs](file:///c:/coding/zayto/mobile/scripts/verify/metro-manager.mjs): Metro lifecycle and URL builder (`exp://` and `zayto://`).
- [android-driver.mjs](file:///c:/coding/zayto/mobile/scripts/verify/android-driver.mjs): WHPX AVD boot, `adb reverse`, overlay dismissal, UI XML dump, and PNG capture.
- [ios-driver.mjs](file:///c:/coding/zayto/mobile/scripts/verify/ios-driver.mjs): SSH reverse tunnel (`8081` + custom port), `xcrun simctl` automation, and `scp` screenshot retrieval.
- [smoke-nav.yaml](file:///c:/coding/zayto/mobile/scripts/verify/maestro/smoke-nav.yaml): Cross-platform Maestro navigation smoke flow.
