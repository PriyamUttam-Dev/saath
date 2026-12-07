# Saath

Share the ride to work, and meet people from other companies near your workplace. Starting in Delhi NCR.

**Status:** early development. See [how we're building it](docs/EXECUTION.md).

## Features

- Four places: Home, Rides, Network and Profile, with chats and notifications as icons at the top
- Sign up in three short steps: email, the basics, and what brings you here
- Home shows your commute, one trip from any place to any place, with the best ride for the next day you make it, and real counts of rides and people that match you
- Search for a pickup and drop, with up to 3 stops in between, like Rapido. The map appears once your trip starts, and the driver and rider see each other move on it. From an hour before pickup, the driver can see where the rider is waiting. Every place field can use where you are now.
- Offer a ride once or every week, free or up to ₹3 per km. Change the time, days, seats or price later, and see who's coming on each day.
- Find rides that pass within 1 km of both your stops, even if the driver goes further, then ask for a seat
- Share an auto or cab with anyone whose way passes yours. It stays open until it's full; then the group agrees on one pickup, compares Uber, Rapido and Ola prices with each person's share, books it, and splits the fare.
- Set times with a tap: common times and the next free ones as buttons, plus 15-minute steps
- Pay the driver by UPI, with refunds and disputes
- Network: people nearby, at your workplace, or open to referrals, as cards you can scan. Say what you're here for (a job, giving referrals, mentoring, co-founders and more). Connect, then chat.
- Full profiles from any name: what they're here for, experience, skills, up to 8 named links (LinkedIn, X, Reddit, LeetCode…) and their resume if they share it
- A group chat for everyone on the same ride or cab
- Voice calls inside Saath, browser to browser, so nobody sees your number. With a Cloudflare TURN key, calls also connect on networks that block a direct path.
- Notifications pop up on open pages, and alert your device while Saath is closed
- Ask for referrals; your resume is private to people you ask, unless you show it on your profile
- Admin dashboard with active users, payments, disputes and reports

## Tech stack

React, Vite, TanStack Query and MapLibre. Node.js, Express, Socket.IO and MongoDB. The phone app is React Native with Expo.

## Run it locally

You need Node.js 24 or newer. The first run downloads MongoDB.

```bash
npm install
npm run dev
```

Open http://localhost:5173 and sign up with an email. Until Gmail is set up, the code appears on the page. Any search without a ride gets a sample one.

| Email | Account |
|---|---|
| `ananya@example.com` | Sample person. The others in `server/src/samples.js` work the same way. |
| `admin@example.com` | Admin (sign up first) |

To use two accounts side by side, open the second one at http://[::1]:5173.

## Send real login codes

Copy `.env.example` to `.env`, add a Gmail address and its [app password](https://support.google.com/accounts/answer/185833), and restart. Sample accounts still show their code on the page.

## Use MongoDB Atlas

By default the app uses a local database. To use [Atlas](https://www.mongodb.com/cloud/atlas/register) instead, allow your IP address there and add its connection string to `.env` as `MONGODB_URI`. When the app starts, it prints the database it's using.

## Put it online

`render.yaml` sets up [Render](https://render.com). Create a Blueprint from this repo, fill in the values it asks for, and allow Render's IP addresses in Atlas. Render's free plan blocks normal email sending, so login codes go through [Brevo](https://www.brevo.com). Give Brevo a key that can only send transactional email, verify `GMAIL_USER` as a sender, and leave Brevo's IP blocking off, because Render has no fixed address.

## Phone app (React Native)

`mobile/` is the Android app, built with [Expo](https://expo.dev) (React Native) in JavaScript. Every screen is native; it talks to the live API at https://saath.sbs with tokens instead of cookies. iOS comes from the same code later.

It needs the same Android SDK as below and Java 21 (Temurin): React Native's Gradle can't read newer Java, and `npm run apk` picks 21 with `/usr/libexec/java_home -v 21`. `mobile/google-services.json` (a copy of the Firebase file, git-ignored) turns on alerts while the app is closed. Release builds are signed with the Play upload key in `client/android` (see below). Then:

```bash
cd mobile && npm install
```

```bash
npm run apk
```

This generates `mobile/android` (git-ignored, made from `app.json` and `mobile/plugins`) and writes the signed APK to `mobile/android/app/build/outputs/apk/release/app-release.apk`. It's built for phone processors only (arm64 and armv7), compressed and shrunk: 32.6 MB, Android 7 or newer. It uses the same package name, `com.saath.app`, with a higher version code, so it installs over the first app.

### Releasing a new version

The APK lives on [GitHub Releases](https://github.com/PriyamUttam-Dev/saath/releases), not in the repository, so each version doesn't add 30 MB to its history. The site's `/downloads/saath.apk` (linked from the home page and Profile) redirects to the newest release. To publish one, raise `version` and `android.versionCode` in `mobile/app.json`, then:

```bash
cd mobile && npm run release
```

It builds the APK and creates a release named `v<version>` with `saath.apk` attached, using the `gh` command line signed in to GitHub. Add notes with `npm run release -- "What changed"`.

To work on it with live reload, build a development app once with `npx expo run:android`, then `npx expo start`.

## iPhone app

`client/ios` is a [Capacitor](https://capacitorjs.com) app that opens the live site. It needs Xcode from the Mac App Store, with:

```bash
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
```

Then open it in Xcode and press Run:

```bash
npm run ios
```

The app loads https://saath-kc8n.onrender.com, so web changes reach it once they're deployed. To publish it, you need an Apple Developer account. The icon and splash screen come from `client/resources`.

## Android app (first version)

`client/android` is the first Android app: the Capacitor shell that opens the live site. The React Native app above replaces it, with the same signing key. It needs the Android SDK (Android Studio, or just the command-line tools with platform-tools, `platforms;android-37.0` and `build-tools;37.0.0`) and a JDK. Put `sdk.dir=/path/to/sdk` in `client/android/local.properties` (git-ignored) or set `ANDROID_HOME`. Then:

```bash
npm run android:release
```

This writes a signed APK to share (`client/android/app/build/outputs/apk/release/`) and a bundle for the Play Store (`client/android/app/build/outputs/bundle/release/app-release.aab`). Release builds are signed with the upload key in `client/android/saath-upload.jks`, whose passwords are in `client/android/keystore.properties`. Both stay off git: back them up, because Play needs the same key for every update.

### Alerts while the Android app is closed

They go through Firebase Cloud Messaging, which is free.

1. In the [Firebase console](https://console.firebase.google.com), create a project and add an Android app with the package name `com.saath.app`.
2. Download `google-services.json` into `client/android/app/` (git-ignored, because it holds an API key), then run `npm run android:release` again.
3. In Project settings > Service accounts, generate a private key. Paste the whole JSON on one line as `FIREBASE_SERVICE_ACCOUNT` in `.env` and on Render.

Until then the app still works: alerts pop up while it's open. An app built without `google-services.json` never asks for alerts, so it can't crash on them.

Everyone on a ride or shared cab also gets a reminder 5 minutes before it leaves, on every device with alerts on.

## Test

```bash
npm test
```
