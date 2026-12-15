export function createRiverAudio() {
  let ctx = null;
  let masterGain = null;
  let riverGain = null;
  let rainGain = null;
  let motorOsc = null;
  let motorGain = null;
  let motorFilter = null;
  let enabled = false;
  let isRain = false;
  let nextBirdTime = 0;

  function makeNoiseBuffer(audioCtx, seconds = 3) {
    const len = audioCtx.sampleRate * seconds;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 3.0;
    }
    return buf;
  }

  function init() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);

    const noiseBuf = makeNoiseBuffer(ctx, 3);

    // 1. Flowing river water ambience
    const riverSrc = ctx.createBufferSource();
    riverSrc.buffer = noiseBuf;
    riverSrc.loop = true;
    const riverFilter = ctx.createBiquadFilter();
    riverFilter.type = 'bandpass';
    riverFilter.frequency.value = 420;
    riverFilter.Q.value = 0.65;
    riverGain = ctx.createGain();
    riverGain.gain.value = 0.24;
    riverSrc.connect(riverFilter);
    riverFilter.connect(riverGain);
    riverGain.connect(masterGain);
    riverSrc.start();

    // 2. Soft rain layer
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1400;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    // 3. Subtle boat motor hum
    motorOsc = ctx.createOscillator();
    motorOsc.type = 'sawtooth';
    motorOsc.frequency.value = 44;
    motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 140;
    motorGain = ctx.createGain();
    motorGain.gain.value = 0.025;
    motorOsc.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(masterGain);
    motorOsc.start();

    nextBirdTime = ctx.currentTime + 2.0;
  }

  function triggerBirdChirp() {
    if (!ctx || !enabled || isRain) return;
    const now = ctx.currentTime;
    const baseFreq = 1900 + Math.random() * 1100;
    const notes = 2 + Math.floor(Math.random() * 2);

    for (let i = 0; i < notes; i++) {
      const t0 = now + i * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.2 + Math.random() * 0.25), t0 + 0.05);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.9, t0 + 0.09);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.022, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);

      osc.connect(g);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.1);
    }
  }

  return {
    toggle() {
      init();
      if (!ctx) return false;
      if (ctx.state === 'suspended') ctx.resume();
      enabled = !enabled;
      masterGain.gain.setTargetAtTime(enabled ? 0.85 : 0.0, ctx.currentTime, 0.12);
      return enabled;
    },
    update(speedAbs, rainActive) {
      isRain = rainActive;
      if (!ctx || !enabled) return;
      const now = ctx.currentTime;
      const speedNorm = Math.min(1, speedAbs / 11.5);

      // Pitch-reactive motor hum
      motorOsc.frequency.setTargetAtTime(40 + speedNorm * 58, now, 0.08);
      motorFilter.frequency.setTargetAtTime(120 + speedNorm * 260, now, 0.08);
      motorGain.gain.setTargetAtTime(0.022 + speedNorm * 0.065, now, 0.08);

      // Rain fade
      rainGain.gain.setTargetAtTime(rainActive ? 0.26 : 0.0, now, 0.35);

      // Occasional distant bird chirps
      if (!rainActive && now >= nextBirdTime) {
        triggerBirdChirp();
        nextBirdTime = now + 3.5 + Math.random() * 5.5;
      }
    },
    playDeliveryChime() {
      init();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        const t0 = now + idx * 0.085;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.48);
      });
    },
  };
}
