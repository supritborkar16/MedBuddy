<p align="center">
  <a href="https://medbuddy-website-sable.vercel.app/"><img src="media/banner.svg" alt="MedBuddy: the medicine reminder that actually rings" width="100%"></a>
</p>

<p align="center">
  <a href="https://github.com/supritborkar16/MedBuddy/releases"><img alt="Download for Android" src="https://img.shields.io/badge/android-download%20apk-c8303f?style=for-the-badge&labelColor=140d0d"></a>
  <img alt="Works offline" src="https://img.shields.io/badge/works-fully%20offline-8fd3a8?style=for-the-badge&labelColor=140d0d">
  <img alt="No account, no ads" src="https://img.shields.io/badge/no%20account-no%20ads-e7a855?style=for-the-badge&labelColor=140d0d">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-e2475a?style=for-the-badge&labelColor=140d0d"></a>
</p>

<p align="center">
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/expo-SDK%2058-f5ecec?style=flat-square&labelColor=140d0d">
  <img alt="React Native 0.88" src="https://img.shields.io/badge/react%20native-0.88-f5ecec?style=flat-square&labelColor=140d0d">
  <img alt="TypeScript" src="https://img.shields.io/badge/typescript-6-f5ecec?style=flat-square&labelColor=140d0d">
  <img alt="SQLCipher" src="https://img.shields.io/badge/data-SQLCipher%20encrypted-f5ecec?style=flat-square&labelColor=140d0d">
  <a href="https://medbuddy-website-sable.vercel.app/"><img alt="Website" src="https://img.shields.io/badge/website-open-f5ecec?style=flat-square&labelColor=140d0d"></a>
</p>

<p align="center"><b>MedBuddy</b> is a free medicine reminder and tracker for India.<br>
It rings like an alarm clock at every dose, finds your medicine among 312,000 Indian products,<br>and keeps a timeline you can show your doctor. Everything stays on your phone.</p>

---

## The app, in six screens

<p align="center"><img src="media/app-flow.gif" alt="MedBuddy walkthrough: next dose on Home, searching the catalogue, a medicine's page, the Today ring, the timeline, and settings" width="100%"></p>

| | What you do | What MedBuddy does |
|---|---|---|
| ⏰ | Set a time and say before or after food | Rings at alarm volume over the lock screen until you answer **Taken**, **Skip** or **Snooze** |
| 🔎 | Type a brand or a salt, like *Dolo 650* | Shows what it contains and who makes it. Look-alike names stay apart, and you confirm every match |
| 💊 | Open a medicine | Its schedule, stock, batch and expiry on one page, with running-low and expiry reminders |
| ⭕ | Glance at Home | The next dose counted down, or today's ring of doses taken |
| 🗓️ | Visit your doctor | A day-by-day timeline of what you took, skipped or missed, as a PDF |
| 🔒 | Open Profile | App lock, quiet hours, meal times, backup, restore and delete. No account, no ads |

> MedBuddy is a tracker and gives no medical advice. Consult your doctor or pharmacist before you start, stop or change a medicine.

## Private by design

- **No server.** The medicine catalogue ships inside the app as a read-only SQLite file. What you type lives in `personal.db` on your phone, encrypted with SQLCipher, its key held in the Android Keystore.
- **One network call, and you can turn it off.** Once a day the app asks GitHub whether a newer release is out. The request carries nothing about you. [`updates.ts`](mobile/src/lib/updates.ts) is the only file allowed on the network, and a test fails if any other file tries.
- **An offline APK with no internet at all.** It is built without Android's INTERNET permission, so it cannot go online even if it wanted to.
- **Backups are yours.** One file, locked with your password (AES-GCM), saved wherever you choose. Android Auto Backup is off.
- **No analytics, no crash reporting, no tracking.** MedBuddy is non-commercial.

## Install

Download the APK from [Releases](https://github.com/supritborkar16/MedBuddy/releases):

| File | For |
|---|---|
| `medbuddy-<version>.apk` | Most people. Updates itself from inside the app |
| `medbuddy-<version>-offline.apk` | No internet permission. Update it with [Obtainium](https://github.com/ImranR98/Obtainium) or by hand |
| `SHA256SUMS` | Checksums to verify a download |

Dose alarms ring reliably only when Android lets them: the app's **Make reminders reliable** page has the steps for Xiaomi, Samsung, Oppo, Vivo and others.

## Build from source

Windows, Node 24 and Android Studio. No Python, Docker or server needed.

```powershell
cd mobile
npm install
npx expo start
```

`mobile/assets/catalogue.db` is not in git. Build it, or a small one from the seed, with [`tools/build-catalogue`](tools/build-catalogue) (Python and SQLAlchemy only):

```powershell
python -m venv tools\build-catalogue\.venv
tools\build-catalogue\.venv\Scripts\pip install -r tools\build-catalogue\requirements.txt
tools\build-catalogue\.venv\Scripts\python tools\build-catalogue\build.py --seed-only --out mobile\assets\catalogue.db
```

Dose alarms, reminders and encryption need the dev build (`npx expo prebuild -p android`, then Gradle); Expo Go runs the rest. Release APKs come from [`tools/release.ps1`](tools/release.ps1).

## Checks

```powershell
cd mobile
npm test              # schedule, search, batches, backups, release parsing, repo rules
npx tsc --noEmit
npx expo lint
npm run e2e           # every flow on the Android emulator, each from an empty database
```

## Layout

```
mobile/                    the Expo app
  src/app/                 screens (expo-router)
  src/lib/core/            pure logic: schedule, search scoring, batches, backups, releases
  src/lib/db/              catalogue.db + personal.db queries and migrations
  modules/medbuddy-alarm/  Kotlin: alarm-clock reminders, full-screen ringing, boot restore
  e2e/flows/               agent-device flows
  test/                    node:test suites
tools/build-catalogue/     Python builder for catalogue.db
tools/release.ps1          builds, signs and publishes both APKs
design/redesign/           the crimson dark design system: spec, tokens and mockups
```

## Data and licence

The code is under the [MIT licence](LICENSE). The medicine catalogue is not in this repository and is not covered by it: it is built separately, every entry is marked unverified until a pharmacist checks it, and batch alerts in the development seed are synthetic.

## Questions and bugs

[Open an issue](https://github.com/supritborkar16/MedBuddy/issues). The launch site lives in [medbuddy-website](https://github.com/supritborkar16/medbuddy-website). MedBuddy began at the Solvathon 2026 hackathon in Hyderabad.
