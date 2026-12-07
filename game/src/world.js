// The match itself, with no drawing and no browser in it: two 5-a-side teams,
// the ball, dribbling, passing, shooting, tackling, goalkeeping, stamina, the
// clock, kick-offs and goal celebrations. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sound, banner)
// without the world knowing about screens or speakers. Nothing here allocates
// after createWorld returns, except the short-lived confetti on a goal.

import { AI, BALL, FORMATION, GOAL, MATCH_SECONDS, CELEBRATION_SECONDS, PITCH, PLAYER } from './config.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_FULLTIME = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_TACKLE = 64;

const GOAL_Y = (GOAL.mouthTop + GOAL.mouthBottom) / 2;
const CONFETTI_MAX = 260;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < FORMATION.length; index += 1) {
      const spot = FORMATION[index];
      players.push({
        team,
        role: spot.role,
        number: index + 1,
        homeX: 0,
        homeY: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        facing: team === 0 ? 0 : Math.PI,
        stamina: PLAYER.staminaMax,
        kickCd: 0,
        tackleCd: 0,
        stumble: 0,
        think: random() * AI.thinkEvery,
        planX: 0,
        planY: 0,
        planShoot: false,
        planPass: false,
        holdTimer: 0,
        controlled: false,
      });
    }
  }

  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, receiver: null, noTrap: 0, wasShot: false };
  const confetti = [];
  const state = {
    players,
    ball,
    confetti,
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS,
    phase: 'play',
    goalTimer: 0,
    goalTeam: 0,
    kickoffTeam: 0,
    crowd: 0,
    controlledIndex: 4,
    demo: false,
  };

  /** Which end a team attacks: home goes right, away goes left. */
  function attackX(team) {
    return team === 0 ? PITCH.right : PITCH.left;
  }
  function ownGoalX(team) {
    return team === 0 ? PITCH.left : PITCH.right;
  }
  function homeSpot(player) {
    const spot = FORMATION[player.number - 1];
    const x = player.team === 0
      ? PITCH.left + spot.x * (PITCH.right - PITCH.left)
      : PITCH.right - spot.x * (PITCH.right - PITCH.left);
    const y = PITCH.top + spot.y * (PITCH.bottom - PITCH.top);
    return { x, y };
  }

  function placeTeams() {
    for (const player of players) {
      const spot = homeSpot(player);
      player.homeX = spot.x;
      player.homeY = spot.y;
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.stamina = PLAYER.staminaMax;
      player.stumble = 0;
      player.kickCd = 0;
      player.tackleCd = 0;
      player.holdTimer = 0;
      player.planShoot = false;
      player.planPass = false;
      player.facing = player.team === 0 ? 0 : Math.PI;
    }
  }

  function kickoff(team) {
    placeTeams();
    ball.x = (PITCH.left + PITCH.right) / 2;
    ball.y = GOAL_Y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.receiver = null;
    ball.noTrap = 0;
    ball.wasShot = false;
    const striker = players.find((p) => p.team === team && p.role === 'FW');
    ball.owner = striker;
    striker.x = ball.x - (team === 0 ? BALL.dribbleGap + 4 : -(BALL.dribbleGap + 4));
    striker.y = ball.y;
    state.kickoffTeam = team;
    state.phase = 'play';
    pickControlled(true);
  }

  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.clock = MATCH_SECONDS;
    state.crowd = 0;
    state.goalTimer = 0;
    confetti.length = 0;
    kickoff(0);
  }

  /** The home outfielder nearest the ball, with hysteresis so control rarely flickers. */
  function pickControlled(force) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (ball.owner !== null && ball.owner.team === 0 && ball.owner.role !== 'GK') {
      best = players.indexOf(ball.owner);
      bestD = 0;
    }
    const current = state.controlledIndex;
    const currentD = dist(players[current].x, players[current].y, ball.x, ball.y);
    if (force || bestD < currentD - 30 || players[current].role === 'GK') {
      players[current].controlled = false;
      state.controlledIndex = best;
      players[best].controlled = true;
    }
  }

  function nearestOpponentTo(x, y, team) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team === team) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return { player: best, distance: bestD };
  }

  /** The best team-mate to pass to: forward, open, and roughly where the carrier faces. */
  function bestPassTarget(carrier) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== carrier.team || mate === carrier) continue;
      const dx = mate.x - carrier.x;
      const dy = mate.y - carrier.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 40) continue;
      const ahead = (dx * Math.cos(carrier.facing) + dy * Math.sin(carrier.facing)) / d;
      const open = nearestOpponentTo(mate.x, mate.y, mate.team).distance;
      const forward = (mate.x - carrier.x) * (carrier.team === 0 ? 1 : -1);
      const score = ahead * 2 + Math.min(open, 160) / 80 + forward / 300 - d / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function kickBall(kicker, tx, ty, speed, rise, receiver) {
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    ball.owner = null;
    ball.receiver = receiver ?? null;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.vz = rise;
    ball.noTrap = 0.22;
    ball.wasShot = speed >= BALL.shootSpeed - 1;
    kicker.kickCd = 0.35;
    kicker.facing = Math.atan2(dy, dx);
  }

  function passBall(carrier, target) {
    const lead = 0.28;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    kickBall(carrier, tx, ty, BALL.passSpeed, 50, target);
    return EVENT_KICK;
  }

  function shootBall(carrier, aimY) {
    const gx = attackX(carrier.team);
    const ty = clamp(aimY, GOAL.mouthTop + 14, GOAL.mouthBottom - 14);
    kickBall(carrier, gx, ty, BALL.shootSpeed, BALL.shootRise, null);
    return EVENT_KICK;
  }

  /** One AI brain for every outfielder the human is not driving. */
  function aiDecide(p) {
    const gx = attackX(p.team);
    const owner = ball.owner;
    const myBall = owner !== null && owner.team === p.team;
    const theirBall = owner !== null && owner.team !== p.team;
    const hx = p.homeX;
    const hy = p.homeY;

    if (p.role === 'GK') {
      const lineX = ownGoalX(p.team) + (p.team === 0 ? 16 : -16);
      let ty = clamp(ball.y, GOAL.mouthTop + 24, GOAL.mouthBottom - 24);
      // A fast ball heading for our goal: dive for where it will cross the line.
      if (ball.owner === null && ball.vx !== 0) {
        const toward = p.team === 0 ? ball.vx < -60 : ball.vx > 60;
        const t = toward ? (lineX - ball.x) / ball.vx : -1;
        if (toward && t > 0 && t < 0.9) ty = clamp(ball.y + ball.vy * t, GOAL.mouthTop + 8, GOAL.mouthBottom - 8);
      }
      p.planX = lineX;
      p.planY = ty;
      p.planShoot = false;
      p.planPass = false;
      return;
    }

    if (owner === p) {
      // I have the ball: shoot in range, pass when pressed, otherwise drive at goal.
      const goalD = dist(p.x, p.y, gx, GOAL_Y);
      const press = nearestOpponentTo(p.x, p.y, p.team);
      if (goalD < AI.shootRange && Math.abs(p.y - GOAL_Y) < 260) {
        p.planShoot = true;
        p.planPass = false;
      } else if (press.distance < AI.passWhenPressed) {
        p.planPass = true;
        p.planShoot = false;
      } else {
        p.planShoot = false;
        p.planPass = false;
      }
      const dodge = press.player;
      let tx = gx;
      let ty = GOAL_Y + (p.y > GOAL_Y ? -70 : 70) * 0.4;
      if (dodge && press.distance < 90) {
        // Veer away from the nearest defender instead of running straight into them.
        ty = p.y + (p.y >= dodge.y ? 60 : -60);
        tx = p.x + (p.team === 0 ? 120 : -120);
      }
      p.planX = tx;
      p.planY = clamp(ty, PITCH.top + 20, PITCH.bottom - 20);
      return;
    }

    if (myBall) {
      // Support the carrier: push up, spread wide, stay goal-side of the ball line.
      const push = p.role === 'FW' ? 0.34 : p.role === 'MF' ? 0.2 : 0.08;
      const dir = p.team === 0 ? 1 : -1;
      p.planX = clamp(hx + (ball.x - hx) * 0.3 + dir * 130 * push * 3, PITCH.left + 20, PITCH.right - 20);
      p.planY = clamp(hy + (ball.y - hy) * 0.35 + (p.number % 2 === 0 ? 46 : -46), PITCH.top + 20, PITCH.bottom - 20);
      p.planShoot = false;
      p.planPass = false;
      return;
    }

    if (theirBall) {
      // Nearest outfielder presses the carrier; the next cuts the passing lane.
      let nearest = null;
      let nearestD = Infinity;
      let second = null;
      let secondD = Infinity;
      for (const mate of players) {
        if (mate.team !== p.team || mate.role === 'GK') continue;
        const d = dist(mate.x, mate.y, owner.x, owner.y);
        if (d < nearestD) {
          second = nearest;
          secondD = nearestD;
          nearest = mate;
          nearestD = d;
        } else if (d < secondD) {
          second = mate;
          secondD = d;
        }
      }
      if (p === nearest) {
        p.planX = owner.x;
        p.planY = owner.y;
      } else if (p === second) {
        const mate = bestPassTarget(owner);
        p.planX = mate ? (owner.x + mate.x) / 2 : (owner.x + p.homeX) / 2;
        p.planY = mate ? (owner.y + mate.y) / 2 : (owner.y + p.homeY) / 2;
      } else {
        const dir = p.team === 0 ? -1 : 1;
        p.planX = clamp(hx + dir * 60 + (ball.x - hx) * 0.25, PITCH.left + 20, PITCH.right - 20);
        p.planY = clamp(hy + (ball.y - hy) * 0.3, PITCH.top + 20, PITCH.bottom - 20);
      }
      p.planShoot = false;
      p.planPass = false;
      return;
    }

    // Loose ball: the nearest of my team chases it, the rest hold shape.
    let nearest = null;
    let nearestD = Infinity;
    for (const mate of players) {
      if (mate.team !== p.team || mate.role === 'GK') continue;
      const d = dist(mate.x, mate.y, ball.x, ball.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = mate;
      }
    }
    if (p === nearest) {
      p.planX = ball.x;
      p.planY = ball.y;
    } else {
      p.planX = clamp(hx + (ball.x - hx) * 0.25, PITCH.left + 20, PITCH.right - 20);
      p.planY = clamp(hy + (ball.y - hy) * 0.3, PITCH.top + 20, PITCH.bottom - 20);
    }
    p.planShoot = false;
    p.planPass = false;
  }

  /** Steer a player toward (tx, ty) at up to maxSpeed. */
  function steer(p, tx, ty, dt, maxSpeed) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 4) return;
    const want = Math.min(maxSpeed, d * 6);
    p.vx += (dx / d) * PLAYER.accel * dt;
    p.vy += (dy / d) * PLAYER.accel * dt;
    const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (speed > want) {
      p.vx = (p.vx / speed) * want;
      p.vy = (p.vy / speed) * want;
    }
    if (speed > 24) p.facing = Math.atan2(p.vy, p.vx);
  }

  function spawnConfetti(x, y, team) {
    const colors = team === 0 ? ['#2f7fe0', '#bfe0ff', '#f2c94c', '#ffffff'] : ['#d93a3a', '#ffd2d2', '#f2c94c', '#ffffff'];
    for (let i = 0; i < 160 && confetti.length < CONFETTI_MAX; i += 1) {
      confetti.push({
        x: x + (random() - 0.5) * 60,
        y: y + (random() - 0.5) * 120,
        vx: (random() - 0.5) * 320,
        vy: -random() * 320 - 60,
        color: colors[(random() * colors.length) | 0],
        life: 1.6 + random() * 1.2,
        size: 4 + random() * 5,
      });
    }
  }

  function goalScored(team) {
    if (team === 0) state.scoreHome += 1;
    else state.scoreAway += 1;
    state.goalTeam = team;
    state.phase = 'goal';
    state.goalTimer = CELEBRATION_SECONDS;
    state.crowd = 1;
    const gx = team === 0 ? PITCH.right : PITCH.left;
    spawnConfetti(gx, GOAL_Y, team);
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return team === 0 ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  /**
   * One fixed step. `input` drives the controlled player ({mx, my, sprint, pass,
   * shoot, passTarget}); with `demo` true the controlled player is AI-driven too,
   * so the title screen and the screenshot scenes play themselves.
   */
  function step(dt, input, demo) {
    let events = 0;
    state.demo = demo;

    // Celebration and full-time: the ball is dead, only confetti and the crowd move.
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      updateParticles(dt);
      state.crowd = Math.max(0, state.crowd - dt * 0.3);
      if (state.goalTimer <= 0) kickoff(state.goalTeam === 0 ? 1 : 0);
      return events;
    }
    if (state.phase === 'over') {
      updateParticles(dt);
      state.crowd = Math.max(0, state.crowd - dt * 0.2);
      return events;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      ball.owner = null;
      return EVENT_FULLTIME | EVENT_WHISTLE;
    }

    pickControlled(false);
    const controlled = players[state.controlledIndex];

    // --- decisions ---
    for (const p of players) {
      p.think -= dt;
      if (p.role === 'GK' && p.holdTimer > 0) continue;
      if (p === controlled && !demo) continue; // the human drives this one
      if (p.think <= 0) {
        aiDecide(p);
        p.think = AI.thinkEvery;
      }
    }

    // --- human control ---
    if (!demo && controlled.role !== 'GK') {
      const mx = input.mx || 0;
      const my = input.my || 0;
      const mag = Math.sqrt(mx * mx + my * my);
      if (mag > 0.01) {
        const sprinting = input.sprint && controlled.stamina > 4 && controlled.stumble <= 0;
        const top = (sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * (ball.owner === controlled ? 0.92 : 1);
        steer(controlled, controlled.x + (mx / mag) * 60, controlled.y + (my / mag) * 60, dt, top);
        if (sprinting) controlled.stamina = Math.max(0, controlled.stamina - PLAYER.sprintDrain * dt);
      }
      if (input.passTarget && ball.owner === controlled) {
        const t = input.passTarget;
        kickBall(controlled, t.x, t.y, BALL.passSpeed, 40, null);
        events |= EVENT_KICK;
      } else if (input.pass && ball.owner === controlled) {
        const target = bestPassTarget(controlled);
        if (target) events |= passBall(controlled, target);
      } else if (input.shoot && ball.owner === controlled) {
        const aim = GOAL_Y + clamp(my, -1, 1) * 55;
        events |= shootBall(controlled, aim);
      }
    }

    // --- AI movement and AI carrier actions ---
    for (const p of players) {
      if (p === controlled && !demo) continue;
      const isGk = p.role === 'GK';
      let top = isGk ? AI.goalkeeperSpeed : AI.maxSpeed;
      if (ball.owner === p) top *= 0.92;
      if (p.stumble > 0) top *= 0.45;
      steer(p, p.planX, p.planY, dt, top);
      if (ball.owner === p) {
        if (p.planShoot) {
          const spread = (random() - 0.5) * 2 * AI.shootSpread;
          events |= shootBall(p, GOAL_Y + spread + (p.y > GOAL_Y ? -30 : 30) * 0.4);
          p.planShoot = false;
        } else if (p.planPass) {
          const target = bestPassTarget(p);
          if (target) events |= passBall(p, target);
          p.planPass = false;
        }
      }
    }

    // --- goalkeeper distribution after a catch ---
    for (const p of players) {
      if (p.role !== 'GK' || p.holdTimer <= 0) continue;
      p.holdTimer -= dt;
      if (p.holdTimer <= 0 && ball.owner === p) {
        const target = bestPassTarget(p);
        if (target) events |= passBall(p, target);
        else kickBall(p, (PITCH.left + PITCH.right) / 2, GOAL_Y, BALL.passSpeed, 60, null);
      }
    }

    // --- integrate players ---
    for (const p of players) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // Gentle drag so players stop instead of sliding forever.
      p.vx *= Math.max(0, 1 - 6 * dt);
      p.vy *= Math.max(0, 1 - 6 * dt);
      if (p.role === 'GK') {
        const lo = ownGoalX(p.team) === PITCH.left ? PITCH.left + 2 : PITCH.right - 92;
        const hi = ownGoalX(p.team) === PITCH.left ? PITCH.left + 92 : PITCH.right - 2;
        p.x = clamp(p.x, lo, hi);
        p.y = clamp(p.y, GOAL.mouthTop - 46, GOAL.mouthBottom + 46);
      } else {
        p.x = clamp(p.x, PITCH.left + 8, PITCH.right - 8);
        p.y = clamp(p.y, PITCH.top + 8, PITCH.bottom - 8);
      }
      if (p.kickCd > 0) p.kickCd -= dt;
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.stumble > 0) p.stumble -= dt;
      if (p.stamina < PLAYER.staminaMax && !(p === controlled && input.sprint)) {
        p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.regen * dt);
      }
    }

    // --- the ball ---
    if (ball.owner !== null) {
      const carrier = ball.owner;
      ball.x = carrier.x + Math.cos(carrier.facing) * BALL.dribbleGap;
      ball.y = carrier.y + Math.sin(carrier.facing) * BALL.dribbleGap;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
    } else {
      const damp = Math.pow(BALL.friction, dt);
      ball.vx *= damp;
      ball.vy *= damp;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if (ball.z > 0 || ball.vz > 0) {
        ball.vz -= BALL.gravity * dt;
        ball.z += ball.vz * dt;
        if (ball.z <= 0) {
          ball.z = 0;
          ball.vz = 0;
        }
      }
      if (ball.noTrap > 0) ball.noTrap -= dt;

      // Goal or wall on the left/right lines.
      const inMouth = ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom;
      const lowEnough = ball.z < GOAL.crossbar;
      if (ball.x - BALL.radius < PITCH.left) {
        if (inMouth && lowEnough && ball.vx < 0) {
          if (Math.abs(ball.y - GOAL.mouthTop) < 9 || Math.abs(ball.y - GOAL.mouthBottom) < 9) {
            ball.x = PITCH.left + BALL.radius;
            ball.vx = Math.abs(ball.vx) * 0.5; // off the post
          } else {
            return goalScored(1) | events;
          }
        } else {
          ball.x = PITCH.left + BALL.radius;
          ball.vx = Math.abs(ball.vx) * 0.55;
        }
      } else if (ball.x + BALL.radius > PITCH.right) {
        if (inMouth && lowEnough && ball.vx > 0) {
          if (Math.abs(ball.y - GOAL.mouthTop) < 9 || Math.abs(ball.y - GOAL.mouthBottom) < 9) {
            ball.x = PITCH.right - BALL.radius;
            ball.vx = -Math.abs(ball.vx) * 0.5;
          } else {
            return goalScored(0) | events;
          }
        } else {
          ball.x = PITCH.right - BALL.radius;
          ball.vx = -Math.abs(ball.vx) * 0.55;
        }
      }
      if (ball.y - BALL.radius < PITCH.top) {
        ball.y = PITCH.top + BALL.radius;
        ball.vy = Math.abs(ball.vy) * 0.55;
      } else if (ball.y + BALL.radius > PITCH.bottom) {
        ball.y = PITCH.bottom - BALL.radius;
        ball.vy = -Math.abs(ball.vy) * 0.55;
      }

      // Traps: the intended receiver traps generously, anyone else needs a slow low ball.
      if (ball.noTrap <= 0) {
        for (const p of players) {
          const reach = ball.receiver === p ? 30 : 20;
          if (p.kickCd > 0 && ball.wasShot) continue;
          const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
          if (speed < BALL.trapSpeed && ball.z < BALL.trapHeight && dist(p.x, p.y, ball.x, ball.y) < reach + BALL.radius) {
            ball.owner = p;
            ball.receiver = null;
            ball.wasShot = false;
            break;
          }
        }
      }

      // Goalkeeper catch: a keeper who gets to a shot holds it, then distributes.
      for (const p of players) {
        if (p.role !== 'GK' || ball.owner !== null) continue;
        const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
        if (ball.z < 30 && dist(p.x, p.y, ball.x, ball.y) < 28 + BALL.radius) {
          if (speed > 480 && ball.wasShot) {
            ball.owner = p;
            ball.receiver = null;
            ball.wasShot = false;
            p.holdTimer = 0.8;
            state.crowd = Math.max(state.crowd, 0.45);
            events |= EVENT_SAVE;
          } else if (speed < BALL.trapSpeed) {
            ball.owner = p;
            ball.receiver = null;
            ball.wasShot = false;
            p.holdTimer = 0.8;
          }
          break;
        }
      }
    }

    // --- tackling: a defender who reaches the carrier knocks the ball loose ---
    if (ball.owner !== null) {
      const carrier = ball.owner;
      for (const p of players) {
        if (p.team === carrier.team || p.tackleCd > 0 || p === carrier) continue;
        if (dist(p.x, p.y, carrier.x, carrier.y) < 24) {
          const away = Math.atan2(carrier.y - p.y, carrier.x - p.x) + (random() - 0.5) * 0.9;
          ball.owner = null;
          ball.receiver = null;
          ball.vx = Math.cos(away) * 300;
          ball.vy = Math.sin(away) * 300;
          ball.vz = 130;
          ball.noTrap = 0.25;
          ball.wasShot = false;
          carrier.stumble = PLAYER.stumble;
          p.tackleCd = PLAYER.tackleCooldown;
          state.crowd = Math.max(state.crowd, 0.3);
          events |= EVENT_TACKLE;
          break;
        }
      }
    }

    updateParticles(dt);
    state.crowd = Math.max(0, state.crowd - dt * 0.12);
    return events;
  }

  function updateParticles(dt) {
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const c = confetti[i];
      c.vy += 420 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt;
      if (c.life <= 0 || c.y > PITCH.bottom + 40) confetti.splice(i, 1);
    }
  }

  reset();
  return { state, reset, kickoff, step };
}
