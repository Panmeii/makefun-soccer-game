// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. The pitch is striped grass with marked areas, the
// players are readable kits with numbers, the ball reads at speed with a shadow
// that stays on the ground while a shot rises. Text that holds a number is
// rebuilt only when the number changes, so a frame allocates nothing.

import { AWAY, FIELD, FONT, GOAL, HOME, MATCH_SECONDS, PALETTE, PITCH, PLAYER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 780, top: 150, line: 34, bottom: 78 };
const CROWD_RING = 26;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const clockLabel = cachedLabel('');
  const scoreLabel = cachedLabel('');
  const finalLabel = cachedLabel('');
  const bestLabel = cachedLabel('Best win: +');

  // The crowd is fixed per page load: dots around the pitch that jump when they cheer.
  const crowd = [];
  {
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) | 0;
      return ((seed >>> 0) / 4294967296);
    };
    const colors = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
    for (let x = PITCH.left - 52; x <= PITCH.right + 52; x += 15) {
      for (const y of [PITCH.top - CROWD_RING - 8, PITCH.bottom + CROWD_RING + 8]) {
        if (rnd() < 0.82) crowd.push({ x: x + rnd() * 8, y: y + rnd() * 10, color: colors[(rnd() * colors.length) | 0], phase: rnd() * 6.28, size: 3.4 + rnd() * 2.2 });
      }
    }
    for (let y = PITCH.top - 30; y <= PITCH.bottom + 30; y += 15) {
      for (const x of [PITCH.left - CROWD_RING - 40, PITCH.right + CROWD_RING + 40]) {
        if (rnd() < 0.82) crowd.push({ x: x + rnd() * 10, y: y + rnd() * 8, color: colors[(rnd() * colors.length) | 0], phase: rnd() * 6.28, size: 3.4 + rnd() * 2.2 });
      }
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 10;
    const stripeW = (PITCH.right - PITCH.left) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    // Boundary, halfway line, centre circle and spot.
    context.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    context.beginPath();
    context.moveTo((PITCH.left + PITCH.right) / 2, PITCH.top);
    context.lineTo((PITCH.left + PITCH.right) / 2, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), 190, 150, 340);
      context.strokeRect(Math.min(x0, x0 + dir * 62), 270, 62, 180);
      context.beginPath();
      context.arc(x0 + dir * 108, 360, 5, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(x0 + dir * 150, 360, 62, side === 0 ? -Math.PI / 3.1 : Math.PI - Math.PI / 3.1, side === 0 ? Math.PI / 3.1 : Math.PI + Math.PI / 3.1);
      context.stroke();
      // Corner arcs.
      for (const cy of [PITCH.top, PITCH.bottom]) {
        context.beginPath();
        context.arc(x0, cy, 18, side === 0 ? (cy === PITCH.top ? 0 : -Math.PI / 2) : (cy === PITCH.top ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.top ? Math.PI / 2 : 0) : (cy === PITCH.top ? Math.PI : Math.PI * 1.5));
        context.stroke();
      }
    }
    drawGoal(0);
    drawGoal(1);
  }

  function drawGoal(side) {
    const x0 = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? -1 : 1;
    const gx = x0 + dir * GOAL.depth;
    // Net.
    context.fillStyle = 'rgba(255,255,255,0.10)';
    context.fillRect(Math.min(x0, gx), GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
    context.strokeStyle = PALETTE.goalNet;
    context.lineWidth = 1;
    for (let x = Math.min(x0, gx); x <= Math.max(x0, gx); x += 7) {
      context.beginPath();
      context.moveTo(x, GOAL.mouthTop);
      context.lineTo(x, GOAL.mouthBottom);
      context.stroke();
    }
    for (let y = GOAL.mouthTop; y <= GOAL.mouthBottom; y += 7) {
      context.beginPath();
      context.moveTo(Math.min(x0, gx), y);
      context.lineTo(Math.max(x0, gx), y);
      context.stroke();
    }
    // Posts and crossbar.
    context.strokeStyle = PALETTE.goalPost;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(gx, GOAL.mouthTop);
    context.lineTo(x0, GOAL.mouthTop);
    context.lineTo(x0, GOAL.mouthBottom);
    context.lineTo(gx, GOAL.mouthBottom);
    context.stroke();
  }

  function drawCrowd(state, now) {
    const cheer = state.crowd;
    for (const fan of crowd) {
      const jump = cheer > 0.05 ? Math.abs(Math.sin(now / 130 + fan.phase)) * cheer * 9 : 0;
      context.fillStyle = fan.color;
      context.beginPath();
      context.arc(fan.x, fan.y - jump, fan.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPlayers(state) {
    const ball = state.ball;
    for (const p of state.players) {
      const team = p.team === 0 ? HOME : AWAY;
      const isGk = p.role === 'GK';
      // Shadow.
      context.fillStyle = PALETTE.shadow;
      context.beginPath();
      context.ellipse(p.x + 2, p.y + PLAYER.radius * 0.8, PLAYER.radius, PLAYER.radius * 0.45, 0, 0, Math.PI * 2);
      context.fill();
      // Controlled-player ring.
      if (p.controlled && state.phase === 'play') {
        context.strokeStyle = 'rgba(255,255,255,0.9)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
        context.stroke();
      }
      // Kit: circle body, trim ring, number.
      context.fillStyle = isGk ? '#f2c94c' : team.jersey;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = isGk ? '#8a6d1a' : team.trim;
      context.lineWidth = 2;
      context.stroke();
      // Facing tick.
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(p.x + Math.cos(p.facing) * (PLAYER.radius + 2), p.y + Math.sin(p.facing) * (PLAYER.radius + 2));
      context.stroke();
      text(String(p.number), p.x, p.y + 5, 13, '#ffffff', 'center');
      // Stamina bar under the controlled player.
      if (p.controlled && state.phase === 'play') {
        const w = 40;
        const x = p.x - w / 2;
        const y = p.y + PLAYER.radius + 8;
        context.fillStyle = 'rgba(0,0,0,0.45)';
        context.fillRect(x, y, w, 5);
        context.fillStyle = p.stamina > 30 ? '#7be07b' : '#e8b04b';
        context.fillRect(x, y, (w * p.stamina) / 100, 5);
      }
    }
    // The ball: its shadow stays on the grass, the ball itself rises with z.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x + 2, ball.y + 7, 10 - Math.min(4, ball.z * 0.06), 4.5, 0, 0, Math.PI * 2);
    context.fill();
    const by = ball.y - ball.z;
    const scale = 1 + ball.z / 260;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, by, 9 * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#20242a';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#20242a';
    context.beginPath();
    context.arc(ball.x - 2.5, by - 1.5, 2.2, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x + 3.5, by + 2.5, 1.8, 0, Math.PI * 2);
    context.fill();
    // Confetti.
    for (const c of state.confetti) {
      context.fillStyle = c.color;
      context.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.7);
    }
  }

  function clockText(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    const m = Math.floor(s / 60);
    const rest = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }

  function drawScoreboard(state) {
    const w = 460;
    const h = 64;
    const x = (FIELD.width - w) / 2;
    const y = 6;
    context.fillStyle = 'rgba(8,20,13,0.82)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    context.textBaseline = 'alphabetic';
    text(HOME.short, x + 18, y + 30, 20, '#9cc2ff', 'left');
    text(AWAY.short, x + w - 18, y + 30, 20, '#ff9c9c', 'right');
    text(scoreLabel(`${state.scoreHome}  :  ${state.scoreAway}`), FIELD.width / 2, y + 34, 30, PALETTE.text, 'center');
    text(clockLabel(clockText(state.clock)), FIELD.width / 2, y + 56, 16, PALETTE.muted, 'center');
    text('M mute', FIELD.width - 14, 26, 14, PALETTE.muted, 'right');
    text('P pause', FIELD.width - 14, 46, 14, PALETTE.muted, 'right');
  }

  function drawGoalBanner(state) {
    const team = state.goalTeam === 0 ? HOME : AWAY;
    const alpha = Math.min(1, state.goalTimer);
    context.save();
    context.globalAlpha = Math.max(0, Math.min(1, alpha * 1.4));
    context.fillStyle = 'rgba(8,20,13,0.72)';
    context.fillRect(0, 300, FIELD.width, 120);
    text('GOAL!', FIELD.width / 2, 368, 64, PALETTE.gold, 'center');
    text(`${team.name}  ${state.scoreHome} - ${state.scoreAway}`, FIELD.width / 2, 402, 24, PALETTE.text, 'center');
    context.restore();
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(13,26,19,0.94)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, accent || PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.gold, 'center');
  }

  /** Paint one frame: crowd, pitch, players, HUD, then a panel for the screen the game is on. */
  function draw(state, screen, best, now) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawCrowd(state, now);
    drawPitch();
    drawPlayers(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'You are Azure FC. Beat Crimson Rovers in 2 minutes.',
        'Move with WASD or arrows. Shift sprints (watch stamina).',
        'Space / J passes to a team-mate. K / X shoots.',
        'Click the pitch to pass there. Tackle by running into the carrier.',
        'Most goals when the clock hits 00:00 wins the cup.',
      ];
      if (best > 0) lines.push(`Best win so far: +${best}`);
      drawPanel('POCKET CUP', lines, 'Press Enter or click to kick off', PALETTE.gold);
      return;
    }
    drawScoreboard(state);
    if (state.phase === 'goal') drawGoalBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is stopped. The crowd waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const won = state.scoreHome > state.scoreAway;
      const drawn = state.scoreHome === state.scoreAway;
      const result = won ? 'YOU WIN!' : drawn ? 'DRAW' : 'FULL TIME — YOU LOSE';
      const lines = [
        `${HOME.name}  ${state.scoreHome}  –  ${state.scoreAway}  ${AWAY.name}`,
        won ? 'The cup is yours. The crowd is still singing.' : drawn ? 'Honours even. Run it back for the win.' : 'Crimson take this one. Run it back.',
        best > 0 ? bestLabel(best) : 'Win by any margin to set a best result.',
      ];
      drawPanel(result, lines, 'Press Enter or click to play again', won ? PALETTE.gold : PALETTE.text);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, clockText };
}
