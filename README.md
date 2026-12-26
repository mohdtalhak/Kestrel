# Kestrel

A clean, fast developer token vault built for Spring Boot, Postman, and DBeaver workflows. Stop keeping expiring JWTs, API keys, and test credentials in Notepad files — organize them by project and environment, inspect claims, track expiry in real time, refresh tokens in one click, and recover older versions or deleted tokens anytime.

**Live demo:** [https://itskestrel.netlify.app](https://itskestrel.netlify.app)

---

## Features

- **Exact Token Storage:** Stores raw JWTs, Bearer tokens, API keys, refresh tokens, OAuth tokens, DB credentials, and Basic Auth values verbatim without silently modifying them.
- **Live Expiry Tracking & JWT Inspector:** Automatically decodes 3-segment JWTs to extract `exp`, `iat`, `sub`, `iss`, roles, and account labels. Categorizes entries into **Active**, **Expiring in 24h**, and **Expired** with live countdowns.
- **One-Click Login & Auto-Refresh (Login Templates):** Save a login endpoint (`POST` / `PUT` / `GET`), optional headers, and a JSON request body template using `{{placeholder}}` prompts (e.g. `{{password}}`). Hit **Refresh** to call your CORS-enabled or `localhost` API directly from the browser, extract the new `accessToken` / `refreshToken`, and save it as `v+1` while keeping the previous version in History. Passwords entered via `{{password}}` stay in browser memory only and are never saved to Firestore.
- **Pinned Active Sessions Strip:** Pin frequently used tokens (e.g. Local Admin, Staging Manager) to a quick-copy bar at the top of the workspace for instant **Bearer** / **Raw** copy, countdown monitoring, and one-click refresh.
- **Duplicate Token Detection:** Soft, non-blocking warning whenever you paste a token value that already matches an active or trashed entry (normalized for duplicate comparison without altering the saved value), with quick actions to **Open existing** or **Restore from Trash**. Also checks for duplicates inside bulk Notepad imports.
- **Revision History & Version Rollback:** Every token replacement logs a snapshot in History so you can inspect, copy, or restore any previous version with one click.
- **Trash & Recovery:** Soft-delete tokens into Trash with instant Undo toast, individual restore, permanent delete, and Empty Trash controls.
- **Notepad Bulk Import & JSON Export:** Paste lines directly from a notes file (`Name: eyJ...`) to review and batch-import entries, or export active tokens as a JSON backup.
- **Google Sign-In & Per-User Isolation:** Authenticated via Firebase Auth with strict per-user Firestore Security Rules (`users/{uid}/tokens` and `users/{uid}/history`).
- **Dark & Light Themes:** Obsidian carbon dark mode and bone light mode with smooth Framer Motion transitions, table/grid view toggle, keyboard search (`/` or `Ctrl+K`), and instant cURL snippet generation.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide Icons
- **Auth & Persistence:** Firebase Authentication (Google Sign-In) & Cloud Firestore
- **Typography:** Bricolage Grotesque, DM Sans, JetBrains Mono

---

## Getting Started

### Prerequisites

- Node.js 20+
- A Firebase project with **Google Sign-In** enabled and a **Cloud Firestore** database

### Local Setup

1. Clone the repository:
   ```bash
   git clone <your-repo-url>
   cd <your-repo-folder>
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure Firebase in `firebase-applet-config.json` (or replace it with your own Firebase web app config and named/default Firestore database ID).
4. Deploy the Firestore security rules (`firestore.rules`) to your Firebase project:
   ```bash
   firebase deploy --only firestore:rules
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```
   The app runs on `http://localhost:3000`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server on port 3000 |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npx eslint firestore.rules` | Validate Firestore security rules |

---

## Deploying to Netlify

Kestrel is a pure client-side Vite SPA — no backend server or secret environment variables are required.

1. Push this repo to GitHub and connect it to Netlify.
2. Build settings:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
3. In **Firebase Console → Authentication → Settings → Authorized domains**, add your Netlify domain (e.g. `your-app.netlify.app`).
4. If you restrict your Firebase Web API key in **Google Cloud Console → APIs & Services → Credentials**:
   - Under **HTTP referrers**, include both your Netlify domain (`https://your-app.netlify.app/*`) **and** your Firebase auth handler (`https://<project-id>.firebaseapp.com/*`), plus any local/preview domains you test from.
   - Ensure **Identity Toolkit API**, **Token Service API**, and **Cloud Firestore API** are enabled.

---

## Using Login Templates with Spring Boot

Login Templates run directly from the browser via `fetch`, so your API must allow CORS from the Kestrel origin:

```java
@CrossOrigin(origins = {
    "https://itskestrel.netlify.app",
    "http://localhost:3000"
})
@PostMapping("/api/auth/login")
public ResponseEntity<?> login(@RequestBody LoginRequest request) {
    // return { "accessToken": "...", "refreshToken": "..." }
}
```

If you use Spring Security, ensure `.cors(Customizer.withDefaults())` is enabled in your `SecurityFilterChain`. Inside Kestrel, use placeholders like `{{password}}` in your JSON body template so Kestrel prompts you privately on refresh rather than storing real passwords.

---

## Security Notes

- Firebase web config values are public client identifiers — data protection is strictly enforced by **Firebase Authentication** and **`firestore.rules`** (every document is scoped to `request.auth.uid == userId`).
- Avoid saving real passwords in Login Template bodies; Kestrel warns if plaintext password JSON is detected and encourages `{{password}}` placeholders.
- **Note:** Firestore stores token strings for cross-device syncing so you can copy them back verbatim. Treat your Google account accordingly and avoid storing production root secrets without reviewing your security requirements.

---

## Project Structure

```text
├── public/
│   └── favicon.svg              # Kestrel browser tab icon
├── src/
│   ├── components/
│   │   ├── ActiveSessionStrip.tsx
│   │   ├── BrandMark.tsx
│   │   ├── ConfirmDialog.tsx
│   │   ├── ErrorBoundary.tsx
│   │   ├── HistoryView.tsx
│   │   ├── ImportModal.tsx
│   │   ├── JsonCodeView.tsx
│   │   ├── LandingView.tsx
│   │   ├── RefreshTokenModal.tsx
│   │   ├── StatusText.tsx
│   │   ├── ThemeToggle.tsx
│   │   ├── ToastViewport.tsx
│   │   ├── TokenDrawer.tsx
│   │   ├── TrashView.tsx
│   │   └── Workspace.tsx
│   ├── contexts/
│   │   └── AppContext.tsx       # Auth, theme & toast state
│   ├── lib/
│   │   ├── firebase.ts          # Firebase Auth & Firestore init
│   │   ├── jwt.ts               # JWT decoding, expiry & notepad parser
│   │   ├── loginRefresh.ts      # Template placeholders, extraction & duplicate checks
│   │   ├── validation.ts        # Field limits synced with firestore.rules
│   │   └── vaultService.ts      # Atomic Firestore CRUD + history batches
│   ├── types/
│   │   └── token.ts             # Shared TypeScript interfaces & labels
│   ├── App.tsx
│   ├── index.css                # Tailwind v4 theme tokens & utilities
│   └── main.tsx
├── firebase-blueprint.json      # Schema definition
├── firestore.rules              # Per-user Firestore security rules
└── index.html
```
