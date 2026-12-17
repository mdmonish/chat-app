// Tiny ringtones made with the Web Audio API (no sound files needed)
let ctx = null;
let timer = null;

const beep = (freqs, ms) => {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    const gain = ctx.createGain();
    gain.gain.value = 0.08;
    gain.connect(ctx.destination);
    freqs.forEach(f => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(gain);
      o.start();
      o.stop(ctx.currentTime + ms / 1000);
    });
  } catch (e) {
    /* audio not allowed yet */
  }
};

export const startRinging = kind => {
  stopRinging();
  const play = () => {
    if (kind === "incoming") {
      beep([880, 1320], 350);
      setTimeout(() => beep([880, 1320], 350), 500);
      if (navigator.vibrate) navigator.vibrate([400, 200, 400]);
    } else {
      beep([440, 480], 1200); // ring-back tone while calling
    }
  };
  play();
  timer = setInterval(play, kind === "incoming" ? 2500 : 4000);
};

export const stopRinging = () => {
  clearInterval(timer);
  timer = null;
  if (navigator.vibrate) navigator.vibrate(0);
};

export const playEndTone = () => beep([480, 620], 250);
