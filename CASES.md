# How to write a Midnight Call case

One case = one file `cases/<id>.case.mjs`. Copy the shape of `cases/example-seat.case.mjs` (read it fully) and read `src/engine.mjs` (the services in `kit`). Test with `node gate.mjs <id> --log` until it says READY. Run it from the v2 folder.

## Fields
- `id` = file name. `title` (max 34 characters, sentence case). `category` is one of: Shops, Tickets, Food, Banking, Health, Travel, Games, Chat, School, Smart home. `level`: easy, medium, hard.
- `site`: invented business name. `symptom`: one plain sentence about what people see. `says: {who, text}`: one person with a first name and job. They may honestly misunderstand, but must not name or point to the guilty file or bug.
- `family`: the root cause tag. `clue`: how it is found (a few words). `bugName`: the name developers use, shown only after winning.
- `goal`: words after the counter, for example "orders paid" gives "9 of 24 orders paid".
- `meter: {label, max}`: a health number drawn beside each log line. It must be a symptom that anyone on call could measure (failed payments, waiting orders, connections in use), never the cause. Good is 0 or low, bad is high.
- `idLike`: a regular expression in a string that finds the request id in a log line (order, guest, ticket). Put that id in the log messages.
- `tools`: every service function the player can use, with its arguments, one per string.
- `files`: exactly 3, alphabetical order, each defines one function named in `fn`. Names at most 14 characters, lines at most 64 characters, at most 26 lines. Real, clean, believable code, 2 spaces, double quotes. No comment that reveals the bug.
- `variants`: exactly 3 `{seed, ...}`. The first night is shown to the player and MUST already fail. The other two are silent, with other ids, amounts, names and order.
- `sim(kit, app)`: returns `{give, meter, good, play, check}`. It travels as text: use only its arguments, never imports or outer variables. `app.fn` calls the player's functions.
- `good()` returns `[n, total]`, all good after the fix.
- `check(answers)` returns checks with kind `safe` or `works`, a plain name, and `bad` messages. Have both kinds. Judge stored rows, money, messages and answers, never log lines and never the player's code.
- `hints`: 3, from "where to look" to "how it works". Never code. `explain`: 2 to 4 short sentences.
- `fix`: only the changed files, whole file text. `alsoFixes`: at least 2 differently shaped correct fixes, with `why`; one in another file if that is reasonable. `fakes`: at least 2 (3 for hard) tempting wrong fixes with `why`; the code must run, and still fail.

## Rules
1. Easy: fix changes 1 to 2 lines; the guilty file logs the wrong value as a normal INFO line. Medium: up to 5 lines; the first ERROR comes from another file or the site. Hard: up to 8 lines; each request works alone and fails only with overlap, time or saved state; the guilty file logs no ERROR or WARN.
2. The logs never lie. At least two lines together prove the cause; one alone must not. Shown night: 12 to 90 lines, both good and bad requests, at least one ERROR (use `kit.say('ERROR', ...)` when the site or a customer would notice).
3. A message reports results, never reasons: "order 8845 was charged 1205, the right price is 17".
4. Hard-coded answers must fail: silent nights use different data. Removing the feature or hiding errors must fail.
5. Any reasonable real fix must win. Accept sync or async functions, and allow number tolerance when rounding is not the point.
6. All time, waiting and chance comes from `kit`. Inside player code `Date`, `Math.random`, `setTimeout`, `setInterval`, `sleep` and `crypto.randomUUID` are fake and safe. The fake server lives in UTC.
7. Values in `give` with a `.for(file)` method are created per file; others are passed as they are.
8. Simple English a junior reads easily. Vary names and places; invented companies only, no real brands. No long dashes. Do not copy code from any real project.
9. You may change a detail of the idea (or the file names) if the simulation needs it, but keep the id, level and root cause.
10. If the engine itself blocks you, do not edit it: work around it in the case, or report it.
11. Player code must not be able to win by looking at the data: use neutral ids and names (never "guest-b is always the loser"), vary the arrival order between variants, and include a few normal requests that must still work.
12. The engine fails a visitor who waits more than 10 fake seconds. Set `slowest` (ms) only if the case needs another limit.
