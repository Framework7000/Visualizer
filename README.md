# CodeNext by GradeNext

Write real Python and watch every line run. Made for grades 2 to 12.

**[Try it live: codenext.gradenext.com](https://codenext.gradenext.com)**

[![Bubble sort running one line at a time in CodeNext](docs/codenext.webp)](https://codenext.gradenext.com)

## What is inside

| Page | What it does |
| --- | --- |
| Studio | Type any Python and play it like a video: variables, bars that slide when they swap, dictionaries, grids, call trees, turtle drawings and charts. Always fits one screen. |
| Challenges | 30 challenges in 6 topics with automatic checking, hints, stars and XP. |
| My progress | Real XP, streak, minutes and topics. Saved on the device, and in the account when signed in (needs the server part in `docs/leaders-api.md`). |
| Web Lab | HTML, CSS and JavaScript with a live preview, plus a small Java practice runner. |
| Whiteboard, Files, Leaderboard | Plan, save and compare. |

## How programs run

1. **Instant engine** (`src/lang`): starts immediately and works offline. Covers variables, loops, `if`, lists, dictionaries, f-strings, functions, recursion, list shortcuts, `random`, `math` and turtle.
2. **Full Python engine** (`src/python`): real CPython in the browser through [Pyodide](https://pyodide.org). Used for everything the first engine does not know. Its files and about 150 real libraries are packed by `tools/python/pack.mjs` into `public/py` (run by `npm run build`, not stored in git).
3. **Small practice versions** (`tools/python/libs`): PyTorch, TensorFlow, Keras, the AI libraries, tkinter, Streamlit and pygame, written for this site because the real ones cannot run in a web page.

In the Studio, a program the instant engine does not know is sent to the full engine automatically. Both produce the same `Frame` objects (`src/lang/types.ts`), so everything animates the same way.

Known difference: the instant engine shows `10 / 2` as `5`; real Python shows `5.0`.

## Code map

```
src/lang/         tokenizer, parser, interpreter, examples
src/python/       Pyodide runner, step recorder, examples
src/viz/          player, stage, bars, tree, turtle, editor
src/challenges/   challenge list and the grader
src/lib/          progress, login, sound, sharing
src/pages/        one file per page
src/codenext.css  the design (loaded after the older styles.css)
```

To add a challenge, add one entry to `src/challenges/data.ts`. The expected answers come from its `solution`, and the tests check that the solution passes and the starter does not.

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # compares the instant engine with python3 on your computer
npm run build
npm run deploy    # publishes dist/ to the gh-pages branch
```

## Lessons and where they come from

`src/lessons/data.ts` holds the lessons, grouped by course. Each `ref` names the rule it practises:

- Texas grades 3-8: 19 TAC Chapter 126, Technology Applications (adopted 2022, in schools since 2024-25)
- Texas Computer Science I, II, III: 19 TAC 127.789, 127.790 and 127.791
- AP Computer Science Principles and AP Computer Science A: College Board course topics (AP CS A lessons are in Java)
- UIL Computer Science: 2026-27 topic list (Java and Python lessons)

`npm test` runs every lesson and compares its output with real Python.

## Java

`src/java/translate.ts` turns the Java used in AP CS A and UIL into Python line by line, so the same engine animates it. Programs with
their own classes run in the full Python engine. `tests/java/expected.json` holds the output of the real Java compiler; run
`npx vite-node tests/java/record.ts` (needs `javac`) after changing a Java lesson.

Known limits: whole numbers do not wrap around after 2,147,483,647, decimals of 10 million and more print as 10000000.0 instead of
1.0E7, and Scanner input, Random objects, sets, enums, records, exceptions and overloaded methods are not supported. Each gives a clear message
(except the first two).

## Voice

`public/voice` holds every sentence, recorded with the American voice "Heart" of [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0).
`src/lib/spoken.ts` decides what is said. After changing it, or adding lessons, run `npx vite-node tools/voice/sentences.ts out.json` and then
`tools/voice/record.py`; only new sentences are recorded. A learner's own code uses the same recordings, with a plainer sentence where none fits.
