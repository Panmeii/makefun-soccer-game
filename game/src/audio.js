// Sound, synthesised with WebAudio: no audio files, nothing fetched. The
// context is created on the first user gesture, so browsers never complain.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        context = new Ctor();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') void context.resume();
    return context;
  }

  function tone(freqStart, freqEnd, seconds, type, gainValue, when = 0) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + seconds);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, gainValue, filterFreq, when = 0) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const t0 = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0);
    source.stop(t0 + seconds);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** A boot to the ball: low thump, pitch by how hard it was hit. */
    kick(hard) {
      tone(hard ? 150 : 120, 45, 0.12, 'sine', hard ? 0.5 : 0.3);
      noise(0.06, 0.12, 900);
    },
    /** The crowd roars: a swell of filtered noise, twice over. */
    cheer() {
      noise(1.4, 0.28, 1100);
      noise(1.1, 0.18, 1800, 0.12);
      noise(0.9, 0.12, 700, 0.25);
    },
    /** A save: a short gasp from the crowd. */
    ooh() {
      noise(0.5, 0.16, 900);
    },
    /** The referee's whistle: two blasts, or one long one. */
    whistle(long) {
      tone(2350, 2250, long ? 0.9 : 0.22, 'square', 0.12);
      tone(2470, 2370, long ? 0.9 : 0.22, 'square', 0.07);
      if (!long) {
        tone(2350, 2250, 0.22, 'square', 0.12, 0.3);
        tone(2470, 2370, 0.22, 'square', 0.07, 0.3);
      }
    },
    click() {
      tone(660, 520, 0.07, 'triangle', 0.15);
    },
  };
}
