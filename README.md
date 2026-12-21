# VBE Eagles Echternach · Trainings and push notifications (Product 4)

The coach signs in to the web app, plans a training with its drills and minutes, and calls the players to trainings and matches. The players get a push notification on their phone and answer if they are going. When they accept, they can see the drills. The coach gets a notification with each answer. Both apps have a calendar by weeks and months with the trainings and the matches, and a light and a dark theme.

This is Product 4 of the subject FP.451 *Front-end development with advanced frameworks in mobile environments* (CFGS DAW, UOC). I do it alone: Nadir Neme Rodriguez.

## The three parts

| Folder | What it is | Made with |
|---|---|---|
| [`functions/`](functions/README.md) | The Cloud Functions that send the push messages | TypeScript, Firebase Functions and Admin SDK |
| [`web/`](web/README.md) | The coach's app: drills, trainings, matches, live answers and the calendar | Angular and AngularFire |
| [`mobile/`](mobile/README.md) | The players' app for Android: my call-ups, my answer, the drills and the calendar | React Native (Expo) and React Native Firebase |

Each folder has its own README with the details. In the main folder there are also:

- `firebase.json`: the configuration of the functions, the rules and the emulators.
- `firestore.rules`: the Firestore rules. Only the coach can change trainings and matches.

## How a notification travels

1. Each app asks for permission, gets its token from Firebase Cloud Messaging (FCM) and saves it in the `devices` collection.
2. The coach creates or edits a training or a match, and it is saved in `trainings` or `matches`.
3. That change runs the function `notifyTraining` or `notifyMatch`, which sends a push message to the called players and to the coach.
4. The player taps the notification, the training or the match opens and the answer is saved in its `responses`.
5. That runs `notifyResponse` or `notifyMatchResponse`, which tells the coach.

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

Then open a training or a match in the web and call that player: the notification arrives on the phone and in the browser.

**In CodeSandbox** the project already has the setup to install the web and start it by itself (`.codesandbox/tasks.json` and `.devcontainer/devcontainer.json`). The Android app cannot run there, because it has native code.

## Try it as the coach

```bash
npm run demo:coach
```

One command starts the Firebase emulators, the web and, if `ANDROID_HOME` is set, the Android emulator with the app. It always begins with the same data: the drills, 12 made-up players, 4 matches and 16 trainings of two hours with their drills, with no player called yet. It never touches the real database, and nothing is saved when it stops (**Ctrl+C**).

1. Open http://localhost:4200/login and sign in with the test coach. The terminal shows the email and the password.
2. Press **Turn on notifications**.
3. On the phone, choose a player and allow the notifications.
4. In the web, open a training or a match, press **Edit**, call that player and save. The notification arrives on the phone.
5. Answer **I'm going** on the phone: the drills appear. The web shows the answer without reloading, and the coach gets a notification.

## Firebase deployment

I deployed the [coach's web app](https://vbe-eagles-p4.web.app/login) and the [3D court](https://vbe-eagles-p4.web.app/stage/index.html) to Firebase Hosting in `vbe-eagles-p4`. The Android app loads the same court in a WebView. Leave `EXPO_PUBLIC_FIRESTORE_HOST` unset to use the deployed project.

Firestore is in `eur3`. I loaded 25 drills, 12 fictional players, 16 trainings, 4 matches and the coach's access record before deploying the four functions in `europe-west1`. Changes to trainings, matches and attendance trigger the functions even when my computer is off.

The hosted app requires a coach account. Use the local demo above to try the coach's workflow with sample data. The demo uses local Authentication and Firestore, but sends real notifications through Firebase Cloud Messaging.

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
| `v4.0-calls` | Two-hour trainings with the minutes of each drill, call-ups to matches and the calendar by weeks and months |
| `v4.0-p4` | The version handed in for Product 4 |
