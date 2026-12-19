# VBE Eagles Echternach · Coach web app (Product 4)

The coach's side of the project. The coach picks drills from the library, plans a training, calls the players and sees who is going. The players answer from the mobile app, and both sides get push notifications.

This is the Angular part of Product 4 of the subject FP.451 *Front-end development with advanced frameworks in mobile environments* (CFGS DAW, UOC). I do it alone: Nadir Neme Rodriguez.

- The UI is in **American English**. The code comments are in Spanish.
- The logos, colors and fonts are the ones from the club website: [volleyball-echternach.lu](https://volleyball-echternach.lu/).

## How to run it

You need **Node.js 20.19, 22.12 or newer** (or version 24).

```bash
npm install          # downloads what is needed (only the first time)
npm start            # opens the app at http://localhost:4200
npm run build        # builds the final version in the dist/ folder
```

That is enough for the drill library. The trainings and the notifications also need the Firebase emulator, which runs on the computer with the Cloud Functions. In another terminal, in the **main folder** of the project:

```bash
npm run demo         # starts the emulators and loads the players and the drills
```

Start the emulator first, or reload the page afterwards: the web looks for it only when it opens.

In **CodeSandbox** the project installs and starts by itself. There is no emulator there, so it shows the library, and the trainings page explains what is missing.

## What the app does

| Page | Address | What it is for |
|---|---|---|
| **Drills** | `/drills` | The library, read only: list in groups, search box, filter by space, and each drill with its animation, video and sheet. The + button chooses drills for a new training. |
| **Trainings** | `/trainings` | The list: upcoming trainings first, then past ones. |
| **New / Edit training** | `/trainings/new`, `/trainings/:id/edit` | Title, date and time, place, notes, the drills in order and the called players. |
| **Training** | `/trainings/:id` | The training and its responses in real time: going, can't go and no answer yet. A notification opens this page. |
| **Court view** | `/trainings/:id/court` | The drills of the training on the whole screen, for a tablet on the court. |

## Where the data comes from

| | Emulator running | No emulator |
|---|---|---|
| `drills` | Emulator (a copy of the real ones) | Real Firestore, read only |
| `players`, `trainings`, `responses`, `devices` | Emulator | Not available: the page says so |

The web **never writes to the real Firestore**.

One value decides it, in `src/app/emulator.config.json`:

```json
{ "firestoreEmulator": "127.0.0.1:8180" }
```

- **With an address**, the web looks for the emulator there when it opens on `localhost`. If nobody answers, it works without it.
- **Empty (`""`)**, it never looks for it.

If the emulator is off, the browser console shows one failed request to that address. That is the check, and it is expected.

| Collection | What the web does with it |
|---|---|
| `drills` | Reads it. Drills with `retired: true` are hidden. |
| `players` | Reads it. |
| `trainings` | Reads, creates and edits. |
| `trainings/{id}/responses` | Reads it live. The players write it from the mobile app. A player with no document has not answered yet. |
| `devices` | Saves the token of this browser, with `platform: 'web'` and `role: 'coach'`. |

## Push notifications

With the emulator running, open the app and press **Turn on notifications**. The notifications cannot be emulated: the token and the messages go through the real Firebase Cloud Messaging. The first time in a browser it can take about half a minute.

The public VAPID key is in `src/app/push.config.json`. It is not a secret. With another Firebase project, generate a key pair in **Project settings → Cloud Messaging → Web Push certificates** and copy the **public** one there.

If the file has a `YOUR_...` value instead of a key, the button shows a message that says what is missing.

How it works:

- The button asks for the browser permission, gets the token from Firebase Cloud Messaging and saves it in `devices`. The app never asks for the permission by itself.
- **App on screen:** the message arrives at `push.service.ts` and is shown inside the page, with an "Open training" button.
- **App in the background or closed:** `public/firebase-messaging-sw.js` (the service worker) receives it and the browser shows it. Clicking it opens that training.
- The messages are sent by the Cloud Functions in the `functions/` folder, not by this app.

The service worker cannot import `src/app/firebase.config.json`, so it has its own copy of those values. If the Firebase project changes, change both.

## Where everything is

```
src/app/
├── app.ts / app.html / app.scss     The base page: header, messages and the current page
├── app.routes.ts                    The address of each page
├── app.config.ts                    Router and Firebase (Firestore or its emulator, and Messaging)
├── firebase.config.json             The Firebase project data
├── emulator.config.json             The address of the Firestore emulator
├── emulator.ts                      Looks for the emulator when the app opens
├── push.config.json                 The public VAPID key
├── models/                          The data: drill, player, training and response
├── services/
│   ├── drills.service.ts            Reads the drills
│   ├── players.service.ts           Reads the players
│   ├── trainings.service.ts         Reads, creates and edits trainings; reads the responses
│   ├── push.service.ts              Permission, token and incoming messages
│   ├── selection.service.ts         The drills chosen in the library
│   └── notice.service.ts            The message at the top of the page
├── pipes/                           The list filter and the groups
├── pages/                           library, trainings, training-form, training-detail, court and no-emulator
└── components/                      header, push-button, drills, detail, animation, media, sheet,
                                     drill-picker and player-picker
public/firebase-messaging-sw.js      The service worker for the notifications
```

## Some decisions

- **Angular 21, not 22.** It is the version that the stable release of `@angular/fire` supports.
- **Angular Router.** A notification has to open one training, so each training needs its own address.
- **The same form creates and edits.** When editing, it is filled only once, so a change that arrives from Firestore does not erase what is being typed.
- **The emulator and not the real database.** The Cloud Functions need a paid plan to be deployed, so they run in the Firebase emulator, and the data that triggers them is there too.
- **No login.** It is out of scope: anyone who opens the web acts as the coach. Before using it for real, it would need a login and closed rules.
- **The animations have their own style.** The app is black and lime like the club website; each 3D animation keeps its own look.
