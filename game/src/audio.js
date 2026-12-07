// WebAudio bleeps, no assets: a kick thump, a bounce tick, a whistle and a
// goal cheer made of filtered noise. Silent until the first user gesture.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    const c = ensure();
    if (!c || muted) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    kick(power = 0.5) { tone(150 + power * 60, 0.12, 'sine', 0.5, 60); noise(0.06, 0.2, 900); },
    bounce() { tone(220, 0.06, 'triangle', 0.12, 140); },
    steal() { noise(0.08, 0.16, 1600); },
    whistle(long = false) {
      tone(2300, long ? 0.7 : 0.18, 'square', 0.12);
      if (long) setTimeout(() => tone(2300, 0.5, 'square', 0.12), 180);
    },
    goal() {
      tone(523, 0.16, 'triangle', 0.25);
      setTimeout(() => tone(659, 0.16, 'triangle', 0.25), 140);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.3), 280);
      noise(1.4, 0.22, 1100);
    },
  };
}
