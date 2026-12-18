# WorkshopPortal — Ephemeral Cross-Platform App Wrapper & Mobile Admin Lock

A cross-platform (Windows + Linux) ephemeral desktop wrapper for university computer labs, styled in **Soft UI 3D (`sft-ui-3d`)**.

## Monorepo Structure

```text
ControlledAGY/
├── packer-cli/         # Rust CLI: tar + zstd + chunked AES-256-GCM -> runtime.pak
├── workshop-portal/    # Tauri v2 (Rust + React 19 + Motion) ephemeral desktop shell
└── admin-mobile/       # Mobile-first React + Firebase RTDB/Auth instructor controller
```

## 1. Firebase Setup
1. Create a Firebase project and enable **Authentication -> Google Sign-In** and **Realtime Database**.
2. Edit `admin-mobile/database.rules.json` and replace `YOUR_ADMIN_EMAIL@gmail.com` with your instructor Google email.
3. Deploy the rules:
   ```bash
   firebase deploy --only database
   ```
4. Copy `.env.example` to `.env` in both `workshop-portal/` and `admin-mobile/` and fill in your Firebase web config values (plus `VITE_ADMIN_EMAIL` in `admin-mobile/.env`).

## 2. Pack Antigravity into `runtime.pak`
Extract the official portable/installed Antigravity folder to a staging directory (e.g. `./antigravity-staging`), then run:

```bash
cd packer-cli
cargo run --release -- --input /path/to/antigravity-staging --output ../runtime.pak
```
Copy the printed **Hex** decryption key into the **Decryption Key Vault** in `admin-mobile`.

## 3. Build & Run `workshop-portal` (Windows & Linux)

### Windows
```powershell
cd workshop-portal
npm install
npm run tauri build
```
Place `runtime.pak` in the same folder as `WorkshopPortal.exe` (`workshop-portal/src-tauri/target/release/`).

### Linux (Ubuntu/Debian prerequisites)
```bash
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev wmctrl
```
Then build:
```bash
cd workshop-portal
npm install
npm run tauri build
```
Place `runtime.pak` adjacent to the `workshop-portal` binary (or AppImage).

## 4. Build & Deploy `admin-mobile`
```bash
cd admin-mobile
npm install
npm run build
```
Deploy `admin-mobile/dist` to Firebase Hosting, Vercel, or Cloudflare Pages, then open it on your phone to toggle `WORKSHOP OPEN` / `EXAM MODE / LOCKED` and rotate the 6-digit PIN.
