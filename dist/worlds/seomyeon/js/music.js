import * as THREE from 'three';
import { input } from './input.js?v=973b7733e829';
import { audioNodes } from './audio.js?v=973b7733e829';
import { save, persist, MAX } from './store.js?v=973b7733e829';
import { INSTRUMENTS, instOf, R } from './data.js?v=973b7733e829';
import { add, mat, clamp } from './util.js?v=973b7733e829';
import * as SMP from './samples.js?v=973b7733e829';

/*
 * 광장의 음악
 *  - 배경음: 처음 한 번 짧은 곡(약 9초)을 미리 만들어 두고, 그것을 일정한 크기로 이어서 반복한다.
 *    위치나 상황에 따라 크기를 바꾸지 않는다(끊김·지지직의 원인이었다). 위쪽 메뉴에서 끌 수 있다.
 *  - 악기: 실제 녹음 소리(FluidR3_GM, CC BY 3.0)를 쓴다. 받기 전이나 못 받으면 합성음으로 대신한다.
 *    음역 안의 모든 반음이 열려 있고, 시스템이 대신 연주하지 않는다.
 *    초보자: 트래커 배열(두 옥타브 반, 왼손 아래 두 줄 · 오른손 위 두 줄), [ ] 조, - = 옥타브, Space 페달.
 *    숙련자: 같은 배열 위에 이소모픽 배열, 5도 전조, 음계, 페달(Space·Tab), 주법(\), 방향키 표현, ` 명령줄.
 */
const BPM = 104, STEP = 60 / BPM / 2, STEPS = 8, LOOK = 0.3;
const BED_VOL = 0.26;            // 배경음 크기 (늘 같다)
const SCALE5 = [60, 62, 64, 67, 69];
/* 트래커 배열: 아랫줄 흰 건반(Z…/) + 그 윗줄 검은 건반(S D G H J L ;), 윗줄 흰 건반(Q…P) + 숫자 줄 검은 건반 */
const TRACK_LO = { KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11, Comma: 12, KeyL: 13, Period: 14, Semicolon: 15, Slash: 16 };
const TRACK_HI = { KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23, KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28 };
const TRACK = { ...TRACK_LO, ...TRACK_HI };
const TRACK_SPAN = 28;
/** 녹음 소리를 쓸 때 악기별 크기 맞춤 */
const SMP_GAIN = { piano: 1, epiano: 0.9, organ: 0.5, synth: 0.42, pad: 0.55, aguitar: 1, eguitar: 0.8, bass: 1, violin: 0.8, cello: 0.85, gayageum: 1, flute: 0.8, daegeum: 0.9, trumpet: 0.7, sax: 0.7, marimba: 1, musicbox: 0.85 };
/** 누르고 있는 동안 이어지는 악기: 녹음 소리의 가운데를 되풀이해 길게 끈다 */
const SMP_HOLD = new Set(['organ', 'pad', 'synth', 'violin', 'cello', 'flute', 'daegeum', 'trumpet', 'sax']);
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const NOTE = ['도', '도♯', '레', '레♯', '미', '파', '파♯', '솔', '솔♯', '라', '라♯', '시'];
const pcName = (m) => NOTE[((m % 12) + 12) % 12];
const PAD_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
const ISO_ROWS = [
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'],
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
  ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'],
];
const ISO_COL = 2, ISO_ROW = 5;
const ISO_POS = {};
ISO_ROWS.forEach((row, r) => row.forEach((code, c) => { ISO_POS[code] = [r, c]; }));
const keyLabel = (code) => code.replace('Key', '').replace('Digit', '').replace('Semicolon', ';').replace('Quote', "'").replace('Minus', '-').replace('Equal', '=').replace('Comma', ',').replace('Period', '.').replace('Slash', '/');

export const SCALES = [
  { id: 'chromatic', name: '반음 전부', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  { id: 'major', name: '장조', steps: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'minor', name: '단조', steps: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'majpent', name: '장조 펜타토닉', steps: [0, 2, 4, 7, 9] },
  { id: 'minpent', name: '단조 펜타토닉', steps: [0, 3, 5, 7, 10] },
  { id: 'blues', name: '블루스', steps: [0, 3, 5, 6, 7, 10] },
  { id: 'dorian', name: '도리안', steps: [0, 2, 3, 5, 7, 9, 10] },
];
const scaleOf = (id) => SCALES.find((s) => s.id === id) || SCALES[0];

/** 악기마다의 심층 기능: Tab(두 번째 페달)과 \(주법 바꾸기) */
const DEEP = {
  piano: { tab: '소프트 페달', tabDo: 'soft' }, epiano: { tab: '소프트 페달', tabDo: 'soft' },
  organ: { tab: '소리 줄이기', tabDo: 'soft', sw: ['느린 떨림', '빠른 떨림'] },
  synth: { tab: '어둡게', tabDo: 'soft' }, pad: { tab: '어둡게', tabDo: 'soft' },
  aguitar: { tab: '줄 막기(팜 뮤트)', tabDo: 'mute' }, eguitar: { tab: '줄 막기(팜 뮤트)', tabDo: 'mute' }, bass: { tab: '줄 막기(팜 뮤트)', tabDo: 'mute' },
  gayageum: { tab: '줄 누르기(짧게)', tabDo: 'mute' },
  violin: { tab: '약음기', tabDo: 'soft', sw: ['활(아르코)', '뜯기(피치카토)'] }, cello: { tab: '약음기', tabDo: 'soft', sw: ['활(아르코)', '뜯기(피치카토)'] },
  flute: { tab: '숨소리 크게', tabDo: 'breath' }, daegeum: { tab: '청 울림 크게', tabDo: 'breath' },
  trumpet: { tab: '약음기', tabDo: 'soft' }, sax: { tab: '숨소리 크게', tabDo: 'breath' },
  marimba: { tab: '부드러운 채', tabDo: 'soft' }, musicbox: { tab: '작게', tabDo: 'soft' },
  drums: { tab: '살살 치기', tabDo: 'soft' }, janggu: { tab: '살살 치기', tabDo: 'soft' },
};

const preset = (inst, notes, drums) => ({ inst, notes: notes.map((r) => [...r].map(Number)), drums: drums.map((r) => [...r].map(Number)) });
const NPC_LOOPS = [
  preset('aguitar', ['10000010', '00100000', '00001000', '01000100', '00010001'], ['10001000', '00000000', '00100010']),
  preset('piano', ['10010000', '00000100', '01000010', '00100000', '00001001'], ['00000000', '00001000', '10101010']),
  preset('epiano', ['10100000', '00000000', '00010100', '00001010', '01000001'], ['10010010', '00001000', '01010101']),
];

export function buildMusic(scene, stages, hooks) {
  const M = { level: 0, bedLevel: 0, phase: 0, eq: new Float32Array(12), open: false, lastPlay: -99, recording: false, take: null, artic: '', articT: 0 };
  const K = save.mk;
  const D = { mode: null, layout: 'tracker', root: 0, scale: 'chromatic', bend: 2, rev: 24, bright: 80, vol: 90, vib: 45 };
  for (const k in D) if (K[k] === undefined) K[k] = D[k];
  if (K.layout === 'piano') K.layout = 'tracker';            // 예전 배열 설정은 트래커 배열로 옮긴다
  if (save.bgm === undefined) save.bgm = true;
  let inst = instOf(save.profile.inst);
  let octave = 0;
  let listener = { x: 0, z: 0 };
  let fakeClock = 0, nextTime = 0, stepIdx = 0;
  const pending = [];
  const sources = [];
  let A = null;
  const ksCache = new Map();
  const liveVoices = new Set();
  const pedal = { sustain: false, tab: false, sw: 0, shiftVib: false, bendKey: 0 };

  /* ---------- 오디오 길 ----------
   * 내 연주: 소리 → 좌우 → 내 버스 → 밝기 필터 → 세기 → 소리 고르기 → (원음 + 공간 울림) → 출력
   * 배경음:  스피커 버스(거리로 크기 조절) → 출력 (+ 울림 조금)                                   */
  function makeIR(ctx, sec) {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec), buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, n = Math.random() * 2 - 1;
        lp += (n - lp) * (0.18 + 0.7 * (1 - t));             // 뒤로 갈수록 어두워지는 잔향
        d[i] = lp * Math.pow(1 - t, 2.4) * Math.min(1, i / (sr * 0.006));
      }
    }
    return buf;
  }
  function nodes() {
    const { ctx, master } = audioNodes();
    if (!ctx) return null;
    if (!A) {
      const live = ctx.createGain(); live.gain.value = 1.0;
      const exprF = ctx.createBiquadFilter(); exprF.type = 'lowpass'; exprF.Q.value = 0.5;
      const exprG = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.22;
      const vol = ctx.createGain();
      const conv = ctx.createConvolver(); conv.buffer = makeIR(ctx, 2.6);
      const wet = ctx.createGain();
      live.connect(exprF); exprF.connect(exprG); exprG.connect(comp); comp.connect(vol);
      vol.connect(master); vol.connect(conv); conv.connect(wet); wet.connect(master);
      const bed = ctx.createGain(); bed.gain.value = save.bgm ? BED_VOL : 0;
      const bedSend = ctx.createGain(); bedSend.gain.value = 0.12;
      bed.connect(master); bed.connect(bedSend); bedSend.connect(conv);
      const recBus = ctx.createGain(); recBus.gain.value = 0.85;          // 광장에 남겨 둔 연주 (자리마다 거리로 크기를 정한다)
      const recSend = ctx.createGain(); recSend.gain.value = 0.3;
      recBus.connect(master); recBus.connect(recSend); recSend.connect(conv);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0;
      lfo.connect(lfoG); lfo.start();
      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const shaper = new Float32Array(512);
      for (let i = 0; i < 512; i++) shaper[i] = Math.tanh((i / 255.5 - 1) * 5);
      A = { ctx, live, bed, recBus, exprF, exprG, vol, wet, lfo, lfoG, noiseBuf, shaper };
      applyTone();
      SMP.preload(ctx, SMP.GM[inst.id], inst.lo || 40, inst.hi || 84);
      if (inst.id === 'trumpet') SMP.preload(ctx, SMP.GM.mutedTrumpet, inst.lo, inst.hi);
      if (!SMP.GM[inst.id]) prewarm(inst.id);
      startBed();
    }
    return A;
  }

  /* ---------- 배경음: 한 번 만들어 두고 이어서 반복 ---------- */
  let bedSrc = null, bedT0 = 0;
  async function startBed() {
    const N = A;
    const need = NPC_LOOPS.map((l) => Promise.all(SCALE5.map((m) => SMP.load(N.ctx, SMP.GM[l.inst], m))));
    await Promise.race([Promise.all(need), new Promise((r) => setTimeout(r, 6000))]);      // 6초 안에 못 받으면 합성음으로
    const sr = N.ctx.sampleRate, cyc = STEP * STEPS * 4, tail = 2.5;
    const off = new OfflineAudioContext(2, Math.ceil((cyc + tail) * sr), sr);
    const out = off.createGain(); out.connect(off.destination);
    for (let rep = 0; rep < 4; rep++) for (let st = 0; st < STEPS; st++) {
      const t = (rep * STEPS + st) * STEP;
      for (const loop of NPC_LOOPS) {
        loop.notes.forEach((row, k) => { if (row[st]) trigger(loop.inst, SCALE5[k], t, 0.6, out, off, 0.5); });
        loop.drums.forEach((row, d) => { if (row[st]) hitPad('drums', [0, 1, 4][d], t, 0.45, off, out); });
      }
    }
    const rendered = await off.startRendering();
    // 끝에 남은 울림을 앞에 겹쳐서 이음매 없이 반복되게 한다
    const len = Math.floor(cyc * sr), buf = N.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const a = rendered.getChannelData(ch), b = buf.getChannelData(ch);
      b.set(a.subarray(0, len));
      for (let i = len; i < a.length; i++) b[i - len] += a[i];
    }
    bedSrc = N.ctx.createBufferSource();
    bedSrc.buffer = buf; bedSrc.loop = true; bedSrc.connect(N.bed);
    bedT0 = N.ctx.currentTime + 0.1;
    bedSrc.start(bedT0);
    nextTime = bedT0; stepIdx = 0; pending.length = 0;      // 화면 반응(박자 조명)을 배경음에 맞춘다
  }
  /** 배경음 켜고 끄기 */
  M.setBgm = (on) => {
    save.bgm = on; persist();
    if (A) A.bed.gain.setTargetAtTime(on ? BED_VOL : 0, A.ctx.currentTime, 0.15);
  };

  /* ---------- 녹음 소리로 내는 음 (없으면 null → 합성음) ---------- */
  function sampleName(id, o) {
    if ((id === 'violin' || id === 'cello') && pedal.sw === 1) return SMP.GM.pizz;
    if (id === 'trumpet' && o.soft) return SMP.GM.mutedTrumpet;
    return SMP.GM[id];
  }
  function sampleVoice(id, m, t, vel, ctx, out, o = {}) {
    const gm = sampleName(id, o);
    const buf = SMP.get(gm, m);
    if (!buf) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hold = SMP_HOLD.has(id) && gm !== SMP.GM.pizz && buf.duration > 1.2;
    if (hold) { src.loop = true; src.loopStart = buf.duration * 0.45; src.loopEnd = buf.duration * 0.88; }
    vel *= o.soft ? 0.6 : 1;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = (o.mute ? 900 : 2400 + vel * 16000) * (o.soft ? 0.55 : 1);      // 여리게 치면 조금 어둡게
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.connect(f); f.connect(g);
    if (pan) { pan.pan.value = ['piano', 'epiano', 'marimba', 'musicbox', 'organ', 'gayageum'].includes(id) ? clamp((m - 62) / 44, -0.5, 0.5) : 0; g.connect(pan); pan.connect(out); } else g.connect(out);
    const level = (SMP_GAIN[id] || 0.9) * vel;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), t + 0.004);
    let natural = 0;
    if (o.mute) { g.gain.setTargetAtTime(0.0001, t + 0.06, 0.07); natural = 0.45; }
    else if (!hold) natural = buf.duration;
    src.start(t);
    const rel = hold ? 0.16 : 0.32;
    let ended = false;
    const voice = {
      m, m0: m, detunes: src.detune ? [{ p: src.detune, base: 0 }] : [], live: false,
      stop(at) {
        if (ended) return; ended = true;
        const s = Math.max(at, t + 0.02);
        g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0.0001, s, rel / 3);
        try { src.stop(s + rel * 2); } catch (e) { /* 이미 멈춤 */ }
        setTimeout(() => detach(voice), Math.max(0, (s - (ctx.currentTime || 0) + rel * 2 + 0.1) * 1000));
      },
      glide(m2, at, sec = 0.045) {           // 레가토: 소리를 끊지 않고 높이만 옮긴다
        src.playbackRate.cancelScheduledValues(at);
        src.playbackRate.setTargetAtTime(hz(m2) / hz(voice.m0), at, sec);
        voice.m = m2;
      },
    };
    if (natural) {
      try { src.stop(t + natural + 0.05); } catch (e) { /* 무시 */ }
      setTimeout(() => detach(voice), Math.max(0, (t - (ctx.currentTime || 0) + natural + 0.2) * 1000));
    }
    return voice;
  }
  /** 숙련자 설정(울림·밝기·음량)을 소리에 반영 */
  function applyTone() {
    if (!A) return;
    const t = A.ctx.currentTime;
    A.wet.gain.setTargetAtTime((K.rev / 100) * 0.85, t, 0.05);
    A.vol.gain.setTargetAtTime((K.vol / 100) * 1.1, t, 0.05);
    A.toneBright = 1500 * Math.pow(12, K.bright / 100);      // 표현 패드 밝기의 상한
  }

  /* ---------- 줄을 뜯는 소리 (카플러스-스트롱). 미리 만들어 두어 처음 누를 때 멈칫하지 않게 한다 ---------- */
  function pluckBuf(ctx, key, freq, sec, bright, damp) {
    if (ksCache.has(key)) return ksCache.get(key);
    const sr = ctx.sampleRate, N = Math.max(2, Math.round(sr / freq)), len = Math.floor(sr * sec);
    const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), line = new Float32Array(N);
    let p = 0;
    for (let i = 0; i < N; i++) { p += bright * ((Math.random() * 2 - 1) - p); line[i] = p; }
    let idx = 0, peak = 0;
    for (let i = 0; i < len; i++) {
      const cur = line[idx], nx = line[(idx + 1) % N];
      line[idx] = damp * 0.5 * (cur + nx);
      d[i] = cur; if (Math.abs(cur) > peak) peak = Math.abs(cur);
      idx = (idx + 1) % N;
    }
    const k = peak > 0 ? 0.9 / peak : 1;
    for (let i = 0; i < len; i++) d[i] *= k * Math.min(1, (len - i) / (sr * 0.05));
    if (ksCache.size > 160) ksCache.delete(ksCache.keys().next().value);
    ksCache.set(key, buf);
    return buf;
  }
  const PLUCK = {
    aguitar: (m) => [clamp(3.0 - (m - 40) * 0.045, 1.0, 3.0), 0.55, 0.9972],
    eguitar: (m) => [clamp(3.0 - (m - 40) * 0.045, 1.0, 3.0), 0.7, 0.9985],
    bass: () => [2.6, 0.25, 0.9972],
    gayageum: (m) => [clamp(3.0 - (m - 40) * 0.045, 1.0, 3.0), 0.9, 0.9962],
    pizz: () => [0.8, 0.85, 0.993],
  };
  function pluckFor(ctx, kind, m) { const [sec, br, dp] = PLUCK[kind](m); return pluckBuf(ctx, kind + m, hz(m), sec, br, dp); }
  let warmQ = [];
  function prewarm(id, list) {
    const kind = PLUCK[id] ? id : (id === 'violin' || id === 'cello') ? 'pizz' : null;
    if (!kind || !A) return;
    const i0 = instOf(id === 'pizz' ? 'violin' : id);
    const notes = list || Array.from({ length: (i0.hi || 76) - (i0.lo || 40) + 1 }, (_, i) => (i0.lo || 40) + i);
    warmQ = warmQ.concat(notes.map((m) => [kind, m]));
  }
  setInterval(() => { if (!A) return; for (let n = 0; n < 2 && warmQ.length; n++) { const [k, m] = warmQ.shift(); pluckFor(A.ctx, k, m); } }, 60);

  /* ---------- 악기 소리 ---------- */
  function startNote(id, m, t, vel, ctx, out, o = {}) {
    const N = nodes();
    const f = hz(m);
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = ['piano', 'epiano', 'marimba', 'musicbox', 'organ', 'gayageum'].includes(id) ? clamp((m - 62) / 40, -0.55, 0.55) : (Math.random() - 0.5) * 0.2;
      g.connect(pan); pan.connect(out);
    } else g.connect(out);
    const srcs = [], freqs = [], detunes = [];
    const osc = (type, freq, gain, dest = g, det = 0) => {
      const ox = ctx.createOscillator(); ox.type = type; ox.frequency.value = freq; ox.detune.value = det;
      let dd = dest; if (gain != null) { const og = ctx.createGain(); og.gain.value = gain; og.connect(dest); dd = og; }
      ox.connect(dd); ox.start(t); srcs.push(ox); freqs.push({ p: ox.frequency, f: freq }); detunes.push({ p: ox.detune, base: det });
      return ox;
    };
    const filt = (type, freq, q = 0.7, dest = g, gainDb = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q; if (gainDb) b.gain.value = gainDb; b.connect(dest); return b; };
    const lp = (freq, q = 0.7) => filt('lowpass', freq, q);
    const vib = (target, depth, rate = 5.5, delay = 0.25) => { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(depth, t + delay + 0.25); l.connect(lg); lg.connect(target); l.start(t); srcs.push(l); };
    const noise = (dest, gain, sec) => { const n = ctx.createBufferSource(); n.buffer = N.noiseBuf; n.loop = true; const ng = ctx.createGain(); ng.gain.value = gain; if (sec) { ng.gain.setValueAtTime(gain, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + sec); } n.connect(ng); ng.connect(dest); n.start(t); if (sec) n.stop(t + sec + 0.02); else srcs.push(n); };
    let rel = 0.12, natural = 0;
    const soft = o.soft ? 0.62 : 1;
    vel *= soft;
    const hold = (attack, level) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * vel), t + attack); };
    const decay = (peak, sec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * vel), t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + sec); natural = sec; };
    const plucked = (kind, gain, color) => {
      const s = ctx.createBufferSource();
      s.buffer = pluckFor(ctx, kind, m);
      if (s.detune) detunes.push({ p: s.detune, base: 0 });
      let dest = g;
      if (o.mute) dest = filt('lowpass', 900, 0.7);
      if (color) dest = color(dest);
      s.connect(dest);
      const sec = o.mute ? 0.32 : s.buffer.duration;
      g.gain.setValueAtTime(gain * vel, t);
      if (o.mute) g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
      s.start(t); srcs.push(s);
      natural = sec; rel = o.mute ? 0.06 : 0.5;
      return s;
    };

    switch (id) {
      case 'piano': {
        // 두 줄을 살짝 다르게 맞춘 현 + 배음 + 해머 소리 + 몸통 울림
        const sec = clamp(4.2 - (m - 36) * 0.045, 1.1, 4.2);
        const bright = (o.soft ? 0.55 : 1) * Math.min(9000, f * 9);
        const F = lp(bright, 0.6);
        F.frequency.setValueAtTime(bright, t); F.frequency.exponentialRampToValueAtTime(Math.max(420, f * 1.8), t + sec * 0.55);
        osc('triangle', f, 0.42, F, -1.5); osc('triangle', f, 0.42, F, 1.8);
        osc('sine', f * 2.002, 0.2, F); osc('sine', f * 3.006, 0.09, F); osc('sine', f * 4.012, 0.05, F); osc('sine', f / 2, m < 55 ? 0.12 : 0.04, F);
        noise(filt('bandpass', Math.min(6000, f * 5), 1.2), 0.22, 0.035);
        decay(0.44, sec); rel = 0.28; break;
      }
      case 'epiano': {
        const car = osc('sine', f), mod = ctx.createOscillator(), mg = ctx.createGain();
        mod.frequency.value = f; mg.gain.setValueAtTime(f * (o.soft ? 0.8 : 1.8), t); mg.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.7);
        mod.connect(mg); mg.connect(car.frequency); mod.start(t); srcs.push(mod); detunes.push({ p: mod.detune, base: 0 });
        osc('sine', f, 0.25, g, 6); osc('sine', f * 4, 0.04);
        const trem = ctx.createOscillator(), tg = ctx.createGain(); trem.frequency.value = 4.8; tg.gain.value = 0.12; trem.connect(tg); tg.connect(g.gain); trem.start(t); srcs.push(trem);
        decay(0.36, 2.4); rel = 0.24; break;
      }
      case 'organ': {
        const fast = pedal.sw === 1;
        [[1, 0.3], [2, 0.2], [3, 0.12], [4, 0.09], [6, 0.05], [8, 0.03], [0.5, 0.16]].forEach(([k, a]) => { const ox = osc('sine', f * k, a); vib(ox.frequency, f * k * (fast ? 0.007 : 0.003), fast ? 6.8 : 0.8, 0); });
        noise(filt('bandpass', 2500, 2), 0.04, 0.03);
        hold(0.012, 0.42); rel = 0.07; break;
      }
      case 'synth': {
        const F = lp(380, 5);
        F.frequency.setValueAtTime(380, t); F.frequency.exponentialRampToValueAtTime(o.soft ? 1600 : 4200, t + 0.04); F.frequency.exponentialRampToValueAtTime(o.soft ? 900 : 1700, t + 0.4);
        osc('sawtooth', f, 0.4, F, -9); osc('sawtooth', f, 0.4, F, 9); osc('sawtooth', f, 0.3, F, 0); osc('square', f / 2, 0.2, F);
        hold(0.008, 0.18); rel = 0.18; break;
      }
      case 'pad': {
        const F = lp(Math.min(o.soft ? 1200 : 2600, f * 5), 0.5);
        [-14, -5, 5, 14].forEach((dt) => osc('sawtooth', f, 0.26, F, dt));
        osc('sine', f * 2, 0.1, F); osc('triangle', f / 2, 0.12, F);
        hold(0.6, 0.15); rel = 1.2; break;
      }
      case 'aguitar': plucked('aguitar', 0.55, (d) => { const b = filt('peaking', 110, 1.2, d, 6); return filt('peaking', 2600, 1, b, 3); }); break;
      case 'eguitar': {
        plucked('eguitar', 0.22, (d) => { const F = filt('lowpass', 3600, 0.9, d); const ws = ctx.createWaveShaper(); ws.curve = N.shaper; ws.connect(F); const pre = ctx.createGain(); pre.gain.value = 0.9; pre.connect(ws); return pre; });
        break;
      }
      case 'bass': plucked('bass', 0.65, (d) => filt('peaking', 90, 1, d, 5)); break;
      case 'gayageum': {
        const s = plucked('gayageum', 0.5, (d) => filt('peaking', 700, 1.5, d, 4));
        s.playbackRate.setValueAtTime(1.018, t); s.playbackRate.linearRampToValueAtTime(1, t + 0.09); vib(s.playbackRate, 0.007, 5.2, 0.2);
        break;
      }
      case 'violin': case 'cello': {
        if (pedal.sw === 1) { plucked('pizz', 0.6, (d) => filt('peaking', id === 'cello' ? 300 : 900, 1.2, d, 6)); break; }
        // 활 소리: 살짝 어긋난 톱니파 셋 + 몸통 공명(포먼트) + 활 긁는 소리
        const body = id === 'cello' ? [250, 700, 1800] : [500, 1300, 3000];
        const top = filt('lowpass', Math.min(o.soft ? 2600 : 7000, f * 6), 0.8);
        const p3 = filt('peaking', body[2], 1.6, top, 4), p2 = filt('peaking', body[1], 1.4, p3, 5), p1 = filt('peaking', body[0], 1.2, p2, 5);
        const hp = filt('highpass', id === 'cello' ? 70 : 180, 0.7, p1);
        [-7, 0, 6].forEach((dt) => { const ox = osc('sawtooth', f, 0.34, hp, dt); vib(ox.frequency, f * 0.006, 5.6); });
        noise(filt('bandpass', Math.min(5000, f * 4), 2, p1), 0.03);
        hold(id === 'cello' ? 0.14 : 0.1, o.soft ? 0.16 : 0.24); rel = 0.2; break;
      }
      case 'flute': case 'daegeum': {
        const ox = osc('sine', f, 0.55); osc('sine', f * 2, id === 'daegeum' ? 0.18 : 0.08); osc('sine', f * 3, 0.03); vib(ox.frequency, f * 0.005, 5);
        const bp = filt('bandpass', f * 2, 1.4);
        noise(bp, (id === 'daegeum' ? 0.2 : 0.09) * (o.breath ? 2.4 : 1));
        if (id === 'daegeum') { const bz = filt('bandpass', Math.min(5000, f * 3), 3); osc('square', f, o.breath ? 0.3 : 0.14, bz); }
        hold(0.07, 0.32); rel = 0.14; break;
      }
      case 'trumpet': {
        const F = o.soft ? filt('bandpass', 1400, 3) : lp(f * 2, 2);
        if (!o.soft) { F.frequency.setValueAtTime(f * 2, t); F.frequency.exponentialRampToValueAtTime(Math.min(8000, f * 7), t + 0.06); F.frequency.exponentialRampToValueAtTime(Math.min(6000, f * 4.5), t + 0.3); }
        const a = osc('sawtooth', f, 0.7, F, -4), b = osc('sawtooth', f, 0.3, F, 5); vib(a.frequency, f * 0.004, 5.4, 0.4); vib(b.frequency, f * 0.004, 5.4, 0.4);
        hold(0.03, o.soft ? 0.34 : 0.22); rel = 0.1; break;
      }
      case 'sax': {
        const F = lp(3200, 0.7), bp = filt('bandpass', 1150, 0.9, F);
        const a = osc('square', f, 0.45, bp), b = osc('sawtooth', f, 0.5, bp, 6); vib(a.frequency, f * 0.006, 5.2, 0.3); vib(b.frequency, f * 0.006, 5.2, 0.3);
        noise(bp, o.breath ? 0.14 : 0.05);
        hold(0.045, 0.46); rel = 0.12; break;
      }
      case 'marimba': {
        osc('sine', f, 0.8); osc('sine', f * 4, 0.1);
        if (!o.soft) noise(filt('bandpass', f * 6, 2), 0.15, 0.02);
        const bar = filt('peaking', f, 6, g, 6); osc('sine', f * 10, 0.02, bar);
        decay(0.5, clamp(1.4 - (m - 45) * 0.014, 0.4, 1.4)); rel = 0.35; break;
      }
      default: {
        osc('sine', f * 2, 0.7); osc('sine', f * 2 * 3.01, 0.12); osc('sine', f * 2 * 5.4, 0.05);
        decay(0.3, 2.2); rel = 0.7;
      }
    }
    let ended = false;
    const voice = {
      m, m0: m, detunes, live: false,
      stop(at) {
        if (ended) return; ended = true;
        const s = Math.max(at, t + 0.02);
        g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0.0001, s, rel / 3);
        for (const ox of srcs) { try { ox.stop(s + rel * 1.6 + 0.05); } catch (e) { /* 이미 멈춤 */ } }
        setTimeout(() => detach(voice), (s - ctx.currentTime + rel * 1.6 + 0.1) * 1000);
      },
      glide(m2, at, sec = 0.045) {
        const ratio = hz(m2) / hz(voice.m0);
        for (const q of freqs) { q.p.cancelScheduledValues(at); q.p.setTargetAtTime(q.f * ratio, at, sec); }
        voice.m = m2;
      },
    };
    if (natural) {
      for (const ox of srcs) { try { ox.stop(t + natural + 0.1); } catch (e) { /* 무시 */ } }
      setTimeout(() => detach(voice), (t - ctx.currentTime + natural + 0.2) * 1000);
    }
    return voice;
  }

  /* ---------- 벤드와 비브라토 (내 연주에만) ---------- */
  let bendCents = 0;
  function attach(v) {
    const N = nodes();
    if (!N || !v) return;
    v.live = true;
    for (const d of v.detunes) { d.p.value = d.base + bendCents; try { N.lfoG.connect(d.p); } catch (e) { /* 무시 */ } }
    liveVoices.add(v);
    if (liveVoices.size > 28) { const old = liveVoices.values().next().value; old.stop(N.ctx.currentTime); }   // 동시에 너무 많이 울리지 않게
  }
  function detach(v) {
    if (!v.live) return;
    v.live = false;
    liveVoices.delete(v);
    if (A) for (const d of v.detunes) { try { A.lfoG.disconnect(d.p); } catch (e) { /* 이미 끊김 */ } }
  }
  function setBend(c) {
    if (Math.abs(c - bendCents) < 0.5) return;
    bendCents = c;
    if (!A) return;
    const now = A.ctx.currentTime;
    for (const v of liveVoices) for (const d of v.detunes) d.p.setTargetAtTime(d.base + c, now, 0.02);
  }

  /* ---------- 타악 ---------- */
  function hitPad(id, i, t, vel, ctx, out) {
    const N = nodes();
    const g = ctx.createGain(); g.connect(out);
    const tone = (f0, f1, sec, gain, type = 'sine') => { const ox = ctx.createOscillator(), og = ctx.createGain(); ox.type = type; ox.frequency.setValueAtTime(f0, t); if (f1) ox.frequency.exponentialRampToValueAtTime(f1, t + sec * 0.6); og.gain.setValueAtTime(gain * vel, t); og.gain.exponentialRampToValueAtTime(0.0001, t + sec); ox.connect(og); og.connect(g); ox.start(t); ox.stop(t + sec + 0.02); };
    const nz = (type, freq, sec, gain, q = 0.8, at = t) => { const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = N.noiseBuf; n.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; ng.gain.setValueAtTime(gain * vel, at); ng.gain.exponentialRampToValueAtTime(0.0001, at + sec); n.connect(f); f.connect(ng); ng.connect(g); n.start(at); n.stop(at + sec + 0.02); };
    if (id === 'janggu') {
      const kung = () => { tone(110, 62, 0.45, 0.75); nz('lowpass', 300, 0.08, 0.3); };
      const deok = (at = t, v = 1) => { nz('bandpass', 1900, 0.09, 0.5 * v, 1.2, at); const ox = ctx.createOscillator(), og = ctx.createGain(); ox.frequency.value = 430; og.gain.setValueAtTime(0.25 * v * vel, at); og.gain.exponentialRampToValueAtTime(0.0001, at + 0.07); ox.connect(og); og.connect(g); ox.start(at); ox.stop(at + 0.09); };
      if (i === 0) { kung(); deok(); } else if (i === 1) kung(); else if (i === 2) deok();
      else if (i === 3) { deok(t, 0.45); deok(t + 0.075, 1); }
      else { let at = t, gap = 0.11, v = 0.9; for (let k = 0; k < 6; k++) { deok(at, v); at += gap; gap *= 0.8; v *= 0.82; } }
      return;
    }
    switch (i) {
      case 0: tone(150, 42, 0.34, 0.95); nz('lowpass', 900, 0.02, 0.25); break;
      case 1: nz('bandpass', 1800, 0.18, 0.55); tone(190, 150, 0.11, 0.32); nz('highpass', 5000, 0.12, 0.12); break;
      case 2: tone(820, null, 0.04, 0.35, 'square'); nz('highpass', 3000, 0.03, 0.2); break;
      case 3: for (const d of [0, 0.012, 0.026]) nz('bandpass', 1300, 0.09, 0.4, 1.5, t + d); break;
      case 4: nz('highpass', 7500, 0.045, 0.3); break;
      case 5: nz('highpass', 6500, 0.38, 0.26); break;
      case 6: tone(260, 180, 0.3, 0.6); break;
      case 7: tone(180, 120, 0.34, 0.65); break;
      case 8: tone(120, 80, 0.42, 0.7); break;
      case 9: nz('highpass', 4000, 1.4, 0.3); nz('bandpass', 9000, 1.0, 0.2, 2); break;
      case 10: nz('bandpass', 6500, 0.55, 0.18, 3); tone(3200, null, 0.25, 0.05, 'square'); break;
      default: tone(820, null, 0.16, 0.25, 'square'); tone(545, null, 0.16, 0.25, 'square');
    }
  }
  function trigger(instId, code, t, vel, out, ctx, sec, o) {
    if (code >= 1000) { hitPad(instId, code - 1000, t, vel * (o && o.soft ? 0.55 : 1), ctx, out); return null; }
    const v = sampleVoice(instId, code, t, vel, ctx, out, o) || startNote(instId, code, t, vel, ctx, out, o);
    if (sec != null) v.stop(t + sec);
    return v;
  }
  function bump(code, amt, isKick) {
    const bar = code >= 1000 ? [0, 5, 7, 6, 11, 10, 4, 3, 2, 9, 10, 8][(code - 1000) % 12] : clamp(Math.floor((code - 34) / 5.5), 0, 11);
    M.eq[bar] = Math.max(M.eq[bar], 0.35 + amt * 0.65);
    if (isKick) M.level = Math.max(M.level, 0.45 + amt * 0.55);
  }

  /* ---------- 박자 표시(배경음과 같은 박자)와 남겨 둔 연주 ----------
   * 배경음 소리는 미리 만든 음원이 낸다. 여기서는 화면 반응용 박자만 세고, 남겨 둔 연주만 소리를 낸다. */
  const fall = (x, z, range) => Math.pow(clamp(1 - Math.hypot(x - listener.x, z - listener.z) / range, 0, 1), 1.4);
  let bedGain = 0;
  function pump() {
    const n = nodes();
    const now = n ? n.ctx.currentTime : fakeClock;
    if (nextTime < now - 0.5 || nextTime > now + 1) {
      // 배경음 박자에 다시 맞춘다
      if (bedSrc && n) { const k = Math.ceil((now - bedT0) / STEP); nextTime = bedT0 + k * STEP; stepIdx = ((k % STEPS) + STEPS) % STEPS; }
      else nextTime = now + 0.05;
      pending.length = 0;
      for (const s of sources) if (s.kind === 'rec') s.cycle = null;
    }
    bedGain = bedSrc && save.bgm ? BED_VOL : 0;
    while (nextTime < now + LOOK) {
      const ev = { t: nextTime, hits: [], step: stepIdx };
      if (n && M.open && loopOn && mode() === 'loop') {            // 캐주얼: 내가 찍어 둔 칸이 광장 박자에 맞춰 되풀이된다
        loopRows().forEach((row, k) => { if (loopGrid()[k][stepIdx]) { trigger(row.inst, row.code, nextTime, 0.78, n.live, n.ctx, row.code >= 1000 ? undefined : STEP * 1.7); ev.hits.push([row.code, 0.9, row.kick]); ev.mine = true; } });
      }
      if (bedGain > 0) {
        for (const s of sources) {
          if (s.kind !== 'npc') continue;
          s.loop.notes.forEach((row, k) => { if (row[stepIdx]) ev.hits.push([SCALE5[k], bedGain, false]); });
          s.loop.drums.forEach((row, d) => { if (row[stepIdx]) ev.hits.push([1000 + [0, 1, 4][d], bedGain, d === 0]); });
        }
      }
      pending.push(ev);
      stepIdx = (stepIdx + 1) % STEPS;
      nextTime += STEP;
    }
    for (const s of sources) {
      if (s.kind !== 'rec') continue;
      s.gain = 0.04 + 0.96 * fall(s.x, s.z, 36);
      if (s.cycle == null) { s.cycle = now + 0.1; s.ptr = 0; }
      for (let guard = 0; guard < 600; guard++) {
        if (s.ptr >= s.rec.ev.length) { s.cycle += s.rec.len; s.ptr = 0; if (s.cycle > now + LOOK) break; continue; }
        const [et, code, dur, kit] = s.rec.ev[s.ptr], at = s.cycle + et;
        if (at > now + LOOK) break;
        s.ptr++;
        if (at < now - 0.05) continue;
        if (n && s.gain > 0.05) trigger(kit ? 'drums' : s.rec.inst, code, at, s.gain * 0.85, n.recBus, n.ctx, dur);
        pending.push({ t: at, hits: [[code, s.gain, code === 1000]] });
      }
    }
    pending.sort((a, b) => a.t - b.t);
  }
  setInterval(pump, 30);

  /* ---------- 모드와 음 고르기 ----------
   * 누른 그대로 난다. 음을 음계에 맞춰 고치거나 박자를 맞춰 주는 보정은 어디에도 없다.
   *  캐주얼   : 큰 악기 그림. 마우스·손가락으로 누르거나 가운뎃줄 자판(A S D F…)으로 친다. 띠를 밀어 음역을 넘긴다.
   *  스탠더드 : 피아노 모양 그대로의 자판(흰 건반 줄 + 그 윗줄 검은 건반), 두 손 구역, 두 옥타브 반.
   *  프로     : 자판 네 줄 = 네 옥타브(한 줄에 도레미파솔라시도, Shift = 반음 위). 기타·바이올린류는 자판 네 줄 = 악기의 네 줄.
   * 줄 악기와 타악기는 캐주얼과 프로 두 가지다(스탠더드의 피아노 모양 자판이 그 악기에 맞지 않는다). */
  const FRET_TUNE = { aguitar: [40, 45, 50, 55], eguitar: [40, 45, 50, 55], bass: [28, 33, 38, 43], violin: [55, 62, 69, 76], cello: [36, 43, 50, 57] };
  /* 연주 창의 세 가지
   *  loop   (화면 이름 '캐주얼')        : 칸을 눌러 두면 광장 박자에 맞춰 되풀이된다. 자판은 그대로 걷기에 쓴다. 처음 열면 이것이다.
   *  casual (화면 이름 '건반 치기')     : 건반 두 옥타브를 눌러 직접 친다.
   *  pro    (화면 이름 '자판 보고 치기'): 자판 네 줄이 악기가 된다.                                                     */
  const MODE_NAME = { loop: '캐주얼', casual: '건반 치기', pro: '자판 보고 치기' };
  const isPads = () => inst.ui === 'pads';
  const modesFor = () => input.touch ? ['loop', 'casual'] : ['loop', 'casual', 'pro'];
  const mode = () => (K.mode === 'casual' || (!input.touch && K.mode === 'pro') ? K.mode : 'loop');
  window.addEventListener('world-input-change', () => { if (M.open) { allOff(); renderDock(); } });
  const easy = () => mode() === 'casual';
  const layout = () => { const m = mode(); return m === 'loop' ? 'loop' : m === 'casual' ? 'cas' : m === 'std' ? 'piano' : FRET_TUNE[inst.id] ? 'fret' : 'rows'; };
  const oct = { r: 0 };                        // 음역(옥타브)
  const mom = { r: 0 };                        // 누르고 있는 동안만 옮기는 음역 (' 위, . 아래)
  const pc = (m) => ((m % 12) + 12) % 12;
  const rootShift = () => ((K.root + 5) % 12) - 5;               // 조 옮김 (-5 ~ +6 반음)
  const playable = (m) => m >= inst.lo && m <= inst.hi;
  const inScale = (m) => scaleOf(K.scale).steps.includes(pc(m - K.root));
  /** 스탠더드: 맨 아래 왼쪽(Z) 건반 = 도. 악기 음역에 맞춰 옥타브를 고른다 */
  const trackBase = () => Math.max(Math.floor(inst.lo / 12) * 12, Math.floor((inst.base || 60) / 12) * 12 - 12);
  /** 캐주얼: 건반 두 옥타브(도레미파솔라시도 + 도레미파솔라시도)만. 자판은 A S D F G H J K = 아랫쪽 도레미파솔라시도뿐이고,
   *  윗쪽 옥타브와 검은 건반은 마우스·손가락으로 누른다. 음역을 옮기는 기능은 없다 */
  const CAS = { KeyA: 0, KeyS: 2, KeyD: 4, KeyF: 5, KeyG: 7, KeyH: 9, KeyJ: 11, KeyK: 12, KeyW: 14, KeyE: 16, KeyR: 17, KeyT: 19, KeyY: 21, KeyU: 23, KeyI: 24, KeyQ: 12 };
  const CAS_CODE = {};
  for (const [c, k] of Object.entries(CAS)) if (!(k in CAS_CODE)) CAS_CODE[k] = c;
  const cBase = () => Math.floor((inst.base || 60) / 12) * 12;
  /** 두 옥타브를 어디에 둘지: 악기 음역 안에서 칠 수 있는 건반이 가장 많고, 그 악기의 가운데 음역에 가까운 자리 */
  function casStart() {
    let best = cBase(), score = -1;
    for (let s = Math.floor(inst.lo / 12) * 12; s <= inst.hi; s += 12) {
      let n = 0;
      for (let m = s; m <= s + 24; m++) if (playable(m)) n++;
      const sc = n * 100 - Math.abs(s - cBase());
      if (sc > score) { score = sc; best = s; }
    }
    return best;
  }
  /** 프로: 자판 한 줄 = 한 옥타브의 도레미파솔라시도. Z 줄이 가장 낮고 A, Q, 숫자 줄로 한 옥타브씩 올라간다 */
  const MAJ = [0, 2, 4, 5, 7, 9, 11, 12];
  const rowBase = () => Math.floor(inst.lo / 12) * 12;
  function octLim() {
    const m = mode();
    if (m === 'pro') {                           // 올렸다 내렸다 한 번이면 된다: 기본 자리와 한 옥타브 위, 두 자리뿐
      const top = FRET_TUNE[inst.id] ? FRET_TUNE[inst.id][3] + 7 : rowBase() + 48;
      return [0, inst.hi > top ? 1 : 0];
    }
    if (m === 'casual') return [0, 0];
    return [-3, 3];
  }
  function noteOf(code) {
    const L = layout(), sh = rootShift(), o = 12 * (oct.r + mom.r);
    if (L === 'cas') return code in CAS ? casStart() + CAS[code] : null;
    if (L === 'piano') {
      if (code in TRACK_LO && TRACK_LO[code] < 12) return trackBase() + TRACK_LO[code] + o + sh;
      if (code in TRACK_HI) return trackBase() + TRACK_HI[code] + o + sh;
      return null;
    }
    const p = ISO_POS[code];
    if (!p || p[1] > 7) return null;
    if (L === 'fret') return FRET_TUNE[inst.id][p[0]] + p[1] + o + sh;      // 한 줄에 여덟 칸(개방현 + 일곱 프렛)
    return rowBase() + 12 * p[0] + MAJ[p[1]] + o + sh + (pedal.sharp ? 1 : 0);
  }
  /* 타악: 손가락 패드. 왼손(QWER/ASDF/ZXCV)과 오른손(UIOP/JKL;/M,./)에 같은 패드를 두어 두 손으로 번갈아 칠 수 있다 */
  const PADGRID = { drums: [6, 7, 9, 10, 4, 5, 8, 11, 0, 1, 2, 3] };
  const PADMAP = { drums: {}, janggu: { KeyG: 0, KeyH: 0, KeyF: 1, KeyD: 1, KeyJ: 2, KeyK: 3, KeyL: 4 } };
  [['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyZ', 'KeyX', 'KeyC', 'KeyV'],
    ['KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'KeyM', 'Comma', 'Period', 'Slash']].forEach((hand) => hand.forEach((c, i) => { PADMAP.drums[c] = PADGRID.drums[i]; }));
  /** 악기 그림에서 패드가 놓이는 자리 [가로%, 세로%, 크기%] */
  const KIT = {
    drums: [[50, 70, 13], [35, 70, 11], [36, 34, 7.5], [89, 82, 7.5], [20, 68, 9.5], [9, 42, 9], [45, 25, 9], [56, 25, 9], [66, 66, 10.5], [25, 24, 10.5], [77, 28, 11.5], [88, 52, 7.5]],
    janggu: [[50, 50, 15], [23, 50, 19], [76, 32, 12], [89, 62, 10.5], [72, 74, 10.5]],
  };

  /* ---------- 주법 표시 (소리는 건드리지 않고 이름만 띄운다) ---------- */
  const hist = [];
  function articulate(src, now) {
    hist.push({ t: now, src });
    while (hist.length && now - hist[0].t > 1) hist.shift();
    if (hist.filter((h) => h.src === src).length >= 6) setArtic(isPads() ? '롤' : '트레몰로');
  }
  function setArtic(label) { M.artic = label; M.articT = 1.4; }

  /* ---------- 직접 연주 ---------- */
  const held = new Map();
  let mono = null;
  const sustained = new Set();
  const expr = { y: 0.65 };                   // 세기 (← → 또는 마우스 휠)
  const voiceOpts = () => { const dd = DEEP[inst.id] || {}; return pedal.tab ? { [dd.tabDo || 'soft']: true } : {}; };

  /** velIn: MIDI 건반처럼 누른 세기가 들어오는 장치는 그 값을 그대로 쓴다 */
  function noteOn(src, m, ts, velIn) {
    const N = nodes();
    if (held.has(src)) return;
    const t0 = ts || performance.now();
    if (m < 1000 && !playable(m)) return;
    articulate(src, t0 / 1000);
    const vel = velIn != null ? velIn : (0.5 + expr.y * 0.65) * (pedal.accent ? 1.4 : 1);
    let v = null;
    const at = N ? N.ctx.currentTime + 0.002 : 0;
    if (inst.mono && m < 1000 && mono && N && pedal.sw !== 1) {
      mono.v.glide(m, at); mono.stack.push(src); v = mono.v; setArtic('레가토');
    } else if (N) {
      v = trigger(inst.id, m, at, vel, N.live, N.ctx, undefined, voiceOpts());
      if (v) { attach(v); if (inst.mono && pedal.sw !== 1) mono = { v, stack: [src] }; }
    }
    held.set(src, { m, v, t0 });
    bump(m, 1, m === 1000);
    M.lastPlay = fakeClock;
    if (M.recording) { M.recBuf.push([+((t0 - M.recT0) / 1000).toFixed(3), m, 0.3, src]); if (M.recBuf.length >= MAX.recEvents) stopRec(); }
    hooks.onHit();
    paint(src, m, true);
  }
  function noteOff(src, ts) {
    const h = held.get(src);
    if (!h) return;
    held.delete(src);
    const N = nodes();
    const dur = Math.max(0.05, ((ts || performance.now()) - h.t0) / 1000);
    if (M.recording && h.m < 1000) for (let i = M.recBuf.length - 1; i >= 0; i--) if (M.recBuf[i][3] === src) { M.recBuf[i][2] = +dur.toFixed(3); break; }
    paint(src, h.m, false);
    if (!N || !h.v) return;
    if (inst.mono && mono && mono.v === h.v) {
      mono.stack = mono.stack.filter((s) => s !== src);
      if (mono.stack.length) { const back = held.get(mono.stack[mono.stack.length - 1]); if (back) mono.v.glide(back.m, N.ctx.currentTime); return; }
      if (pedal.sustain) { sustained.add(mono.v); mono = null; return; }
      mono.v.stop(N.ctx.currentTime + 0.01); mono = null;
      return;
    }
    if (pedal.sustain) { sustained.add(h.v); return; }
    h.v.stop(N.ctx.currentTime + 0.01);
  }
  function releaseSustain() { const N = nodes(); if (N) for (const v of sustained) v.stop(N.ctx.currentTime + 0.01); sustained.clear(); }
  function allOff() { for (const src of [...held.keys()]) noteOff(src); releaseSustain(); mono = null; }

  /* ---------- 녹음 ---------- */
  let recTimer = null;
  function startRec() { M.recording = true; M.recBuf = []; M.recT0 = performance.now(); M.take = null; recTimer = setTimeout(stopRec, MAX.recSec * 1000); renderDock(); }
  function stopRec() {
    if (!M.recording) return;
    clearTimeout(recTimer);
    M.recording = false;
    allOff();
    const ev = M.recBuf.sort((a, b) => a[0] - b[0]).map((e) => e.slice(0, 3));
    if (ev.length) {
      const first = ev[0][0];
      ev.forEach((e) => { e[0] = +(e[0] - first).toFixed(3); });
      const end = Math.max(...ev.map((e) => e[0] + (e[1] >= 1000 ? 0.2 : Math.min(e[2], 1.2))));
      M.take = { inst: inst.id, len: +Math.max(1, Math.ceil(end / STEP) * STEP).toFixed(3), ev };
    }
    renderDock();
  }
  function placeTake() {
    if (!M.take) return say('먼저 녹음해 주세요');
    if (save.recs.length >= MAX.recs) { hooks.toast(`남길 수 있는 연주는 ${MAX.recs}곳까지입니다. 하나를 거두고 다시 남겨 주세요`); return; }
    const p = hooks.playerPos();
    const rec = { id: 'r' + Date.now(), ...M.take, x: +p.x.toFixed(2), z: +p.z.toFixed(2) };
    save.recs.push(rec);
    if (!persist()) { save.recs.pop(); hooks.toast('저장 공간이 가득 찼습니다'); return; }
    addSource('rec', rec);
    M.take = null;
    hooks.onPlace(rec);
    renderDock();
  }
  function removeRec(id) {
    const i = sources.findIndex((s) => s.id === id);
    if (i >= 0) { scene.remove(sources[i].marker.g); sources.splice(i, 1); }
    save.recs = save.recs.filter((r) => r.id !== id);
    persist();
    renderDock();
  }

  /* ---------- 광장에 놓인 연주 자리 표시 ---------- */
  const noteTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '52px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 32, 34);
    return new THREE.CanvasTexture(c);
  })();
  function makeMarker(x, z, col) {
    const g = new THREE.Group();
    g.position.set(x, R.y, z);
    const ringM = new THREE.MeshLambertMaterial({ color: col });          // 바닥의 고리: 빛을 내지 않는다
    add(g, new THREE.TorusGeometry(1.5, 0.07, 6, 40), ringM, 0, 0.05, 0, { rx: Math.PI / 2 });
    add(g, new THREE.CylinderGeometry(1.45, 1.45, 0.04, 32), mat(0x2a2e3a), 0, 0.02, 0, { recv: true });
    add(g, new THREE.BoxGeometry(0.6, 0.85, 0.5), mat(0x1b1d24), 1.05, 0.45, -0.6, { cast: true });
    const notes = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, color: col, transparent: true, depthWrite: false }));
      s.scale.setScalar(0.7); g.add(s); notes.push({ s, t: i / 3 });
    }
    scene.add(g);
    return { g, ringM, notes };
  }
  function addSource(kind, data, x = data.x, z = data.z) {
    const id = kind === 'rec' ? data.id : 'npc' + sources.length;
    const s = { kind, id, x, z, gain: 0, marker: makeMarker(x, z, instOf(data.inst).color), cycle: null, ptr: 0 };
    if (kind === 'rec') s.rec = data; else s.loop = data;
    sources.push(s);
  }
  stages.forEach((s, i) => addSource('npc', NPC_LOOPS[i % NPC_LOOPS.length], s.x, s.z));
  save.recs.forEach((r) => addSource('rec', r));

  /* ---------- 시작 상태 ----------
   * 조는 늘 기본(도)에서 시작한다. 지난번에 옮겨 둔 조가 남아 있으면 건반 글자와 소리가 어긋나 보인다. */
  if (!K.presets) K.presets = {};
  K.root = 0; K.scale = 'chromatic';
  if (!['loop', 'casual', 'pro'].includes(K.mode)) K.mode = 'loop';

  /* ---------- 캐주얼: 칸을 눌러 만드는 되풀이 연주 ----------
   * 가로 여덟 박, 세로는 다섯 음(도 레 미 솔 라: 어떻게 눌러도 어울린다)과 북 세 가지.
   * 타악기를 든 사람은 그 악기의 소리 다섯 가지가 세로줄이 된다. */
  let loopOn = true, loopCells = [], loopStep = -1;
  const START = { n: ['00100000', '00000010', '10000100', '00010000', '10001000'], d: ['00100010', '00001000', '10000010'] };
  if (!K.loop) K.loop = {};
  function loopRows() {
    if (inst.id === 'janggu') return inst.pads.map((name, i) => ({ label: name, inst: 'janggu', code: 1000 + i, kick: i === 0 }));
    if (isPads()) return [9, 4, 6, 1, 0].map((i) => ({ label: inst.pads[i], inst: 'drums', code: 1000 + i, kick: i === 0 }));
    const s = casStart(), base = playable(s + 12) && playable(s + 21) ? s + 12 : s;
    return [9, 7, 4, 2, 0].map((d) => ({ label: pcName(base + d), inst: inst.id, code: base + d }))
      .concat([[4, '하이햇'], [1, '스네어'], [0, '킥']].map(([i, label]) => ({ label, inst: 'drums', code: 1000 + i, kick: i === 0, kit: true })));
  }
  function loopGrid() {
    const key = isPads() ? inst.id : 'n', rows = loopRows();
    let gr = K.loop[key];
    if (!gr || gr.length !== rows.length) {
      const seed = key === 'n' ? START.n.concat(START.d) : rows.map((_, i) => START.d[i] || '00000000');
      gr = K.loop[key] = seed.map((r) => [...r].map(Number));
    }
    return gr;
  }
  function loopTick(step, mine) {
    if (mine) { M.lastPlay = fakeClock; hooks.onHit(); }
    if (step === loopStep) return;
    loopStep = step;
    for (const c of loopCells) c.el.classList.toggle('now', c.s === step);
  }
  function loopView() {
    const rows = loopRows(), gr = loopGrid(), box = el('div', 'seq');
    loopCells = [];
    rows.forEach((row, k) => {
      box.appendChild(el('span', 'seq-l', row.label));
      for (let s = 0; s < STEPS; s++) {
        const c = el('button', 'cell ' + (row.code >= 1000 ? 'drum' : 'note') + (s % 4 === 0 ? ' beat' : '') + (gr[k][s] ? ' on' : ''));
        c.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          gr[k][s] = gr[k][s] ? 0 : 1;
          c.classList.toggle('on', !!gr[k][s]);
          const N = nodes();
          if (gr[k][s] && N) trigger(row.inst, row.code, N.ctx.currentTime + 0.002, 0.78, N.live, N.ctx, row.code >= 1000 ? undefined : STEP * 1.7);   // 누른 칸의 소리를 바로 들려준다
          store();
        });
        loopCells.push({ el: c, s });
        box.appendChild(c);
      }
    });
    return box;
  }
  function loopClear() { for (const r of loopGrid()) r.fill(0); store(); renderDock(); }
  /** 지금 찍어 둔 되풀이 연주를 이 자리에 남긴다 */
  function loopPlace() {
    const rows = loopRows(), gr = loopGrid(), ev = [];
    for (let s = 0; s < STEPS; s++) rows.forEach((row, k) => { if (gr[k][s]) ev.push(row.kit ? [+(s * STEP).toFixed(3), row.code, 0.2, 1] : [+(s * STEP).toFixed(3), row.code, row.code >= 1000 ? 0.2 : +(STEP * 1.7).toFixed(3)]); });
    if (!ev.length) { hooks.toast('먼저 칸을 눌러 소리를 넣어 주세요'); return; }
    M.take = { inst: inst.id, len: +(STEPS * STEP).toFixed(3), ev };
    placeTake();
  }

  /* ---------- 표현: 음 휘기, 떨림, 세기 ---------- */
  function applyExpression() {
    const N = nodes();
    setBend(isPads() ? 0 : (pedal.bendKey || 0) * K.bend * 100);
    if (!N) return;
    const now = N.ctx.currentTime;
    const vib = !isPads() && pedal.shiftVib ? K.vib / 100 : 0;
    N.lfoG.gain.setTargetAtTime(vib * 55, now, 0.06);
    N.lfo.frequency.setTargetAtTime(4.6 + vib * 2.2, now, 0.1);
    const y = Math.pow(expr.y, 1.3);
    N.exprG.gain.setTargetAtTime(0.4 + y * 0.75, now, 0.03);
    N.exprF.frequency.setTargetAtTime(Math.min(A.toneBright || 18000, 700 * Math.pow(26, y)), now, 0.03);
  }

  /* ---------- 연주 창 ---------- */
  const dock = document.getElementById('dock');
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const keyEls = new Map(), marks = new Map();
  let badge = null, loadEl = null, cmdOut = null, cmdIn = null, pedalEls = {}, viewBox = null, rangeEl = null, octEl = null, cas = null;
  function paint(src, m, on) {
    const k = keyEls.get(src) || keyEls.get(m >= 1000 ? 'pad' + (m - 1000) : 'm' + m);
    if (k) k.classList.toggle('down', on);
    if (!rangeEl || m >= 1000) return;
    const old = marks.get(src);
    if (old) { old.remove(); marks.delete(src); }
    if (on) { const d = el('i', 'mark'); d.style.left = `${clamp((m - inst.lo) / (inst.hi - inst.lo), 0, 1) * 100}%`; rangeEl.appendChild(d); marks.set(src, d); }
  }
  const store = () => persist();
  const btn = (label, cls, fn, title) => { const b = el('button', cls || 'chip', label); if (title) b.title = title; b.onclick = fn; return b; };
  const sgn = (n) => (n > 0 ? '+' + n : String(n));
  const MODE_CARD = {
    casual: ['🎈', '캐주얼', '큰 건반을 마우스나 손가락으로 누르면 됩니다. 자판 A S D F G H J K 가 도레미파솔라시도, 그 윗줄 W E R T Y U I 가 이어지는 레미파솔라시도입니다.'],
    std: ['🎹', '피아노 보고 치기', '피아노 모양 그대로의 자판입니다. 흰 건반 줄 바로 윗줄이 검은 건반이고, 왼손은 아래 두 줄, 오른손은 위 두 줄을 맡습니다. 두 손으로 치는 곡에 맞습니다.'],
    pro: ['⌨️', '자판 보고 치기', ''],
  };
  const proDesc = () => (isPads() ? '자판과 똑같이 생긴 손가락 패드입니다. 두 손으로 번갈아 치고, 강세와 살살 치기를 자판으로 다룹니다.'
    : FRET_TUNE[inst.id] ? '자판 네 줄이 악기의 네 줄입니다. 오른쪽으로 한 칸이 반음. 여러 줄을 같이 눌러 화음을 잡고, 음 휘기·떨림·페달을 자판으로 다룹니다.'
      : '자판 네 줄이 네 옥타브입니다(Z 줄부터 한 줄에 도레미파솔라시도, Shift = 반음 위). 음역을 넘나들며 페달·강세·명령줄까지 자판으로 다룹니다.');

  function renderDock() {
    if (!M.open) return;
    dock.innerHTML = '';
    pedalEls = {};
    const md = mode(), pads = isPads();
    dock.classList.toggle('pro', md === 'pro');
    dock.classList.toggle('mini', !K.big);

    const head = el('div', 'dock-head');
    head.append(el('b', '', `${inst.icon} ${inst.name}`));
    const modeSeg = el('div', 'seg');
    modesFor().forEach((id) => modeSeg.appendChild(btn(MODE_NAME[id], 'chip' + (md === id ? ' on' : ''), () => setMode(id), id === 'pro' ? proDesc() : '')));
    badge = el('span', 'artic');
    loadEl = el('span', 'loadinfo');
    head.append(loadEl, modeSeg, badge, el('span', 'grow'),
      btn('설명', 'chip dock-q', () => showHelp(), '치는 방법 설명'),
      btn(K.big ? '작게' : '크게', 'chip dock-mini', () => { K.big = !K.big; store(); renderDock(); }, K.big ? '오른쪽 아래에 작게 (광장이 보입니다)' : '화면 가운데에 크게'),
      btn('닫기', 'dock-x', () => M.close()));
    dock.appendChild(head);

    /* 창은 단순하게: 악기 그림과 녹음 단추뿐. 조작 설명은 ? 단추의 설명 창에 있다 */
    octEl = null;
    viewBox = el('div', 'stagebox');
    viewBox.addEventListener('wheel', (e) => {
      if (mode() === 'casual') return;
      e.preventDefault();
      expr.y = clamp(expr.y - Math.sign(e.deltaY) * 0.05, 0, 1); setArtic(`세기 ${Math.round(expr.y * 100)}%`);   // 휠 = 세기
    }, { passive: false });
    dock.appendChild(viewBox);
    renderView();

    cmdIn = null; cmdOut = null;
    if (md === 'pro') {                       // 명령줄은 Enter 를 눌렀을 때만 나타난다
      const cl = el('div', 'cmdline hide');
      cmdIn = el('input', '');
      cmdIn.type = 'text'; cmdIn.placeholder = '명령 입력 (예: key 솔, inst 첼로, rev 60, save 발라드, midi, help) · Esc 로 나가기';
      cmdOut = el('div', 'cmd-out hide', '');
      const hide = () => { if (document.activeElement !== cmdIn) { cl.classList.add('hide'); cmdOut.classList.add('hide'); } };
      cmdIn.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { if (cmdIn.value.trim()) { runCmd(cmdIn.value); cmdIn.value = ''; } else cmdIn.blur(); }
        if (e.key === 'Escape') { e.preventDefault(); cmdIn.blur(); }
      });
      cmdIn.addEventListener('keyup', (e) => e.stopPropagation());
      cmdIn.addEventListener('blur', () => setTimeout(hide, 2500));
      cmdIn.open = () => { cl.classList.remove('hide'); cmdOut.classList.remove('hide'); cmdIn.focus(); };
      cl.append(el('span', 'prompt', '>'), cmdIn);
      dock.append(cl, cmdOut);
    }

    const row = el('div', 'dock-row');
    if (md === 'loop') {
      row.append(
        btn(loopOn ? '■ 멈춤' : '▶ 재생', 'btn' + (loopOn ? ' on' : ''), () => { loopOn = !loopOn; renderDock(); }),
        btn('지우기', 'btn', loopClear),
        btn('이 자리에 남기기', 'btn red', loopPlace),
      );
    } else {
      row.append(
        btn(M.recording ? '■ 녹음 끝' : '● 녹음', 'btn' + (M.recording ? ' on' : ''), () => (M.recording ? stopRec() : startRec())),
        Object.assign(btn(M.take ? `이 자리에 남기기 (${M.take.len.toFixed(1)}초)` : '녹음하면 이 자리에 남길 수 있습니다', 'btn red', placeTake), { disabled: !M.take }),
      );
    }
    dock.appendChild(row);

    if (save.recs.length) {
      const mine = el('div', 'dock-mine');
      mine.appendChild(el('span', 'muted', `남긴 연주 ${save.recs.length}/${MAX.recs}`));
      save.recs.forEach((r, i) => mine.appendChild(btn(`${i + 1}. ${instOf(r.inst).name} 거두기`, 'chip', () => removeRec(r.id))));
      dock.appendChild(mine);
    }
  }

  /** 설명 창: 치는 방법과 자판 설명. 연주 창을 단순하게 두기 위해 필요할 때만 띄운다 */
  function showHelp() {
    const md = mode(), pads = isPads(), dd = DEEP[inst.id] || {};
    const old = document.getElementById('mkHelp');
    if (old) { old.remove(); return; }
    const wrap = el('div', ''); wrap.id = 'mkHelp';
    const card = el('div', 'mkh-card');
    card.append(el('h3', '', `${inst.icon} ${inst.name} · ${MODE_NAME[md]}`), el('p', '', input.touch ? (md === 'loop' ? '칸을 누르면 리듬에 소리가 더해집니다. 다시 누르면 빠집니다. 마음에 들면 이 자리에 남기기를 누르세요.' : '화면의 건반이나 패드를 손가락으로 누르면 소리가 납니다. 녹음한 뒤 이 자리에 남기기를 누르세요.') : helpText()));
    const keys = [];
    if (md === 'loop') { /* 자판을 쓰지 않는다 */ }
    else if (md === 'casual' && !input.touch) keys.push(['Space', pads ? '울림 남기기' : '누르고 있으면 길게 울립니다']);
    else if (!input.touch) {
      if (!pads) {
        if (layout() === 'rows') keys.push(['Shift', '누른 채 치면 반음 위(♯)']);
        keys.push(['- =', '옥타브 아래로 · 위로'], ["' · .", '누르는 동안 한 옥타브 위 · 아래'], ['↑ ↓', '조를 반음 위 · 아래로']);
      }
      keys.push(['Space', pads ? '울림 남기기' : '서스테인 페달(길게 울리기)'], ['`', dd.tab || '두 번째 페달'], ['Tab', '강세: 누른 채 친 음만 세게']);
      if (dd.sw) keys.push(['\\', `주법 바꾸기 (${dd.sw.join(' ↔ ')})`]);
      if (!pads) keys.push(['[', '음 휘기'], [']', '떨림']);
      keys.push(['← → · 마우스 휠', '세기'], ['Enter', '명령줄 열기 (help 를 치면 명령 목록)']);
    }
    const list = el('div', 'mkh-keys');
    keys.forEach(([k, t]) => { const r = el('div', 'mkh-row'); r.append(el('kbd', '', k), el('span', '', t)); list.appendChild(r); });
    card.append(list, el('p', 'muted', '창 위의 "크게"를 누르면 연주 창이 화면 가운데로 커지고, "작게"를 누르면 다시 오른쪽 아래로 돌아갑니다.'), btn('닫기', 'btn', () => wrap.remove()));
    wrap.appendChild(card);
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) wrap.remove(); });
    document.body.appendChild(wrap);
  }

  /** 악기 그림만 다시 그린다 (음역을 옮길 때마다 불린다. 누르고 있던 음은 끊기지 않는다) */
  function renderView() {
    if (!viewBox) return;
    keyEls.clear(); marks.clear(); rangeEl = null; cas = null;
    const parts = [];
    if (layout() === 'loop') parts.push(loopView());
    else if (isPads()) parts.push(padsView());
    else {
      const L = layout();
      if (L !== 'cas') parts.push(rangeStrip());
      parts.push(L === 'cas' ? casualView() : L === 'piano' ? pianoStd() : gridView(L));
    }
    viewBox.replaceChildren(...parts);
    syncOct();
    for (const [src, h] of held) paint(src, h.m, true);
  }
  function syncOct() { if (octEl) octEl.textContent = mode() === 'casual' ? `도${(cBase() + 12 * oct.r) / 12 - 1} 부터` : `옥타브 ${sgn(oct.r)}`; }
  function syncPedals() {
    const on = (n, v) => { if (pedalEls[n]) pedalEls[n].classList.toggle('on', !!v); };
    on('sustain', pedal.sustain); on('tab', pedal.tab); on('sw', pedal.sw === 1); on('bend', pedal.bendKey); on('vib', pedal.shiftVib);
    on('accent', pedal.accent); on('sharp', pedal.sharp); on('mr', mom.r);
    if (pedalEls.dyn) pedalEls.dyn.lastChild.textContent = `세기 ${Math.round(expr.y * 100)}%`;
  }
  function helpText() {
    const md = mode(), L = layout();
    if (md === 'loop') return '칸을 누르면 그 박에 소리가 들어가고, 광장의 박자에 맞춰 계속 되풀이됩니다. 다시 누르면 빠집니다. 위쪽 줄일수록 높은 음이고, 아래 세 줄은 북입니다. 어떻게 눌러도 어울리는 음만 있으니 마음대로 눌러 보세요. 연주가 흐르는 동안에도 그대로 걸어 다닐 수 있고, 마음에 들면 "이 자리에 남기기"로 광장에 남깁니다. 직접 치고 싶으면 위의 "건반 치기"나 "자판 보고 치기"를 고르세요.';
    if (inst.id === 'janggu') return '그림을 누르거나 적힌 자판으로 칩니다. 쿵 = D·F, 덩 = G·H, 덕 = J, 기덕 = K, 더러러러 = L. 같은 소리에 자판이 둘이면 번갈아 쳐서 빠르게 굴릴 수 있습니다.';
    if (isPads()) return md === 'casual' ? '북을 누르거나 북에 적힌 자판으로 칩니다.' : '왼손 Q W E R / A S D F / Z X C V 와 오른손 U I O P / J K L ; / M , . / 에 같은 북이 놓여 있습니다. 두 손으로 번갈아 치면 빠른 연타가 됩니다. ` 를 누른 채 치면 살살(고스트), Tab 을 누른 채 치면 강세.';
    if (md === 'casual') return '건반을 누르면 소리가 납니다. 자판 A S D F G H J K = 도레미파솔라시도, 윗줄 W E R T Y U I = 그 위 레미파솔라시도. 검은 건반은 마우스로 누릅니다. 누른 채 옆으로 끌면 음이 이어집니다.';
    const tail = inst.mono ? ' 겹쳐 누르면 음이 끊기지 않고 이어집니다(레가토).' : '';
    if (L === 'piano') return '건반마다 누를 자판 글자가 하나씩 적혀 있습니다. 왼손은 아래 두 줄(Z X C… 와 S D G…), 오른손은 위 두 줄(Q W E… 와 2 3 5…).' + tail;
    if (L === 'fret') return '자판 한 줄이 악기의 줄 하나입니다. 맨 아랫줄(Z…)이 가장 낮은 줄이고, 맨 왼쪽 칸이 개방현, 오른쪽으로 한 칸이 반음(한 프렛)입니다. 여러 줄을 같이 누르면 화음이 됩니다.' + tail;
    return '자판 한 줄이 한 옥타브입니다. Z X C V B N M , = 도레미파솔라시도, 그 위 A 줄 · Q 줄 · 숫자 줄이 한 옥타브씩 높습니다. Shift 를 누른 채 치면 반음 위(♯).' + tail;
  }
  function setMode(m) { allOff(); K.mode = m; oct.r = 0; mom.r = 0; store(); renderDock(); setArtic(MODE_NAME[mode()]); }
  function transpose(semi) {
    if (!semi) return;
    allOff();
    K.root = pc(K.root + semi);
    setArtic(K.root ? `${NOTE[K.root]} 조로` : '기본 조(도)');
    renderDock();
  }
  /** 음역 옮기기. 누르고 있는 음은 그대로 이어진다 */
  function shiftOct(d) {
    const [a, b] = octLim(), v = clamp(oct.r + d, a, b);
    if (v === oct.r) { setArtic(d > 0 ? '가장 높은 음역입니다' : '가장 낮은 음역입니다'); return; }
    oct.r = v;
    if (cas) casSync(true); else { setArtic(`옥타브 ${sgn(v)}`); renderView(); }
  }

  /* ---------- 명령줄 (프로) ---------- */
  function say(t) { if (cmdOut) cmdOut.textContent = t; return t; }
  const NOTE_IN = { 도: 0, 레: 2, 미: 4, 파: 5, 솔: 7, 라: 9, 시: 11, c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const SCALE_IN = { chromatic: 'chromatic', 반음: 'chromatic', off: 'chromatic', major: 'major', 장조: 'major', minor: 'minor', 단조: 'minor', pent: 'majpent', 펜타: 'majpent', majpent: 'majpent', minpent: 'minpent', 단조펜타: 'minpent', blues: 'blues', 블루스: 'blues', dorian: 'dorian', 도리안: 'dorian' };
  const HELP = 'key 음 · oct -1|0|+1 · inst 악기 · dyn 0-100(세기) · rev(울림) · bright(밝기) · vol · bend 1-12(휘는 폭) · vib 0-100(떨림 깊이) · scale 이름(표시만) · pedal · mute · sw · save 이름 · load 이름 · presets · midi · rec · stop · place · mode loop|casual|pro · reset';
  const PRESET_KEYS = ['rev', 'bright', 'vol', 'vib', 'bend'];
  function runCmd(line) {
    const [c0, ...args] = line.trim().split(/\s+/);
    const c = (c0 || '').toLowerCase(), a = args.join(' ').toLowerCase(), n = parseFloat(args[0]);
    const pct = (key, label) => { if (isNaN(n)) return say(`${label}: ${K[key]}`); K[key] = clamp(Math.round(n), 0, 100); store(); applyTone(); return say(`${label} ${K[key]}`); };
    switch (c) {
      case '': return;
      case 'help': case '도움': return say(HELP);
      case 'key': case '조': {
        const m = /^([도레미파솔라시]|[a-g])\s*([#♯b]?)/i.exec(a);
        if (!m) return say('예: key 솔, key f#');
        const to = (NOTE_IN[m[1].toLowerCase()] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
        allOff(); K.root = to; renderDock(); return say(`조: ${NOTE[K.root]}`);
      }
      case 'scale': case '음계': { const id = SCALE_IN[a.replace(/\s/g, '')]; if (!id) return say('scale major | minor | pent | minpent | blues | dorian | off  (음계 밖의 음을 흐리게 보여 줄 뿐, 소리는 바뀌지 않습니다)'); K.scale = id; renderDock(); return say(`음계 표시: ${scaleOf(id).name}`); }
      case 'oct': case '옥타브': {
        const x = parseInt(args[0], 10);
        if (!isNaN(x)) shiftOct(/^[+-]/.test(args[0]) && x ? x : x - oct.r);
        return say(`옥타브 ${sgn(oct.r)}`);
      }
      case 'dyn': case '세기': if (!isNaN(n)) { expr.y = clamp(n / 100, 0, 1); syncPedals(); } return say(`세기 ${Math.round(expr.y * 100)}%`);
      case 'rev': case '울림': return pct('rev', '울림');
      case 'bright': case '밝기': return pct('bright', '밝기');
      case 'vol': case '음량': return pct('vol', '음량');
      case 'vib': case '떨림': return pct('vib', '떨림 깊이');
      case 'bend': if (isNaN(n)) return say(`음 휘는 폭 ${K.bend}반음`); K.bend = clamp(Math.round(n), 1, 12); store(); return say(`음 휘는 폭 ${K.bend}반음`);
      case 'mode': { const id = { loop: 'loop', 캐주얼: 'loop', casual: 'casual', 건반: 'casual', pro: 'pro', 자판: 'pro' }[a]; if (!id) return say('mode loop | casual | pro'); setMode(id); return say(`모드: ${MODE_NAME[mode()]}`); }
      case 'inst': case '악기': {
        const it = INSTRUMENTS.find((i) => i.name.replace(/\s/g, '') === a.replace(/\s/g, '') || i.id === a);
        if (!it) return say('악기 이름: ' + INSTRUMENTS.map((i) => i.name).join(', '));
        hooks.onInstrument(it.id); return say(`악기: ${it.name}`);
      }
      case 'pedal': pedal.sustain = !pedal.sustain; if (!pedal.sustain) releaseSustain(); syncPedals(); return say(`서스테인 ${pedal.sustain ? '켬' : '끔'} (고정)`);
      case 'mute': pedal.tab = !pedal.tab; syncPedals(); return say(`${(DEEP[inst.id] || {}).tab || '두 번째 페달'} ${pedal.tab ? '켬' : '끔'} (고정)`);
      case 'sw': toggleSw(); return say(`주법: ${((DEEP[inst.id] || {}).sw || ['-', '-'])[pedal.sw]}`);
      case 'save': case '저장': {
        if (!a) return say('예: save 발라드');
        const p = { inst: inst.id, o: oct.r, root: K.root, dyn: expr.y };
        PRESET_KEYS.forEach((k) => { p[k] = K[k]; });
        K.presets[a] = p; store(); return say(`'${a}' 로 저장했습니다`);
      }
      case 'load': case '불러오기': {
        const p = K.presets[a];
        if (!p) return say(`'${a}' 가 없습니다. presets 로 목록을 봅니다`);
        allOff();
        PRESET_KEYS.forEach((k) => { if (p[k] != null) K[k] = p[k]; });
        if (p.inst !== inst.id) hooks.onInstrument(p.inst);
        oct.r = clamp(p.o || 0, ...octLim()); K.root = p.root || 0; expr.y = p.dyn;
        store(); applyTone(); renderDock(); return say(`'${a}' 를 불러왔습니다`);
      }
      case 'presets': case '목록': return say(Object.keys(K.presets).join(', ') || '저장한 설정이 없습니다');
      case 'midi': midiOn(); return say('MIDI 장치를 찾는 중…');
      case 'rec': startRec(); return say('녹음 중');
      case 'stop': stopRec(); return say(M.take ? `녹음 끝 (${M.take.len.toFixed(1)}초)` : '녹음 끝');
      case 'place': placeTake(); return say('남겼습니다');
      case 'reset': Object.assign(K, { ...D, mode: 'pro', root: 0, scale: 'chromatic' }); oct.r = 0; expr.y = 0.65; store(); applyTone(); renderDock(); return say('기본값으로 돌렸습니다');
      default: return say(`모르는 명령: ${c0}. help 를 쳐 보세요`);
    }
  }
  function toggleSw() { const dd = DEEP[inst.id] || {}; if (!dd.sw) return; allOff(); pedal.sw = pedal.sw ? 0 : 1; if (A && pedal.sw) SMP.preload(A.ctx, SMP.GM.pizz, inst.lo, inst.hi); setArtic(dd.sw[pedal.sw]); renderDock(); }

  /* ---------- 실제 MIDI 건반 (있으면): 누른 세기와 페달이 그대로 들어온다 ---------- */
  let midiReady = false;
  async function midiOn() {
    if (!navigator.requestMIDIAccess) return say('이 브라우저는 MIDI 연결을 지원하지 않습니다');
    try {
      const acc = await navigator.requestMIDIAccess();
      const hook = () => { let cnt = 0; for (const inp of acc.inputs.values()) { inp.onmidimessage = onMidi; cnt++; } midiReady = cnt > 0; say(cnt ? `MIDI 장치 ${cnt}대 연결됨` : '연결된 MIDI 장치가 없습니다. 꽂으면 바로 잡힙니다'); };
      acc.onstatechange = hook; hook();
    } catch (err) { say('MIDI 연결이 허용되지 않았습니다'); }
  }
  function onMidi(ev) {
    if (!M.open || isPads()) return;
    const [st, d1, d2] = ev.data, c = st & 0xf0;
    if (c === 0x90 && d2 > 0) noteOn('midi' + d1, d1, ev.timeStamp, 0.2 + (d2 / 127) * 1.05);
    else if (c === 0x80 || c === 0x90) noteOff('midi' + d1, ev.timeStamp);
    else if (c === 0xb0 && d1 === 64) { pedal.sustain = d2 >= 64; if (!pedal.sustain) releaseSustain(); syncPedals(); }
    else if (c === 0xe0) pedal.bendKey = (((d2 << 7) | d1) - 8192) / 8192;
  }

  /* ---------- 악기 그림 ---------- */
  const BLACK = (k) => [1, 3, 6, 8, 10].includes(pc(k));
  /** 건반 한 벌. 건반마다 자판 글자(위)와 계이름(아래)을 따로 놓아 겹치지 않는다 */
  function keyboard(k0, k1, codesOf, base, cls) {
    const kb = el('div', 'kb kb2 ' + (cls || ''));
    let whites = 0, w = 0;
    for (let k = k0; k <= k1; k++) if (!BLACK(k)) whites++;
    for (let k = k0; k <= k1; k++) {
      const m = base + k, black = BLACK(k), ok = playable(m);
      const d = el('div', (black ? 'key black' : 'key white') + (ok ? '' : ' off') + (ok && !inScale(m) ? ' out' : '') + (pc(m) === K.root ? ' root' : ''));
      d.style.left = `${((black ? w - 0.31 : w) / whites) * 100}%`;
      d.style.width = `${(100 / whites) * (black ? 0.62 : 1)}%`;
      const cs = codesOf(k);
      if (cs.length) d.appendChild(el('b', 'cap', keyLabel(cs[0])));
      d.appendChild(el('i', '', pcName(m)));
      d.dataset.m = m;
      if (ok) { cs.forEach((c) => keyEls.set(c, d)); if (!keyEls.has('m' + m)) keyEls.set('m' + m, d); }
      kb.appendChild(d);
      if (!black) w++;
    }
    bindSlide(kb, '.key:not(.off)', (k) => +k.dataset.m);
    return kb;
  }
  const LO_CODE = {}, HI_CODE = {};
  for (const [c, k] of Object.entries(TRACK_LO)) LO_CODE[k] = c;
  for (const [c, k] of Object.entries(TRACK_HI)) HI_CODE[k] = c;
  /** 스탠더드: 한 줄로 이어진 건반 두 옥타브 반. 건반 하나에 자판 글자 하나 */
  function pianoStd() {
    return keyboard(0, TRACK_SPAN, (k) => [k < 12 ? LO_CODE[k] : HI_CODE[k]], trackBase() + 12 * (oct.r + mom.r) + rootShift(), 'one ' + inst.gear);
  }
  /** 캐주얼: 건반 두 옥타브가 한눈에. 넘기기도 음역 표시도 없다 */
  function casualView() {
    const s = casStart(), view = el('div', 'cas' + (inst.gear === 'wind' ? ' pipe i-' + inst.id : ''));
    view.appendChild(keyboard(s, s + 24, (m) => (CAS_CODE[m - s] ? [CAS_CODE[m - s]] : []), 0, 'big ' + inst.gear + ' i-' + inst.id));
    return view;
  }
  function casSync() { renderView(); }
  /** 프로: 자판 네 줄을 그대로 그린다 (네 줄 = 네 옥타브, 줄 악기는 네 줄 = 악기의 네 줄) */
  function gridView(L) {
    const grid = el('div', 'iso ' + (L === 'fret' ? 'fret ' + inst.id : L));
    for (let r = ISO_ROWS.length - 1; r >= 0; r--) {
      const row = el('div', 'iso-row');
      if (L === 'rows') row.style.marginLeft = `${[6, 3.4, 2, 0][r]}%`;
      ISO_ROWS[r].slice(0, 8).forEach((code, cidx) => {
        const m = noteOf(code), ok = playable(m);
        const b = el('div', 'iso-key' + (ok ? '' : ' off') + (ok && !inScale(m) ? ' out' : '') + (pc(m) === K.root ? ' root' : '') + (L === 'fret' && cidx === 0 ? ' open' : ''));
        b.append(el('u', '', keyLabel(code)), el('b', '', pcName(m)));
        b.dataset.code = code;
        keyEls.set(code, b);
        row.appendChild(b);
      });
      grid.appendChild(row);
    }
    bindSlide(grid, '.iso-key:not(.off)', (k) => noteOf(k.dataset.code), (k) => k.dataset.code);
    return grid;
  }
  /** 지금 자판이 맡고 있는 음역 */
  function zone() {
    const L = layout();
    if (L === 'cas') { const lo = cBase() + 12 * oct.r; return { lo, hi: lo + 17 }; }
    if (L === 'piano') { const lo = trackBase() + rootShift() + 12 * (oct.r + mom.r); return { lo, hi: lo + TRACK_SPAN }; }
    const ns = ISO_ROWS.flat().map(noteOf).filter((x) => x != null);
    return { lo: Math.min(...ns), hi: Math.max(...ns) };
  }
  /** 음역 띠: 악기의 전체 음역에서 지금 어디를 맡고 있는지. 누르면 그 자리로 옮긴다 */
  function rangeStrip() {
    const box = el('div', 'range'), span = inst.hi - inst.lo;
    const pos = (m) => clamp((m - inst.lo) / span, 0, 1) * 100;
    box.title = '악기의 전체 음역입니다. 누르면 그 음역으로 옮겨 갑니다';
    for (let m = Math.ceil(inst.lo / 12) * 12; m <= inst.hi; m += 12) { const t = el('span', 'tick', '도' + (m / 12 - 1)); t.style.left = pos(m) + '%'; box.appendChild(t); }
    const z = zone(), d = el('div', 'zone both');
    d.style.left = pos(z.lo) + '%'; d.style.width = Math.max(2, pos(z.hi) - pos(z.lo)) + '%';
    box.appendChild(d);
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const r = box.getBoundingClientRect(), m = inst.lo + ((e.clientX - r.left) / r.width) * span, q = zone();
      const dd = Math.round((m - (q.lo + q.hi) / 2) / 12);
      if (dd) shiftOct(dd);
    });
    rangeEl = box;
    return box;
  }
  /** 타악: 캐주얼은 악기 그림, 프로(드럼)는 자판과 똑같이 생긴 손가락 패드 */
  function padsView() {
    const map = PADMAP[inst.id] || {};
    const grid = mode() === 'pro' && PADGRID[inst.id];
    const box = el('div', 'kit ' + inst.id + (grid ? ' grid' : ''));
    (grid || inst.pads.map((_, i) => i)).forEach((i) => {
      const b = el('div', 'kpad p' + i);
      b.appendChild(el('b', '', inst.pads[i]));
      const caps = el('span', 'caps');
      Object.keys(map).filter((c) => map[c] === i).forEach((c) => caps.appendChild(el('u', '', keyLabel(c))));
      b.appendChild(caps);
      if (!grid) { const [x, y, w] = KIT[inst.id][i]; b.style.left = x + '%'; b.style.top = y + '%'; b.style.width = w + '%'; }
      bindPress(b, 'padm' + i, () => 1000 + i);
      keyEls.set('pad' + i, b);
      box.appendChild(b);
    });
    return box;
  }
  function bindPress(b, src, note) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); noteOn(src, note(), e.timeStamp); });
    const up = (e) => noteOff(src, e.timeStamp);
    b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
  }
  function bindSlide(box, sel, noteFor, srcOf) {
    const at = new Map();
    const pick = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY); return t && t.closest ? t.closest(sel) : null; };
    const srcFor = (e, k) => (srcOf ? srcOf(k) : 'p' + e.pointerId + ':' + k.dataset.m);
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const k = pick(e), s = k ? srcFor(e, k) : null;
      at.set(e.pointerId, s);
      if (k) noteOn(s, noteFor(k), e.timeStamp);
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    });
    box.addEventListener('pointermove', (e) => {
      if (!at.has(e.pointerId)) return;
      const k = pick(e), cur = at.get(e.pointerId), s = k ? srcFor(e, k) : null;
      if (s === cur) return;
      if (cur) noteOff(cur, e.timeStamp);
      if (k) noteOn(s, noteFor(k), e.timeStamp);
      at.set(e.pointerId, s);
    });
    const end = (e) => { const cur = at.get(e.pointerId); if (cur) noteOff(cur, e.timeStamp); at.delete(e.pointerId); };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  }

  const clearHolds = () => { Object.assign(pedal, { sustain: false, tab: false, shiftVib: false, bendKey: 0, accent: false, sharp: false }); mom.r = 0; };
  M.setInstrument = (id) => { allOff(); pedal.sw = 0; inst = instOf(id); oct.r = 0; mom.r = 0; if (A) { SMP.preload(A.ctx, SMP.GM[id], inst.lo || 40, inst.hi || 84); if (!SMP.GM[id]) prewarm(id); } if (M.open) renderDock(); };
  M.inst = () => inst;
  M.openDock = () => { M.open = true; dock.classList.remove('hidden'); document.body.classList.add('docked'); renderDock(); };
  M.close = () => {
    if (M.recording) stopRec();
    allOff(); clearHolds();
    const hp = document.getElementById('mkHelp'); if (hp) hp.remove();
    M.open = false; dock.classList.add('hidden'); document.body.classList.remove('docked'); setBend(0);
  };
  /** 자판 누름. 처리했으면 true. 악기 창이 열려 있는 동안 자판은 악기가 된다
   *  공통: Space 서스테인 · - = 옥타브
   *  스탠더드·프로: ` 두 번째 페달 · Tab 강세 · ' . 누르는 동안 옥타브 위·아래 · ↑ ↓ 조 · [ 음 휘기 · ] 떨림 · ← → 세기 · \ 주법
   *  프로: Shift 반음 위(네 줄 배열) · Enter 명령줄                                                                    */
  M.keyDown = (e) => {
    if (!M.open) return false;
    if (e.code === 'Escape') return false;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;           // 브라우저·운영체제 단축키는 건드리지 않는다
    const md = mode(), c = e.code, ts = e.timeStamp, pads = isPads(), once = !e.repeat;
    if (md === 'loop') return false;                                // 캐주얼: 자판은 그대로 걷기에 쓴다
    if (md === 'casual' && c.startsWith('Arrow')) return false;     // 건반 치기는 방향키로 걷는다
    if (c === 'Space') { if (once) { pedal.sustain = true; syncPedals(); } return true; }
    if (md !== 'casual') {
      let did = true;
      if (c === 'Backquote') { if (once) { pedal.tab = true; setArtic((DEEP[inst.id] || {}).tab || '두 번째 페달'); } }
      else if (c === 'Tab') pedal.accent = true;
      else if (c === 'Backslash') { if (once) toggleSw(); }
      else if (c === 'ArrowLeft') expr.y = clamp(expr.y - 0.1, 0, 1);
      else if (c === 'ArrowRight') expr.y = clamp(expr.y + 0.1, 0, 1);
      else if (c === 'Enter') { if (once && cmdIn) setTimeout(() => cmdIn.open(), 0); }
      else if (c.startsWith('Shift')) { if (once && layout() === 'rows') { pedal.sharp = true; renderView(); } }
      else if (pads) did = false;
      else if (c === 'BracketLeft') pedal.bendKey = 1;
      else if (c === 'BracketRight') pedal.shiftVib = true;
      else if (c === 'Quote') { if (once) { mom.r = 1; renderView(); } }
      else if (c === 'Period') { if (once) { mom.r = -1; renderView(); } }
      else if (c === 'ArrowUp') { if (once) transpose(1); }
      else if (c === 'ArrowDown') { if (once) transpose(-1); }
      else did = false;
      if (did) { syncPedals(); return true; }
    }
    if (!once) return true;
    if (pads) { const i = (PADMAP[inst.id] || {})[c]; if (i != null) noteOn('pad' + c, 1000 + i, ts); return true; }
    if (md !== 'casual' && c === 'Minus') { shiftOct(-1); return true; }
    if (md !== 'casual' && c === 'Equal') { shiftOct(1); return true; }
    const m = noteOf(c);
    if (m != null) noteOn(c, m, ts);
    return true;
  };
  M.keyUp = (e) => {
    if (!M.open) return false;
    const c = e.code, pads = isPads();
    if (c === 'Space') { pedal.sustain = false; releaseSustain(); syncPedals(); return true; }
    if (c === 'Backquote') { pedal.tab = false; syncPedals(); return true; }
    if (c === 'Tab') { pedal.accent = false; syncPedals(); return true; }
    if (c.startsWith('Shift') && pedal.sharp) { pedal.sharp = false; renderView(); syncPedals(); }
    if (!pads && mode() !== 'casual') {
      if (c === 'BracketLeft') { pedal.bendKey = 0; syncPedals(); return true; }
      if (c === 'BracketRight') { pedal.shiftVib = false; syncPedals(); return true; }
      if ((c === 'Quote' || c === 'Period') && mom.r) { mom.r = 0; renderView(); syncPedals(); return true; }
    }
    noteOff(pads ? 'pad' + c : c, e.timeStamp);
    return true;
  };
  window.addEventListener('blur', () => { if (M.open) { allOff(); clearHolds(); renderView(); syncPedals(); } });
  M.performAt = () => (M.open && fakeClock - M.lastPlay < 6 ? hooks.playerPos() : null);
  M.sources = sources;
  M.state = () => ({ inst: inst.id, mode: mode(), layout: isPads() ? 'pads' : layout(), root: NOTE[K.root], oct: oct.r, mom: mom.r, bend: bendCents, dyn: expr.y, artic: M.artic, held: [...held.entries()].map(([s, h]) => [s, h.m]), pedal: { ...pedal }, mono: !!mono, bedGain, rev: K.rev, bright: K.bright, midi: midiReady });
  M.noteOf = noteOf; M.runCmd = runCmd;

  M.update = (dt, pos) => {
    listener = pos;
    fakeClock += dt;
    const n = nodes();
    const now = n ? n.ctx.currentTime : fakeClock;
    if (M.open) applyExpression();
    M.articT -= dt;
    if (badge) { badge.textContent = M.articT > 0 ? M.artic : ''; badge.classList.toggle('on', M.articT > 0); }
    if (loadEl && M.open) { const p = SMP.progress(SMP.GM[inst.id], inst.lo || 40, inst.hi || 84); loadEl.textContent = p < 1 ? `실제 악기 소리 받는 중 ${Math.round(p * 100)}%` : ''; }
    M.level = Math.max(0, M.level - dt * 3.2);
    for (let i = 0; i < M.eq.length; i++) M.eq[i] = Math.max(0.04, M.eq[i] - dt * 2.4);
    while (pending.length && pending[0].t <= now) {
      const ev = pending.shift();
      for (const [code, amt, kick] of ev.hits) bump(code, amt, kick);
      if (ev.step != null && M.open) loopTick(ev.step, ev.mine);
    }
    M.bedLevel = bedGain * M.level;
    M.phase = ((now / STEP) % 2) / 2;
    for (const s of sources) {
      const act = s.kind === 'npc' ? (bedGain > 0.05 ? 1 : 0.3) : (s.gain > 0.3 ? 1 : 0.4);

      for (const nt of s.marker.notes) {
        nt.t = (nt.t + dt * 0.35) % 1;
        nt.s.position.set(Math.sin(nt.t * 9 + s.x) * 0.5, 1.4 + nt.t * 2.4, Math.cos(nt.t * 7) * 0.4);
        nt.s.material.opacity = Math.sin(nt.t * Math.PI) * 0.9 * act;
      }
    }
  };
  return M;
}
