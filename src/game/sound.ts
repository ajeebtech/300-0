const KEY = "chase300.sound";
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let on = localStorage.getItem(KEY) !== "0";

export const soundOn = () => on;

export function setSound(value: boolean) {
  on = value;
  localStorage.setItem(KEY, value ? "1" : "0");
}

function audio() {
  if (!on) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(a: AudioContext, type: OscillatorType, from: number, to: number, start: number, length: number, peak: number) {
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(a.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

export function tick(step: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  if (!noise) {
    noise = a.createBuffer(1, Math.floor(a.sampleRate * 0.04), a.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
  }
  const click = a.createBufferSource();
  const band = a.createBiquadFilter();
  const gain = a.createGain();
  click.buffer = noise;
  band.type = "bandpass";
  band.frequency.value = 2600 - step * 60;
  band.Q.value = 3;
  gain.gain.value = 0.5;
  click.connect(band).connect(gain).connect(a.destination);
  click.start(t);
  tone(a, "triangle", 1250 - step * 25, 700 - step * 15, t, 0.05, 0.08);
}

export function land() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  tone(a, "sine", 150, 55, t, 0.28, 0.45);
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(a, "triangle", f, f, t + 0.05 + i * 0.07, 0.6, 0.11));
}
