# Push notifications · Cloud Functions

Two functions that listen to Firestore and send the push messages with Firebase Cloud Messaging (FCM). They run on my computer, in the Firebase Emulator Suite. Nothing is deployed.

| Function | When it runs | Who gets the message |
|---|---|---|
| `notifyTraining` | A training is created, or its title, date, place, drills or players change | The players who are called up and the coach |
| `notifyResponse` | A player answers, or changes the answer | The coach |

## How to run it

You need Node.js 22 or newer and Java 25. From the root of the repo:

```bash
npm --prefix functions install                                     # only the first time
node functions/node_modules/firebase-tools/lib/bin/firebase.js login   # only the first time
npm run demo
```

| What | Address |
|---|---|
| Firestore emulator | `127.0.0.1:8180` (from the Android emulator, `10.0.2.2:8180`) |
| Functions emulator | `127.0.0.1:5101` |
| Emulator UI: data and logs | http://127.0.0.1:4100 |

Press **Ctrl+C** once to stop and wait for "Export complete": the data is saved in `.emulator-data/` and loaded again the next time. If Windows asks whether to end the batch job, answer yes.

The first time, the drills are copied from the real database, which is only read. The 12 players of `seed/players.json` are made up.

## What is local and what is real

- **Firestore is local.** If its emulator is not running, the functions stop with an error, so they can never write in the real database.
- **The push messages are real.** FCM has no emulator. The functions send them with the account that is logged in to the Firebase CLI, and that is why the project id is the real one: the device tokens belong to it.
- **Deploying is blocked.** The configuration is in `firebase.emulators.json`, which `firebase deploy` does not look for, and a script stops the deployment if somebody asks for it by name.

## The code

- `src/notices.ts`: what changed, who gets the message and the text. Pure functions, easy to test.
- `src/send.ts`: sends the messages and deletes the tokens that are no longer registered.
- `src/index.ts`: the two functions.
- `seed/`: the initial data. `scripts/`: the start script and the one that blocks the deployment.

## Tests

```bash
npm test                # the pure functions
npm run test:emulator   # the triggers and the rules, with a fake FCM (stop "npm run demo" first)
```
