# Build Independent APK (No Local Servers Needed)

This guide gives you an APK that works without running:

- `cd backend && npm start`
- `cd mobile && npx expo start`

## Important Concept

An APK can run independently **only if your backend is hosted online**.
If API is local IP (`192.168.x.x`), APK will fail outside your network.

## 1. Deploy Backend Publicly

Deploy `backend/` to a cloud service (Render / Railway / Fly / VPS).

Required env vars on backend host:

- `DATABASE_URL`
- `PORT` (host usually sets this)
- `NODE_ENV=production`
- Optional Upstash vars if you use rate limit in production

After deploy, verify:

- `https://YOUR_BACKEND_DOMAIN/api/health` returns `{ "status": "ok" }`

## 2. Configure Mobile Build Environment

Inside `mobile/`, set Expo/EAS secrets for build-time env:

```bash
npx eas secret:create --name EXPO_PUBLIC_API_URL --value https://YOUR_BACKEND_DOMAIN/api
npx eas secret:create --name EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY --value pk_live_xxx
```

## 3. Build APK

From `mobile/`:

```bash
npm run build:apk
```

Or directly:

```bash
npx eas build -p android --profile preview
```

After build completes, EAS gives a URL to download APK.

## 4. Install APK

- Download APK from EAS link
- Install on Android device
- App should work without running local terminals

## 5. Production Play Store Build (Optional)

For Play Store, build AAB instead:

```bash
npm run build:android
```

## Current Project Changes Already Added

- `mobile/eas.json` with `preview` (APK) and `production` (AAB) profiles
- `mobile/app.json` includes Android package: `com.princ.moneymap`
- `mobile/package.json` scripts:
  - `build:apk`
  - `build:android`

## Common Failure Causes

1. Backend still local IP in build
2. Missing `EXPO_PUBLIC_API_URL` secret
3. Missing Clerk publishable key secret
4. Backend CORS/network misconfiguration
5. Backend sleeping/free tier cold starts
