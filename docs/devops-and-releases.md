# DevOps, CI/CD & Hybrid Release Pipeline

Zayto uses a **Hybrid €0/month CI/CD architecture**:
- **CI (`ci.yml`):** Fast quality gates on GitHub Actions `ubuntu-latest` for both `mobile/` (`check:arch`, ESLint, `typecheck`, Jest) and `scraper/` (Ruff lint + Bandit `S` security rules + Ruff format + `pytest`) on every PR and push to `main`.
- **Auto-Fix (`autofix.yml`):** Automatically runs `eslint --fix` and `ruff check --fix` + `ruff format` on same-repo PRs and pushes any fixes back to the PR branch.
- **Security (`security.yml`):** Cross-language SAST (Semgrep OSS), secret scanning (Gitleaks OSS), and dependency auditing (`npm audit` + `pip-audit`) on every PR, push to `main`, and weekly schedule.
- **CD Preview (`cd-preview.yml`):** On-demand (`workflow_dispatch`) standalone offline Android Preview APK built via `expo prebuild` + Gradle on `ubuntu-latest` — zero automatic build overhead on normal `main` merges.
- **Release (`release.yml`):** Triggered by semantic version tags (`v*.*.*`):
  - **Pre-release tags (`v1.0.0-beta.1`):** Publishes a direct, standalone offline Android `.apk` as a GitHub Pre-release (works even before production keystore secrets are configured, and skips EAS iOS to preserve free credits).
  - **Production tags (`v1.0.0`):** Requires production keystore secrets, builds a signed offline Android `.apk` + Play Store `.aab` + `SHA256SUMS.txt` on GitHub Releases, and optionally triggers an **EAS Free** iOS production build when `EXPO_TOKEN` is set.

```mermaid
flowchart LR
    PR["Pull Request / Push -> main"] --> CI["ci.yml (mobile-ci + scraper-ci)"]
    MAN["Manual (Run workflow)"] --> CD["cd-preview.yml -> Preview APK Artifact"]
    BETA["Tag v1.0.0-beta.1"] --> REL["release.yml (verify gate)"]
    PROD["Tag v1.0.0"] --> REL
    REL --> R_AND["android-release: Direct Offline APK (+ Play AAB)"]
    REL --> R_IOS["ios-eas-release (EAS Free, production tags only)"]
    R_AND --> GH_REL["GitHub Release (1-tap Android APK download)"]
```

---

## 1. Branch Protection Setup (`main`)

A ready-to-import GitHub Ruleset is stored at [`.github/rulesets/main-protection.json`](../.github/rulesets/main-protection.json).

1. Open **GitHub Repository -> Settings -> Rules -> Rulesets**.
2. Click **New ruleset -> Import a ruleset** and select `.github/rulesets/main-protection.json`.
3. Click **Create**.

Enforced rules on `main`:
- Pull request required before merging (no direct pushes).
- Required passing checks: `mobile-ci` and `scraper-ci` (branch must be up to date with `main`).
- Force-push and branch deletion blocked.

> [!NOTE]
> GitHub Rulesets are free on public repositories. Private repositories require GitHub Pro.

---

## 2. One-Time Android Release Signing Setup

`cd-preview.yml` works immediately with zero secrets (debug-signed standalone APK). For `release.yml` to build signed production APKs and Google Play AABs, generate one upload keystore locally and store it in GitHub Secrets:

### Generate the Keystore (Windows PowerShell)
```powershell
keytool -genkeypair -v -storetype PKCS12 `
  -keystore zayto-release.keystore `
  -alias zayto-upload `
  -keyalg RSA -keysize 2048 -validity 10000
```

### Encode to Base64 (Windows PowerShell)
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("zayto-release.keystore")) | Set-Clipboard
```

> [!CAUTION]
> Keep `zayto-release.keystore` backed up securely outside the repository (it is gitignored via `*.keystore`). Losing it prevents publishing updates to an existing Google Play listing.

### Required GitHub Repository Secrets
Add these under **Settings -> Secrets and variables -> Actions**:

| Secret Name | Required For | Value |
| :--- | :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | `release.yml` (Android) | Base64 output from the PowerShell command above |
| `ANDROID_KEYSTORE_PASSWORD` | `release.yml` (Android) | Keystore password chosen during `keytool` |
| `ANDROID_KEY_ALIAS` | `release.yml` (Android) | Key alias (e.g. `zayto-upload`) |
| `ANDROID_KEY_PASSWORD` | `release.yml` (Android) | Key password (same as keystore password for PKCS12) |
| `EXPO_TOKEN` | `release.yml` (iOS, optional) | Expo access token from `expo.dev/accounts/[user]/settings/access-tokens` |

---

## 3. Cutting a Release

1. Ensure `main` is green in `ci.yml`.
2. Create and push a semantic version tag:
   ```bash
   git checkout main
   git pull
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. `release.yml` automatically:
   - Re-runs `mobile-ci` and `scraper-ci`.
   - Syncs `app.json` version (`1.0.0`) and `versionCode` (`github.run_number`).
   - Builds `zayto-v1.0.0.apk` (standalone offline install) and `zayto-v1.0.0.aab` (Google Play) on `ubuntu-latest`.
   - Publishes a **GitHub Release** with auto-generated release notes and `SHA256SUMS.txt`.
   - Triggers `eas build --platform ios --profile production` on the EAS Free tier if `EXPO_TOKEN` is configured (otherwise skips cleanly).

---

## 4. Offline Scope of Release Builds

Standalone Android APK/AAB builds are **100% offline out of the box** (airplane-mode ready, no Expo Go or Metro):
- **App bundle & fonts:** Full React Native JS bundle + Noto Sans & Noto Sans Syriac Western (Serto) fonts.
- **Database:** `mobile/assets/database/surayt.db` (24 lessons across Part 1 & Part 2, 3,732 words, 1,222 verb conjugations, 147 sentences, 31 alphabet letters, 20 vowels, 37 grammar sections, 24 culture notes, 10 Qëryono reading texts, 201 exercises) imported via `expo-sqlite` (`PRAGMA user_version = 2`, `content_version = 3`).
- **Pronunciation Audio (2,655 verified MP3s, ~114 MB):** Staged dynamically during CI via `scraper/bundle_offline_audio.py` (cached by `hashFiles('scraper/surayt_seed.json')`, 0 MB of MP3s committed in Git) into `mobile/android/app/src/main/assets/audio/` with a generated `bundledAudioManifest.json`. `suraytAudio` plays `asset:///audio/<filename>.mp3` directly on Android standalone builds and seamlessly falls back to remote URLs (and `audioAltUrl`) in Expo Go / web.

---

## 5. Docker & DevContainer (Local CI Parity)

Zayto ships slim multi-stage Dockerfiles (`mobile/Dockerfile`, `scraper/Dockerfile`), `docker-compose.yml`, and a unified `.devcontainer/` (Node 22, Python 3.11, `uv`, `sqlite3`, `gh` CLI, OpenJDK 17) matching the exact GitHub Actions `ubuntu-latest` runtime versions.

### Run CI Checks Locally Inside Linux Containers
```bash
# Validate Compose syntax
docker compose config --quiet

# Run mobile architecture guard + typecheck + Jest in Linux (node:22-bookworm-slim)
docker compose --profile test run --rm --build mobile-test

# Run scraper pytest suite in Linux (python:3.11-slim + uv)
docker compose --profile test run --rm --build scraper-test
```

### Run Expo Metro in Docker
```bash
# Optional: set REACT_NATIVE_PACKAGER_HOSTNAME=<your-LAN-IP> in .env for Expo Go on a physical phone
docker compose up --build mobile
```

### DevContainer
Open `C:\coding\zayto` in VS Code / Antigravity (with Dev Containers extension) or GitHub Codespaces and select **Reopen in Container**. `postCreateCommand` automatically installs both `mobile` (`npm ci`) and `scraper` (`uv venv` + `requirements.txt`).

