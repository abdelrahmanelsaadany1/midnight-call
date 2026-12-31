# Night Shift

A detective game for developers. A website is down at night. You read its logs, find the bug, fix the code and deploy.

60 cases in 10 categories: shops, tickets, food, banking, health, travel, games, chat, school and smart home. Each category has 2 easy, 2 medium and 2 hard cases.

Play it: https://night-shift-eight-beta.vercel.app

## How it works

- Your code really runs. Every deploy starts a small fake server inside a Web Worker, with its own clock, database, queue and visitors.
- Each deploy plays three nights with different data, so a hard-coded answer does not win.
- The game checks what was really saved and charged. It does not compare your code with one right answer, so any fix that works is accepted.
- The logs come from running the three files. They are not typed by hand.
- One HTML file, plain JavaScript, no framework and no backend. Progress stays in your browser.

## Run it

Open `index.html` in a browser.

## Build and test (Node.js)

```
node gate.mjs all
node build.mjs
```

`gate.mjs` tests every case: the broken code must fail, the real fix must pass, and fake fixes must fail, also on data it has not seen. `build.mjs` writes the game to `dist/index.html`.

To add a case, read [CASES.md](CASES.md) and copy `cases/example-seat.case.mjs`.
