# VBE Eagles Echternach · Trainings and push notifications (Product 4)

The coach signs in to the web app, plans a training and calls the players. The players get a push notification on their phone, open the training and answer if they are going. The coach gets a notification with each answer. Both apps also show the match calendar, and have a light and a dark theme.

This is Product 4 of the subject FP.451 *Front-end development with advanced frameworks in mobile environments* (CFGS DAW, UOC). I do it alone: Nadir Neme Rodriguez.

## The three parts

| Folder | What it is | Made with |
|---|---|---|
| [`functions/`](functions/README.md) | The Cloud Functions that send the push messages | TypeScript, Firebase Functions and Admin SDK |
| [`web/`](web/README.md) | The coach's app: drills, trainings, live answers and the match calendar | Angular and AngularFire |
| [`mobile/`](mobile/README.md) | The players' app for Android: my trainings, my answer and the match calendar | React Native (Expo) and React Native Firebase |

Each folder has its own README with the details. In the main folder there are also:

- `firebase.json`: the configuration of the functions, the rules and the emulators.
- `firestore.rules`: the Firestore rules. Only the coach can change trainings and matches.

## How a notification travels

1. Each app asks for permission, gets its token from Firebase Cloud Messaging (FCM) and saves it in the `devices` collection.
2. The coach creates or edits a training, and it is saved in `trainings`.
3. That change runs the function `notifyTraining`, which sends a push message to the called players and to the coach.
4. The player taps the notification, the training opens and the answer is saved in `trainings/{id}/responses`.
5. That runs `notifyResponse`, which tells the coach.

## What you need

| For | You need |
|---|---|
| Everything | Node.js 24 |
| The Firebase emulators | Java 25, and a Google account with access to the Firebase project (it sends the push messages) |
| The web | A browser that supports push notifications |
| The Android app | JDK 17, Android Studio with its SDK, and an Android emulator **with Google Play** |

There are two versions of Java: the Firebase emulators ask for 25 and the Android build uses 17. Java 25 can be the one in the `PATH`, and `JAVA_HOME` points to JDK 17 only in the terminal that builds the Android app.

## How to run it

Use one terminal for each part, and start the emulators first.

**1. Firebase emulators**, from the main folder:

```bash
npm --prefix functions install                                         # only the first time
node functions/node_modules/firebase-tools/lib/bin/firebase.js login   # only the first time
npm run demo
```

It starts Firestore, Authentication and the functions, and loads the drills, 12 made-up players, the matches and the trainings of January and February 2027, and a test coach. The data and the logs are at http://127.0.0.1:4100. To stop it, press **Ctrl+C** once and wait until the data is saved.

**2. Web**, at http://localhost:4200:

```bash
cd web
npm install     # only the first time
npm start
```

Sign in with the test coach of `functions/seed/coach.json`, which exists only in the emulator. Then press **Turn on notifications** to receive them in that browser.

**3. Android app**, with the Android emulator open. In PowerShell:

```powershell
cd mobile
$env:JAVA_HOME = "<JDK 17 folder>"
$env:ANDROID_HOME = "<Android SDK folder>"
npm install
npx expo prebuild --platform android --clean
$env:EXPO_PUBLIC_FIRESTORE_HOST = "10.0.2.2"   # use the Firestore emulator
npx expo run:android
```

The first build takes more than 10 minutes. Choose a player and allow the notifications.

Then open a training in the web, add drills and call that player: the notification arrives on the phone and in the browser.

**In CodeSandbox** the project already has the setup to install the web and start it by itself (`.codesandbox/tasks.json` and `.devcontainer/devcontainer.json`). The Android app cannot run there, because it has native code.

## Try it as the coach

```bash
npm run demo:coach
```

One command starts the Firebase emulators, the web and, if `ANDROID_HOME` is set, the Android emulator with the app. It always begins with the same data: the drills, 12 made-up players, 4 matches and 16 trainings without players. It never touches the real database, and nothing is saved when it stops (**Ctrl+C**).

1. Open http://localhost:4200/login and sign in with the test coach. The terminal shows the email and the password.
2. Press **Turn on notifications**.
3. On the phone, choose a player and allow the notifications.
4. In the web, open a training, press **Edit**, add drills, call that player and save. The notification arrives on the phone.
5. Answer on the phone. The web shows the answer without reloading, and the coach gets a notification.

## Why the functions run in the emulator

Deploying Cloud Functions needs the Blaze plan, which is pay as you go and has no guaranteed spending limit. I keep the project on the free plan, so the functions run on my computer with the Firebase Emulator Suite.

- **The code is the same** that would be deployed: the functions listen to real Firestore events, in the emulator.
- **The push messages are real.** FCM has no emulator, so they go through the real service to the phone and the browser.
- **The data is local.** The trainings, the players, the answers and the devices are only in the Firestore emulator. The real database is only read, to copy the drills.
- **The limit:** notifications are sent only while `npm run demo` is running on this computer.

## Checks

```bash
npm run build                    # builds the functions and the web, and checks the types of the mobile app
npm --prefix functions test      # tests of the functions
```

The first one needs the three folders installed (`npm install` in each one).

## Milestones

| Tag | What it includes |
|---|---|
| `v4.0-functions` | The Cloud Functions that send the push messages, with their tests |
| `v4.0-web` | The coach's web: trainings, called players, live answers and notifications |
| `v4.0-mobile` | The Android app: my trainings, my answer and notifications |
| `v4.0-emulator` | The first complete version, running in the Firebase emulator |
| `v4.0-coach` | Coach sign-in, match calendar, light and dark theme, and its own Firebase project |
| `v4.0-p4` | The version handed in for Product 4 |
