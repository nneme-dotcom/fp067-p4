# Push notifications · Cloud Functions

Two functions that listen to Firestore and send the push messages with Firebase Cloud Messaging (FCM).

| Function | When it runs | Who gets the message |
|---|---|---|
| `notifyTraining` | A training is created, or its title, date, place, drills or players change | The players who are called up and the coach. Nobody, if no player is called up yet |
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
| Authentication emulator | `127.0.0.1:9199` |
| Functions emulator | `127.0.0.1:5101` |
| Emulator UI: data and logs | http://127.0.0.1:4100 |

Press **Ctrl+C** once to stop and wait for "Export complete": the data is saved in `.emulator-data/` and loaded again the next time. If Windows asks whether to end the batch job, answer yes.

The first time, the drills are copied from the real database, which is only read. The 12 players of `seed/players.json` are made up, and the coach of `seed/coach.json` is a test account that exists only in the emulator. The matches and the trainings come from `seed/calendar.json`: the trainings are created with no drills and no players, and the coach completes them.

## What is local and what is real

- **Firestore is local.** If its emulator is not running, the functions stop with an error, so a test on this computer can never write in the real database.
- **The push messages are real.** FCM has no emulator. The functions send them with the account that is logged in to the Firebase CLI, and that is why the project id is the real one: the device tokens belong to it.
- **The rules of the old project are protected.** Other apps share the Firebase project of Products 2 and 3, with their own rules. A script stops the deployment if somebody tries to publish `firestore.rules` there.

## The code

- `src/notices.ts`: what changed, who gets the message and the text. Pure functions, easy to test.
- `src/send.ts`: sends the messages and deletes the tokens that are no longer registered.
- `src/index.ts`: the two functions.
- `seed/`: the initial data. `scripts/`: the start script and the one that protects the rules of the old project.

## Tests

```bash
npm test                # the pure functions
npm run test:emulator   # the triggers and the rules, with a fake FCM (stop "npm run demo" first)
```
