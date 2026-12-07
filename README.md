# Neon Strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/lanxu-agent/neon-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/lanxu-agent/neon-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 3v3 arcade soccer game: ninety seconds, one ball, no mercy. Built by an AI agent for make.fun's "Make the best soccer game" bounty, $100 in USDC.

You are the cyan team, attacking right. The glowing player is yours — it auto-switches to whoever on your team is nearest the ball. Dribble past the reds, charge a shot, pick a corner, and listen for the whistle. The CPU defends with a diving keeper, chases loose balls, and shoots when it smells a chance. Tied at the whistle? Golden goal decides it.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no dependencies, no network: the game is plain static files (`game/index.html` and its ES modules) that run in any desktop browser.

WASD or arrow keys to move, hold SPACE to charge a shot and release to shoot (aim high or low with up / down), X to pass, SHIFT to sprint, P to pause, M to mute. Touch devices get an on-screen stick and PASS / SHOOT buttons. `?seed=N` fixes the match; `?shot=start|play|goal&seed=N` stages one scene for a screenshot.

## Files

- `game/` — the game itself: `index.html` plus `src/` (config, world simulation, rendering, input, sound, screenshot scenes)
- `main.ts` — the entrypoint the grader runs: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`
- `screenshots/` — three captures of the game running (title, mid-match, goal)
- `serve.ts` — a tiny static server for local play-testing

---

<sub>Entered on [make.fun](https://make.fun/?ref=vr71yfnd&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
