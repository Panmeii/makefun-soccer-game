// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world with both teams AI-driven (demo mode), so
// the frame is what a real match looks like and the same seed always gives the
// same frame. The play scene runs long enough that a goal may already be on
// the board; the end scene plays a whole match to full time.

import { MATCH_SECONDS, STEP } from './config.js';
import { EVENT_GOAL_HOME, EVENT_GOAL_AWAY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 42;
const NO_INPUT = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passTarget: null };

function runDemo(world, seconds) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    events = world.step(STEP, NO_INPUT, true);
    if (world.state.phase === 'over') break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best result to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    runDemo(world, START_SECONDS);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    // A whole match, plus the celebration time of any late goals.
    runDemo(world, MATCH_SECONDS + 12);
    return { screen: SCREEN_OVER, best: 0 };
  }
  runDemo(world, PLAY_SECONDS);
  return { screen: SCREEN_PLAY, best: 0 };
}
