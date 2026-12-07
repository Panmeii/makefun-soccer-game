// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and full time. Behind the title a demo match plays itself.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_SAVE, EVENT_TACKLE, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  // A demo match runs behind the title so the menu is alive.
  let demoWorld = createWorld(createRandom(seed ^ 0x9e3779b9));

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(false);
    announce(`Kick-off. Azure FC against Crimson Rovers. Two minutes on the clock.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = world.state.scoreHome - world.state.scoreAway;
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    const result = margin > 0 ? 'You win' : margin === 0 ? 'Draw' : 'You lose';
    announce(`Full time. Azure FC ${world.state.scoreHome}, Crimson Rovers ${world.state.scoreAway}. ${result}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_KICK) audio.kick(true);
    if (events & EVENT_TACKLE) audio.kick(false);
    if (events & EVENT_SAVE) audio.ooh();
    if (events & EVENT_GOAL_HOME) {
      audio.cheer();
      announce(`Goal for Azure FC! ${world.state.scoreHome} - ${world.state.scoreAway}.`);
    }
    if (events & EVENT_GOAL_AWAY) {
      audio.ooh();
      announce(`Goal for Crimson Rovers. ${world.state.scoreHome} - ${world.state.scoreAway}.`);
    }
    if (events & EVENT_WHISTLE) audio.whistle(true);
    if (events & EVENT_FULLTIME) endGame();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function stepWorld(actions, oneShot) {
    if (screen === SCREEN_TITLE) {
      demoWorld.step(STEP, { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passTarget: null }, true);
      if (demoWorld.state.phase === 'over') demoWorld = createWorld(createRandom((Math.random() * 4294967296) | 0));
      return;
    }
    const move = input.move();
    const mag = Math.sqrt(move.x * move.x + move.y * move.y) || 1;
    const stepInput = {
      mx: move.x / mag,
      my: move.y / mag,
      sprint: input.sprinting(),
      pass: oneShot.pass,
      shoot: oneShot.shoot,
      passTarget: input.takePassTarget(),
    };
    // One-shot presses fire on the first step of the frame only.
    oneShot.pass = false;
    oneShot.shoot = false;
    const events = world.step(STEP, stepInput, false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    // One-shot presses belong to this frame: the first fixed step consumes them.
    const oneShot = { pass: Boolean(actions & ACTION_PASS), shoot: Boolean(actions & ACTION_SHOOT) };
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        stepWorld(actions, oneShot);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const drawState = screen === SCREEN_TITLE ? demoWorld.state : world.state;
    renderer.draw(drawState, screen, best, now);
  }

  // Leaving the tab pauses a running game rather than letting goals fly in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pocket Cup. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
