# Push notifications · Cloud Functions

Four functions that listen to Firestore and send the push messages with Firebase Cloud Messaging (FCM).

| Function | When it runs | Who gets the message |
|---|---|---|
| `notifyTraining` | A training is created, or its title, date, place, drills or players change | The players who are called up and the coach. Nobody, if no player is called up yet |
| `notifyMatch` | A match is created, or its opponent, date, time, place or players change | The same as in a training |
| `notifyResponse` | A player answers a training, or changes the answer | The coach |
| `notifyMatchResponse` | A player answers a match, or changes the answer | The coach |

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

The first time, the drills are copied from the real database, which is only read. The 12 players of `seed/players.json` are made up, and the coach of `seed/coach.json` is a test account that exists only in the emulator. The matches and the dates of the trainings come from `seed/calendar.json`, and the drills of each training from the six sessions of `seed/sessions.json`, which repeat in order. A session lasts two hours: it starts with mobility, goes on with ball control and technique and ends with 6 vs 6. The drills take 105 minutes; the other 15 are for the cool-down, water and setup. `seed/warm-ups.json` has the four warm-up drills, which were not in Product 2. No player is called: the coach does it.

## What is local and what is real

- **Firestore is local.** If its emulator is not running, the functions stop with an error, so a test on this computer can never write in the real database.
- **The push messages are real.** FCM has no emulator. The functions send them with the account that is logged in to the Firebase CLI, and that is why the project id is the real one: the device tokens belong to it.
- **The rules of the old project are protected.** Other apps share the Firebase project of Products 2 and 3, with their own rules. A script stops the deployment if somebody tries to publish `firestore.rules` there.

## The code

- `src/notices.ts`: what changed, who gets the message and the text. Pure functions, easy to test.
- `src/send.ts`: sends the messages and deletes the tokens that are no longer registered.
- `src/index.ts`: the four functions.
- `seed/`: the initial data. `scripts/`: the start script and the one that protects the rules of the old project.

## Tests

```bash
npm test                # the pure functions
npm run test:emulator   # the triggers and the rules, with a fake FCM (stop "npm run demo" first)
```
