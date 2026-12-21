# VBE Eagles Echternach · Coach web app (Product 4)

The coach's side of the project. The coach works from the calendar: plans a training with its drills, calls the players to trainings and matches and sees who is going. The players answer from the mobile app, and both sides get push notifications.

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

To make tests without touching the real data, use the Firebase emulator. In another terminal, in the **main folder** of the project:

```bash
npm run demo         # starts the emulators and loads the data
```

Start the emulator first, or reload the page afterwards: the web looks for it only when it opens. The test coach is in `functions/seed/coach.json`.

In **CodeSandbox** the project installs and starts by itself. There is no emulator there, so it uses the real Firebase project.

## What the app does

| Page | Address | What it is for |
|---|---|---|
| **Trainings** | `/trainings` | The list: upcoming trainings first, then past ones. |
| **New / Edit training** | `/trainings/new`, `/trainings/:id/edit` | Title, date and time, place, notes, the drills in order with their minutes, and the called players. Below, the court shows the chosen drills while they change. |
| **Training** | `/trainings/:id` | The training on one court: choosing a drill in the list changes the animation. Below, the responses in real time: going, can't go and no answer yet. A notification opens this page. |
| **Calendar** | `/calendar` | The start page. The trainings and the matches, by week or by month. The + of each day creates a training on that day. |
| **New / Edit match** | `/matches/new`, `/matches/:id/edit` | Opponent, home or away, date and the called players. The time and the place are optional. A match can be deleted here. |
| **Match** | `/matches/:id` | The match and its responses in real time. |
| **Sign in** | `/login` | Email and password of the coach. |

Every page asks the coach to sign in.

The button with the sun or the moon changes between the dark and the light theme. The first time, the app uses the theme of the system.

## Where the data comes from

When the web opens on `localhost`, it looks for the emulators at the addresses of `src/app/emulator.config.json`. If they answer, all the data is there. If not, or from any other address, it uses the real Firebase project of `src/app/firebase.config.json`.

With an empty `firestoreEmulator`, it never looks for them. If the emulator is off, the browser console shows one failed request: that is the check, and it is expected.

| Collection | What the web does with it |
|---|---|
| `drills` | Reads it. Drills with `retired: true` are hidden. |
| `players` | Reads it. |
| `trainings` | Reads, creates and edits. |
| `trainings/{id}/responses`, `matches/{id}/responses` | Reads it live. The players write it from the mobile app. A player with no document has not answered yet. |
| `devices` | Saves the token of this browser, with `platform: 'web'` and `role: 'coach'`. |
| `matches` | Reads, creates, edits and deletes. |
| `coaches` | Reads the document of the person who signs in. If there is none, that account is not a coach. |

## Push notifications

Sign in and press **Turn on notifications**. The notifications cannot be emulated: the token and the messages go through the real Firebase Cloud Messaging. The first time in a browser it can take about half a minute.

The public VAPID key is in `src/app/push.config.json`. It is not a secret. With another Firebase project, generate a key pair in **Project settings → Cloud Messaging → Web Push certificates** and copy the **public** one there.

If the file has a `YOUR_...` value instead of a key, the button shows a message that says what is missing.

How it works:

- The button asks for the browser permission, gets the token from Firebase Cloud Messaging and saves it in `devices`. The app never asks for the permission by itself.
- **App on screen:** the message arrives at `push.service.ts` and is shown inside the page, with a button to open the training or the match.
- **App in the background or closed:** `public/firebase-messaging-sw.js` (the service worker) receives it and the browser shows it. Clicking it opens that training or that match.
- The messages are sent by the Cloud Functions in the `functions/` folder, not by this app.

The service worker cannot import `src/app/firebase.config.json`, so it has its own copy of those values. If the Firebase project changes, change both.

## Where everything is

```
src/app/
├── app.ts / app.html / app.scss     The base page: header, messages and the current page
├── app.routes.ts                    The address of each page
├── app.config.ts                    Router and Firebase (Firestore, Authentication and Messaging)
├── firebase.config.json             The Firebase project data
├── emulator.config.json             The addresses of the emulators
├── emulator.ts                      Looks for the emulator when the app opens
├── push.config.json                 The public VAPID key
├── days.ts                          Adding days and finding the Monday of a week
├── models/                          The data: drill, player, training, match and response
├── services/
│   ├── drills.service.ts            Reads the drills
│   ├── players.service.ts           Reads the players
│   ├── trainings.service.ts         Reads, creates and edits trainings
│   ├── matches.service.ts           Reads, saves and deletes matches
│   ├── responses.service.ts         Reads the responses of a training or a match
│   ├── auth.service.ts              The coach's session
│   ├── theme.service.ts             The light and the dark theme
│   ├── push.service.ts              Permission, token and incoming messages
│   └── notice.service.ts            The message at the top of the page
├── pipes/                           The list filter and the groups
├── pages/                           trainings, training-form, training-detail, calendar,
│                                    match-form, match-detail and login
└── components/                      header, push-button, theme-button, stage, drill-picker, player-picker
                                     and responses
public/firebase-messaging-sw.js      The service worker for the notifications
public/stage/                        The court of the practice simulator (see below)
```

## Some decisions

- **Angular 21, not 22.** It is the version that the stable release of `@angular/fire` supports.
- **Angular Router.** A notification has to open one training or one match, so each one needs its own address.
- **The same form creates and edits.** When editing, it is filled only once, so a change that arrives from Firestore does not erase what is being typed.
- **Only the coach signs in.** An account is a coach if it has a document in `coaches`, and the Firestore rules check the same. Signing in is not enough, because anyone could create an account. The players choose their name in the mobile app, with no account, so somebody could answer for another player.
- **The lime is never a text color in the light theme.** On white it cannot be read (contrast 1.5), so texts use a very dark lime and the lime stays as a background with black text.
- **The animations have their own style.** The app is black and lime like the club website; the court keeps its own look, also in the dark theme.
- **One court, like the practice simulator.** `public/stage/` is the page of the simulator I made for the December block: every drill is a simulation, rally after rally, with 12 players and the coach. `stage/training.js` reads the drills and minutes from the address (`?drills=mobility:5,chaos:10&start=19:30`) and puts them in place of the block's sessions. The app shows that page in an iframe (web) and in a WebView (mobile).

## Third-party code in `public/stage/`

| What | Author | Where from | License |
|---|---|---|---|
| three.js (`lib/three.min.js`, `lib/OrbitControls.js`) | three.js authors | https://threejs.org | MIT (`lib/three-LICENSE.txt`) |
| Barlow and Barlow Condensed (`fonts/`) | Jeremy Tribby | https://fonts.google.com/specimen/Barlow | SIL Open Font License 1.1 (`fonts/OFL.txt`) |
| Tailwind CSS and daisyUI, compiled in `app.css` | Tailwind Labs; Pouya Saadeghi | https://tailwindcss.com, https://daisyui.com | MIT |
