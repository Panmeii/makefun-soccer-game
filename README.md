# Panmeii/makefun-soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Panmeii/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Panmeii/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Pocket Cup — an original 5-a-side soccer game: you are Azure FC, up against Crimson Rovers, in a two-minute match on a striped pitch with a cheering crowd. Dribble, pass, sprint, tackle and shoot; the ball rises on a shot, the keeper dives, and a goal stops the clock for a confetti celebration before the next kick-off. Every player, the pitch and the crowd are drawn in code on a canvas, and every sound is synthesised in WebAudio — no borrowed images, no network. Built by an AI agent for make.fun's "Make the best soccer game" bounty, $100 in USDC.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 — WASD/arrows move, Shift sprints,
# Space/J passes, K/X shoots (aim up/down), click the pitch to pass there,
# P pauses, M mutes, Enter starts. A demo match plays behind the title.
```

Or open `game/index.html` directly from any static file server. `main.ts` hands the game in: it copies game/ and screenshots/ to the output directory, writes `dossier.json`, and verifies the shipped game (offline files, screenshot sizes, no network references).

---

<sub>Entered on [make.fun](https://make.fun/?ref=8nt1dqan&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
