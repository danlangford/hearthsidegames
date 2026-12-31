# hearthsidegames

## Tournament display tools

- [QR generator](https://hearthside.games/qr)
- [Round timers](https://hearthside.games/timer) — add as many countdowns as fit on the display, with the layout responding to the number of timers and screen size. Click the timer's name or time to edit it. Enter minutes (e.g. `50`), minutes and seconds (`45:30`), or hours, minutes and seconds (`1:15:00`). Each timer starts and pauses independently; Reset restores its configured duration and leaves it ready to start. Editing a running timer sets a new duration and continues counting down. Timers survive a reload in the same browser tab; no backend or account is required.

Run the timer logic tests with Node.js 24:

```sh
node --test tests/timer.test.mjs
```
