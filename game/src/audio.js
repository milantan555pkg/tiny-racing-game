// Synthesised sound: no audio files, everything is made with WebAudio — an engine hum
// whose pitch follows speed, a skid hiss, a lap beep and a finish fanfare. The context is
// created on the first user gesture (browsers require that) and M toggles mute.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return;
    started = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      // Engine: a sawtooth through a low-pass, pitch rising with speed.
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter).connect(engineGain).connect(ctx.destination);
      engine.start();
      // Skid: looped noise through a band-pass, silent until the car slides.
      const len = ctx.sampleRate * 0.5;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(band).connect(skidGain).connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null;
    }
  }

  function beep(freq, when, dur, gainValue) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime + when);
    g.gain.linearRampToValueAtTime(gainValue, ctx.currentTime + when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    ensure,
    toggleMute() {
      muted = !muted;
      if (ctx) ctx.resume?.();
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Called every frame while racing: engine pitch, skid hiss, silence when parked. */
    update(speedKmh, drifting, racing) {
      if (!ctx || muted) return;
      if (ctx.state === 'suspended') ctx.resume?.();
      const target = racing ? 0.045 + Math.min(0.05, speedKmh / 4200) : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engine.frequency.setTargetAtTime(52 + speedKmh * 0.42, ctx.currentTime, 0.08);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, ctx.currentTime, 0.06);
    },
    countBeep(final) {
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.16, 0.12);
    },
    lapBeep() {
      beep(660, 0, 0.12, 0.12);
      beep(990, 0.12, 0.22, 0.12);
    },
    scrape() {
      beep(180, 0, 0.08, 0.05);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.3, 0.12));
    },
  };
}
