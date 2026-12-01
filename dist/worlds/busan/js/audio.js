/* 모든 소리는 Web Audio 합성음이다. 음원 파일·녹음 없음. */
let ctx = null, master = null, limiter = null, ambGain = null;
let on = true;

export function audioInit(enabled) {
  on = enabled;
  try {
    // 'balanced': 지연을 조금 더 두는 대신 소리가 끊기거나 지지직거리는 것을 줄인다
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'balanced' });
    if (ctx.state === 'suspended') ctx.resume();
    if (!master) {
      master = ctx.createGain();
      master.gain.value = on ? 1 : 0;
      // 맨 끝의 리미터: 소리가 겹쳐 커져도 찌그러지지(클리핑) 않게 막는다
      limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20;
      limiter.attack.value = 0.002; limiter.release.value = 0.12;
      master.connect(limiter); limiter.connect(ctx.destination);
      startAmbient();
    }
  } catch (e) { ctx = null; }
}
/** 음악 모듈이 같은 출력으로 소리를 내도록 내어 준다 (아직 준비 전이면 ctx 가 null) */
/* 탭을 떠나거나 창을 내리면 모든 소리를 멈추고, 돌아오면 다시 켠다 (2026-12-01).
   Web Audio 는 탭이 가려져도 계속 울리므로, 직접 멈추지 않으면 사이트를 떠난 뒤에도 소리가 난다 */
function pauseForHidden() { if (!ctx) return; if (document.hidden) { if (ctx.state === 'running') ctx.suspend(); } else if (ctx.state === 'suspended') ctx.resume(); }
document.addEventListener('visibilitychange', pauseForHidden);
window.addEventListener('pagehide', () => { if (ctx && ctx.state === 'running') ctx.suspend(); });
window.addEventListener('pageshow', pauseForHidden);
export function audioNodes() { return { ctx, master }; }
export function audioSet(enabled) {
  on = enabled;
  if (ctx && ctx.state === 'suspended') ctx.resume();
  if (master) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05);
}

function startAmbient() {
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; d[i] = last * 6; }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 520;
  ambGain = ctx.createGain();
  ambGain.gain.value = 0.04;
  src.connect(lp); lp.connect(ambGain); ambGain.connect(master);
  src.start();
}

function tone(freq, start, dur, { type = 'sine', vol = 0.14, to = null, attack = 0.01 } = {}) {
  if (!ctx || !on) return;
  const t0 = ctx.currentTime + start;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(start, dur, { vol = 0.12, freq = 1200, q = 0.8 } = {}) {
  if (!ctx || !on) return;
  const t0 = ctx.currentTime + start;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(bp); bp.connect(g); g.connect(master);
  src.start(t0);
}

const PENTA = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568, 1760];

export const sfx = {
  /** 탑돌이 등불이 하나씩 켜질 때 (i: 0~11, 점점 높아진다) */
  chime(i) { const f = PENTA[i % PENTA.length]; tone(f, 0, 0.7, { type: 'sine', vol: 0.16 }); tone(f * 2, 0, 0.4, { vol: 0.05 }); },
  lap() { [0, 2, 4, 7].forEach((n, i) => tone(PENTA[n], i * 0.11, 0.6, { type: 'triangle', vol: 0.16 })); tone(PENTA[7] * 2, 0.44, 1.1, { vol: 0.08 }); },
  fanfare() { [0, 2, 4, 5, 7, 9].forEach((n, i) => tone(PENTA[n], i * 0.1, 0.5, { type: 'triangle', vol: 0.15 })); },
  /** 전차 종 */
  ding() { tone(1568, 0, 0.5, { vol: 0.12 }); tone(1568, 0.22, 0.7, { vol: 0.12 }); },
  gull() { tone(1500, 0, 0.16, { type: 'sawtooth', vol: 0.035, to: 950 }); tone(1650, 0.2, 0.2, { type: 'sawtooth', vol: 0.035, to: 900 }); },
  pop() { noise(0, 0.5, { vol: 0.22, freq: 300, q: 0.5 }); noise(0.05, 0.9, { vol: 0.07, freq: 3200, q: 0.6 }); },
  tick() { tone(880, 0, 0.06, { type: 'square', vol: 0.04 }); },
  open() { tone(523, 0, 0.12, { vol: 0.08 }); tone(784, 0.07, 0.16, { vol: 0.08 }); },
  honk() { tone(370, 0, 0.18, { type: 'square', vol: 0.04 }); tone(466, 0, 0.18, { type: 'square', vol: 0.03 }); },
  nom() { [0, 0.16, 0.32].forEach((t) => noise(t, 0.09, { vol: 0.12, freq: 700, q: 2 })); },
  shutter() { noise(0, 0.07, { vol: 0.25, freq: 2600, q: 1 }); noise(0.09, 0.05, { vol: 0.2, freq: 1800, q: 1 }); },
  stamp() { noise(0, 0.12, { vol: 0.3, freq: 180, q: 0.7 }); tone(660, 0.1, 0.25, { type: 'triangle', vol: 0.12 }); tone(990, 0.2, 0.4, { type: 'triangle', vol: 0.1 }); },
  jump() { tone(420, 0, 0.18, { type: 'sine', vol: 0.08, to: 760 }); },
  wish() { [4, 6, 8, 10].forEach((n, i) => tone(PENTA[n], i * 0.14, 0.9, { vol: 0.09 })); },
  step() { noise(0, 0.04, { vol: 0.025, freq: 500, q: 1 }); },
};
