import * as THREE from 'three';
import { audioNodes } from './audio.js';
import { save, persist, MAX } from './store.js';
import { INSTRUMENTS, instOf } from './data.js';
import { PLACE } from './place.js';
import { add, mat, clamp } from './util.js';
import * as SMP from './samples.js';
import { board, KEY_CODES } from './boards.js';

/*
 * 광장의 음악
 *  - 배경음: 처음 한 번 짧은 곡(약 9초)을 미리 만들어 두고, 그것을 일정한 크기로 이어서 반복한다. 위쪽 메뉴에서 끌 수 있다.
 *  - 내 연주: 모든 악기가 같은 자판 A S D F G H J K = 도 레 미 파 솔 라 시 도. 화면의 여덟 칸을 눌러도 된다(휴대폰 포함).
 *    음역은 악기마다 가장 듣기 좋은 한 옥타브로 고정 (data.js 의 base). 옥타브·검은 건반·조 바꾸기는 없다.
 *    장구·드럼은 같은 여덟 칸에 북 소리가 하나씩.
 *    바이올린·대금은 누르고 있는 동안 이어지고, 그 밖의 악기는 한 번 울린다.
 *  - 소리: 실제 녹음 소리(FluidR3_GM, CC BY 3.0). 받기 전이나 못 받으면 합성음으로 대신한다.
 *  - 남기기: 녹음 → 연주 → 멈춤 → '이 자리에 남기기' (최대 30초). 다가가면 그대로 되풀이해 울린다.
 */
const BPM = 104, STEP = 60 / BPM / 2, STEPS = 8, LOOK = 0.3;
const BED_VOL = 0.26;            // 배경음 크기 (늘 같다)
const SCALE5 = [60, 62, 64, 67, 69];
const MAJ = [0, 2, 4, 5, 7, 9, 11, 12];
const REC_VER = 2;               // 녹음 방식으로 남긴 연주. 예전(칸 찍기 되풀이) 기록은 건너뛴다
/** 녹음 소리를 쓸 때 악기별 크기 맞춤 */
const SMP_GAIN = { piano: 1, aguitar: 1, violin: 0.8, gayageum: 1, daegeum: 0.9, marimba: 1 };
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/* 배경음: 공연 자리마다 NPC 버스커가 도는 짧은 패턴 (악기는 여덟 가지 안에서) */
const preset = (inst, notes, drums) => ({ inst, notes: notes.map((r) => [...r].map(Number)), drums: drums.map((r) => [...r].map(Number)) });
const NPC_LOOPS = [
  preset('aguitar', ['10000010', '00100000', '00001000', '01000100', '00010001'], ['10001000', '00000000', '00100010']),
  preset('piano', ['10010000', '00000100', '01000010', '00100000', '00001001'], ['00000000', '00001000', '10101010']),
  preset('marimba', ['10100000', '00000000', '00010100', '00001010', '01000001'], ['10010010', '00001000', '01010101']),
];
const KIT3 = [0, 1, 2];          // 배경음의 북 세 줄 = 드럼 칸 킥·스네어·하이햇

export function buildMusic(scene, stages, hooks) {
  const M = { level: 0, bedLevel: 0, phase: 0, eq: new Float32Array(12), open: false, lastPlay: -99, recording: false, take: null };
  if (save.bgm === undefined) save.bgm = true;
  let inst = instOf(save.profile.inst);
  let listener = { x: 0, z: 0 };
  let fakeClock = 0, nextTime = 0, stepIdx = 0;
  const pending = [];
  const sources = [];
  let A = null;
  const ksCache = new Map();
  const liveVoices = new Set();

  /* ---------- 오디오 길: 소리 → 내 버스 → 눌러 주기 → 세기 → (원음 + 공간 울림) → 출력 ---------- */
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
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.22;
      const vol = ctx.createGain(); vol.gain.value = 0.95;
      const conv = ctx.createConvolver(); conv.buffer = makeIR(ctx, 2.6);
      const wet = ctx.createGain(); wet.gain.value = 0.3;
      live.connect(comp); comp.connect(vol);
      vol.connect(master); vol.connect(conv); conv.connect(wet); wet.connect(master);
      const bed = ctx.createGain(); bed.gain.value = save.bgm ? BED_VOL : 0;
      const bedSend = ctx.createGain(); bedSend.gain.value = 0.12;
      bed.connect(master); bed.connect(bedSend); bedSend.connect(conv);
      const recBus = ctx.createGain(); recBus.gain.value = 0.85;          // 광장에 남겨 둔 연주 (자리마다 거리로 크기를 정한다)
      const recSend = ctx.createGain(); recSend.gain.value = 0.3;
      recBus.connect(master); recBus.connect(recSend); recSend.connect(conv);
      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A = { ctx, live, bed, recBus, noiseBuf };
      preloadInst();
      startBed();
    }
    return A;
  }
  function preloadInst() {
    if (!A || inst.pads) return;
    SMP.preload(A.ctx, SMP.GM[inst.id], inst.lo, inst.hi);
    if (!SMP.GM[inst.id]) prewarm(inst.id);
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
        loop.drums.forEach((row, d) => { if (row[st]) hitPad('drums', KIT3[d], t, 0.45, off, out); });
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
  function sampleVoice(id, m, t, vel, ctx, out) {
    const buf = SMP.get(SMP.GM[id], m);
    if (!buf) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hold = !!instOf(id).hold && instOf(id).id === id && buf.duration > 1.2;
    if (hold) { src.loop = true; src.loopStart = buf.duration * 0.45; src.loopEnd = buf.duration * 0.88; }
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2400 + vel * 16000;
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.connect(f); f.connect(g);
    if (pan) { pan.pan.value = ['piano', 'marimba', 'gayageum'].includes(id) ? clamp((m - 66) / 30, -0.4, 0.4) : 0; g.connect(pan); pan.connect(out); } else g.connect(out);
    const level = (SMP_GAIN[id] || 0.9) * vel;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), t + 0.004);
    const natural = hold ? 0 : buf.duration;
    src.start(t);
    const rel = hold ? 0.16 : 0.32;
    let ended = false;
    const voice = {
      stop(at) {
        if (ended) return; ended = true;
        const s = Math.max(at, t + 0.02);
        g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0.0001, s, rel / 3);
        try { src.stop(s + rel * 2); } catch (e) { /* 이미 멈춤 */ }
        liveVoices.delete(voice);
      },
    };
    if (natural) { try { src.stop(t + natural + 0.05); } catch (e) { /* 무시 */ } setTimeout(() => liveVoices.delete(voice), Math.max(0, (t - (ctx.currentTime || 0) + natural + 0.2) * 1000)); }
    return voice;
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
    gayageum: (m) => [clamp(3.0 - (m - 40) * 0.045, 1.0, 3.0), 0.9, 0.9962],
  };
  function pluckFor(ctx, kind, m) { const [sec, br, dp] = PLUCK[kind](m); return pluckBuf(ctx, kind + m, hz(m), sec, br, dp); }
  let warmQ = [];
  function prewarm(id) {
    if (!PLUCK[id] || !A) return;
    const i0 = instOf(id);
    warmQ = warmQ.concat(MAJ.map((d) => [id, i0.base + d]));
  }
  setInterval(() => { if (!A) return; for (let n = 0; n < 2 && warmQ.length; n++) { const [k, m] = warmQ.shift(); pluckFor(A.ctx, k, m); } }, 60);

  /* ---------- 합성음 (녹음 소리를 못 받았을 때) ---------- */
  function startNote(id, m, t, vel, ctx, out) {
    const N = nodes();
    const f = hz(m);
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = ['piano', 'marimba', 'gayageum'].includes(id) ? clamp((m - 66) / 30, -0.4, 0.4) : (Math.random() - 0.5) * 0.2; g.connect(pan); pan.connect(out); } else g.connect(out);
    const srcs = [];
    const osc = (type, freq, gain, dest = g, det = 0) => {
      const ox = ctx.createOscillator(); ox.type = type; ox.frequency.value = freq; ox.detune.value = det;
      let dd = dest; if (gain != null) { const og = ctx.createGain(); og.gain.value = gain; og.connect(dest); dd = og; }
      ox.connect(dd); ox.start(t); srcs.push(ox);
      return ox;
    };
    const filt = (type, freq, q = 0.7, dest = g, gainDb = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q; if (gainDb) b.gain.value = gainDb; b.connect(dest); return b; };
    const lp = (freq, q = 0.7) => filt('lowpass', freq, q);
    const vib = (target, depth, rate = 5.5, delay = 0.25) => { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(depth, t + delay + 0.25); l.connect(lg); lg.connect(target); l.start(t); srcs.push(l); };
    const noise = (dest, gain, sec) => { const n = ctx.createBufferSource(); n.buffer = N.noiseBuf; n.loop = true; const ng = ctx.createGain(); ng.gain.value = gain; if (sec) { ng.gain.setValueAtTime(gain, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + sec); } n.connect(ng); ng.connect(dest); n.start(t); if (sec) n.stop(t + sec + 0.02); else srcs.push(n); };
    let rel = 0.12, natural = 0;
    const hold = (attack, level) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * vel), t + attack); };
    const decay = (peak, sec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * vel), t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + sec); natural = sec; };
    const plucked = (kind, gain, color) => {
      const s = ctx.createBufferSource();
      s.buffer = pluckFor(ctx, kind, m);
      s.connect(color ? color(g) : g);
      g.gain.setValueAtTime(gain * vel, t);
      s.start(t); srcs.push(s);
      natural = s.buffer.duration; rel = 0.5;
      return s;
    };

    switch (id) {
      case 'piano': {
        // 두 줄을 살짝 다르게 맞춘 현 + 배음 + 해머 소리
        const sec = clamp(4.2 - (m - 36) * 0.045, 1.1, 4.2);
        const bright = Math.min(9000, f * 9);
        const F = lp(bright, 0.6);
        F.frequency.setValueAtTime(bright, t); F.frequency.exponentialRampToValueAtTime(Math.max(420, f * 1.8), t + sec * 0.55);
        osc('triangle', f, 0.42, F, -1.5); osc('triangle', f, 0.42, F, 1.8);
        osc('sine', f * 2.002, 0.2, F); osc('sine', f * 3.006, 0.09, F); osc('sine', f * 4.012, 0.05, F);
        noise(filt('bandpass', Math.min(6000, f * 5), 1.2), 0.22, 0.035);
        decay(0.44, sec); rel = 0.28; break;
      }
      case 'aguitar': plucked('aguitar', 0.55, (d) => { const b = filt('peaking', 110, 1.2, d, 6); return filt('peaking', 2600, 1, b, 3); }); break;
      case 'gayageum': {
        const s = plucked('gayageum', 0.5, (d) => filt('peaking', 700, 1.5, d, 4));
        s.playbackRate.setValueAtTime(1.018, t); s.playbackRate.linearRampToValueAtTime(1, t + 0.09); vib(s.playbackRate, 0.007, 5.2, 0.2);
        break;
      }
      case 'violin': {
        // 활 소리: 살짝 어긋난 톱니파 셋 + 몸통 공명(포먼트) + 활 긁는 소리
        const top = filt('lowpass', Math.min(7000, f * 6), 0.8);
        const p3 = filt('peaking', 3000, 1.6, top, 4), p2 = filt('peaking', 1300, 1.4, p3, 5), p1 = filt('peaking', 500, 1.2, p2, 5);
        const hp = filt('highpass', 180, 0.7, p1);
        [-7, 0, 6].forEach((dt) => { const ox = osc('sawtooth', f, 0.34, hp, dt); vib(ox.frequency, f * 0.006, 5.6); });
        noise(filt('bandpass', Math.min(5000, f * 4), 2, p1), 0.03);
        hold(0.1, 0.24); rel = 0.2; break;
      }
      case 'daegeum': {
        const ox = osc('sine', f, 0.55); osc('sine', f * 2, 0.18); osc('sine', f * 3, 0.03); vib(ox.frequency, f * 0.005, 5);
        noise(filt('bandpass', f * 2, 1.4), 0.2);
        osc('square', f, 0.14, filt('bandpass', Math.min(5000, f * 3), 3));      // 청 울림
        hold(0.07, 0.32); rel = 0.14; break;
      }
      case 'marimba': {
        osc('sine', f, 0.8); osc('sine', f * 4, 0.1);
        noise(filt('bandpass', f * 6, 2), 0.15, 0.02);
        const bar = filt('peaking', f, 6, g, 6); osc('sine', f * 10, 0.02, bar);
        decay(0.5, clamp(1.4 - (m - 45) * 0.014, 0.4, 1.4)); rel = 0.35; break;
      }
      default: {
        osc('sine', f * 2, 0.7); osc('sine', f * 2 * 3.01, 0.12);
        decay(0.3, 2.2); rel = 0.7;
      }
    }
    let ended = false;
    const voice = {
      stop(at) {
        if (ended) return; ended = true;
        const s = Math.max(at, t + 0.02);
        g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0.0001, s, rel / 3);
        for (const ox of srcs) { try { ox.stop(s + rel * 1.6 + 0.05); } catch (e) { /* 이미 멈춤 */ } }
        liveVoices.delete(voice);
      },
    };
    if (natural) {
      for (const ox of srcs) { try { ox.stop(t + natural + 0.1); } catch (e) { /* 무시 */ } }
      setTimeout(() => liveVoices.delete(voice), (t - ctx.currentTime + natural + 0.2) * 1000);
    }
    return voice;
  }

  /* ---------- 타악 (여덟 칸) ----------
   * 드럼: 킥 · 스네어 · 하이햇 · 열린 햇 · 탐 높게 · 탐 낮게 · 크래시 · 박수
   * 장구: 덩 · 쿵 · 덕 · 기덕 · 더러러러 · 작은 쿵 · 작은 덕 · 작은 덩 */
  function hitPad(id, i, t, vel, ctx, out) {
    const N = nodes();
    const g = ctx.createGain(); g.connect(out);
    const tone = (f0, f1, sec, gain, type = 'sine') => { const ox = ctx.createOscillator(), og = ctx.createGain(); ox.type = type; ox.frequency.setValueAtTime(f0, t); if (f1) ox.frequency.exponentialRampToValueAtTime(f1, t + sec * 0.6); og.gain.setValueAtTime(gain * vel, t); og.gain.exponentialRampToValueAtTime(0.0001, t + sec); ox.connect(og); og.connect(g); ox.start(t); ox.stop(t + sec + 0.02); };
    const nz = (type, freq, sec, gain, q = 0.8, at = t) => { const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = N.noiseBuf; n.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; ng.gain.setValueAtTime(gain * vel, at); ng.gain.exponentialRampToValueAtTime(0.0001, at + sec); n.connect(f); f.connect(ng); ng.connect(g); n.start(at); n.stop(at + sec + 0.02); };
    if (id === 'janggu') {
      const kung = (v = 1) => { tone(110, 62, 0.45, 0.75 * v); nz('lowpass', 300, 0.08, 0.3 * v); };
      const deok = (at = t, v = 1) => { nz('bandpass', 1900, 0.09, 0.5 * v, 1.2, at); const ox = ctx.createOscillator(), og = ctx.createGain(); ox.frequency.value = 430; og.gain.setValueAtTime(0.25 * v * vel, at); og.gain.exponentialRampToValueAtTime(0.0001, at + 0.07); ox.connect(og); og.connect(g); ox.start(at); ox.stop(at + 0.09); };
      if (i === 0) { kung(); deok(); } else if (i === 1) kung(); else if (i === 2) deok();
      else if (i === 3) { deok(t, 0.45); deok(t + 0.075, 1); }
      else if (i === 4) { let at = t, gap = 0.11, v = 0.9; for (let k = 0; k < 6; k++) { deok(at, v); at += gap; gap *= 0.8; v *= 0.82; } }
      else if (i === 5) kung(0.45);
      else if (i === 6) deok(t, 0.42);
      else { kung(0.45); deok(t, 0.42); }
      return;
    }
    switch (i) {
      case 0: tone(150, 42, 0.34, 0.95); nz('lowpass', 900, 0.02, 0.25); break;
      case 1: nz('bandpass', 1800, 0.18, 0.55); tone(190, 150, 0.11, 0.32); nz('highpass', 5000, 0.12, 0.12); break;
      case 2: nz('highpass', 7500, 0.045, 0.3); break;
      case 3: nz('highpass', 6500, 0.38, 0.26); break;
      case 4: tone(260, 180, 0.3, 0.6); break;
      case 5: tone(120, 80, 0.42, 0.7); break;
      case 6: nz('highpass', 4000, 1.4, 0.3); nz('bandpass', 9000, 1.0, 0.2, 2); break;
      default: for (const d of [0, 0.012, 0.026]) nz('bandpass', 1300, 0.09, 0.4, 1.5, t + d);
    }
  }
  /** code: 음(MIDI 번호), 1000 이상이면 타악 칸 (1000 + 칸 번호) */
  function trigger(instId, code, t, vel, out, ctx, sec) {
    if (code >= 1000) { hitPad(instId, code - 1000, t, vel, ctx, out); return null; }
    const v = sampleVoice(instId, code, t, vel, ctx, out) || startNote(instId, code, t, vel, ctx, out);
    if (sec) v.stop(t + sec);
    return v;
  }
  function bump(code, amt, isKick) {
    const bar = code >= 1000 ? [0, 5, 11, 10, 4, 3, 9, 7][(code - 1000) % 8] : clamp(Math.floor((code - 34) / 5.5), 0, 11);
    M.eq[bar] = Math.max(M.eq[bar], 0.35 + amt * 0.65);
    if (isKick) M.level = Math.max(M.level, 0.45 + amt * 0.55);
  }

  /* ---------- 박자 표시(배경음과 같은 박자)와 남겨 둔 연주 ---------- */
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
      const ev = { t: nextTime, hits: [] };
      if (bedGain > 0) {
        for (const s of sources) {
          if (s.kind !== 'npc' || s.muted) continue;      // muted: 버스킹 무대에서 이용자가 연주하는 동안 (js/busking.js)
          s.loop.notes.forEach((row, k) => { if (row[stepIdx]) ev.hits.push([SCALE5[k], bedGain, false]); });
          s.loop.drums.forEach((row, d) => { if (row[stepIdx]) ev.hits.push([1000 + KIT3[d], bedGain, d === 0]); });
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
        const [et, code, dur] = s.rec.ev[s.ptr], at = s.cycle + et;
        if (at > now + LOOK) break;
        s.ptr++;
        if (at < now - 0.05) continue;
        if (n && s.gain > 0.05) trigger(s.rec.inst, code, at, s.gain * 0.85, n.recBus, n.ctx, dur);
        pending.push({ t: at, hits: [[code, s.gain, code === 1000]] });
      }
    }
    pending.sort((a, b) => a.t - b.t);
  }
  setInterval(pump, 30);

  /* ---------- 직접 연주 ---------- */
  const noteOf = (i) => (inst.pads ? 1000 + i : inst.base + MAJ[i]);
  const held = new Map();               // 누르고 있는 칸 (src → {i, m, v, t0})
  function noteOn(src, i, ts) {
    if (held.has(src) || i == null) return;
    const N = nodes();
    const m = noteOf(i), t0 = ts || performance.now();
    let v = null;
    if (N) {
      v = trigger(inst.id, m, N.ctx.currentTime + 0.002, 0.95, N.live, N.ctx);
      if (v) { liveVoices.add(v); if (liveVoices.size > 18) liveVoices.values().next().value.stop(N.ctx.currentTime); }   // 동시에 너무 많이 울리지 않게
    }
    held.set(src, { i, m, v, t0 });
    bump(m, 1, m === 1000);
    M.lastPlay = fakeClock;
    if (M.recording) { M.recBuf.push([+((t0 - M.recT0) / 1000).toFixed(3), m, 0, src]); if (M.recBuf.length >= MAX.recEvents) stopRec(); }
    hooks.onHit();
    floatNote();
    light(i, true);
  }
  function noteOff(src, ts) {
    const h = held.get(src);
    if (!h) return;
    held.delete(src);
    if (![...held.values()].some((o) => o.i === h.i)) light(h.i, false);
    if (!inst.hold) return;                                 // 한 번 울리는 악기는 떼어도 자연스럽게 사라진다
    const dur = Math.max(0.08, ((ts || performance.now()) - h.t0) / 1000);
    if (M.recording) for (let k = M.recBuf.length - 1; k >= 0; k--) if (M.recBuf[k][3] === src) { M.recBuf[k][2] = +dur.toFixed(3); break; }
    const N = nodes();
    if (N && h.v) h.v.stop(N.ctx.currentTime + 0.01);
  }
  function allOff() { for (const src of [...held.keys()]) noteOff(src); }

  /* ---------- 녹음 → 이 자리에 남기기 ---------- */
  let recTimer = null, recTick = null;
  function startRec() {
    allOff();
    M.recording = true; M.recBuf = []; M.recT0 = performance.now(); M.take = null;
    recTimer = setTimeout(stopRec, MAX.recSec * 1000);
    recTick = setInterval(syncRow, 250);
    syncRow();
  }
  function stopRec() {
    if (!M.recording) return;
    clearTimeout(recTimer); clearInterval(recTick);
    allOff();
    M.recording = false;
    const ev = M.recBuf.sort((a, b) => a[0] - b[0]).map((e) => e.slice(0, 3));
    if (ev.length) {
      const first = ev[0][0];
      ev.forEach((e) => { e[0] = +(e[0] - first).toFixed(3); });
      const end = Math.max(...ev.map((e) => e[0] + (e[1] >= 1000 ? 0.3 : Math.max(e[2], 0.6))));
      M.take = { inst: inst.id, len: +Math.max(1, Math.ceil(end / STEP) * STEP).toFixed(3), ev };
    }
    syncRow();
  }
  function placeTake() {
    if (!M.take) return;
    if (save.recs.length >= MAX.recs) { hooks.toast(`남길 수 있는 연주는 ${MAX.recs}곳까지입니다. 하나를 거두고 다시 남겨 주세요`); return; }
    const p = hooks.playerPos();
    const rec = { id: 'r' + Date.now(), v: REC_VER, ...M.take, x: +p.x.toFixed(2), z: +p.z.toFixed(2), map: hooks.mapId || 'seomyeon' };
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
  /** 남긴 연주로 쓸 수 있는 기록인가 (예전 방식·목록에서 빠진 악기는 건너뛴다) */
  const usable = (r) => r && r.v === REC_VER && Array.isArray(r.ev) && r.ev.length && r.len > 0 && INSTRUMENTS.some((i) => i.id === r.inst);

  /* ---------- 광장에 놓인 연주 자리 표시 ---------- */
  const noteTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '52px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 32, 34);
    return new THREE.CanvasTexture(c);
  })();
  function makeMarker(x, z, col) {
    const g = new THREE.Group();
    g.position.set(x, PLACE.y, z);
    const ringM = new THREE.MeshLambertMaterial({ color: col });          // 바닥의 고리: 빛을 내지 않는다
    add(g, new THREE.TorusGeometry(1.5, 0.07, 6, 40), ringM, 0, 0.05, 0, { rx: Math.PI / 2 });
    if (hooks.markerDisc !== false) add(g, new THREE.CylinderGeometry(1.45, 1.45, 0.04, 32), mat(0x2a2e3a), 0, 0.02, 0, { recv: true });      // 맵이 자기 무대 바닥을 쓰면 끈다 (서면은 그대로)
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
  save.recs.forEach((r) => { if (usable(r) && (r.map || 'seomyeon') === (hooks.mapId || 'seomyeon')) addSource('rec', r); });      // 남긴 연주는 그 맵에서만 울린다

  /* ---------- 누를 때 머리 위로 떠오르는 작은 음표 ---------- */
  const floats = [];
  function floatNote() {
    let f = floats.find((q) => q.t >= 1);
    if (!f) {
      if (floats.length >= 8) return;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false }));
      sp.scale.setScalar(0.42); scene.add(sp);
      f = { sp, t: 1 }; floats.push(f);
    }
    const p = hooks.playerPos();
    f.t = 0; f.x = p.x + (Math.random() - 0.5) * 0.5; f.z = p.z + (Math.random() - 0.5) * 0.5; f.y = p.y + 2.25;
    f.sp.material.color.setHex(inst.color).lerp(new THREE.Color(0xffffff), 0.35);
  }

  /* ---------- 연주 창 ---------- */
  const dock = document.getElementById('dock');
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const btn = (label, cls, fn) => { const b = el('button', cls || 'chip', label); b.type = 'button'; b.onclick = fn; return b; };
  let cells = [], recBtn = null, placeBtn = null, loadEl = null;
  function light(i, on) { const c = cells[i]; if (!c) return; c.classList.toggle('on', on); if (on) { c.classList.remove("hit"); void c.getBoundingClientRect(); c.classList.add("hit"); } }
  function syncRow() {
    if (!recBtn) return;
    const sec = M.recording ? Math.min(MAX.recSec, (performance.now() - M.recT0) / 1000) : 0;
    recBtn.textContent = M.recording ? `■ 멈춤 (${Math.floor(sec)}초 / ${MAX.recSec}초)` : '● 녹음';
    recBtn.classList.toggle('on', M.recording);
    placeBtn.disabled = !M.take || M.recording;
    placeBtn.textContent = M.take && !M.recording ? `이 자리에 남기기 (${M.take.len.toFixed(1)}초)` : '이 자리에 남기기';
  }
  function renderDock() {
    if (!M.open) return;
    dock.innerHTML = '';
    dock.classList.remove('pro', 'mini');
    const head = el('div', 'dock-head');
    head.append(el('b', '', `${inst.icon} ${inst.name}`), loadEl = el('span', 'mk-load'), el('span', 'grow'), btn('닫기', 'dock-x', () => M.close()));
    const pick = el('div', 'mk-insts');
    for (const it of INSTRUMENTS) { const c = btn(it.name, 'chip' + (it.id === inst.id ? ' on' : ''), () => { if (it.id !== inst.id) hooks.onInstrument(it.id); }); c.dataset.id = it.id; pick.appendChild(c); }
    const b = board(inst);
    cells = b.cells;
    bindBoard(b.svg);
    const hint = el('p', 'mk-hint', inst.pads ? `A부터 K까지, ${inst.name} 소리 여덟 가지.` : 'A부터 K까지, 도레미파솔라시도.');
    const row = el('div', 'dock-row');
    recBtn = btn('● 녹음', 'btn', () => (M.recording ? stopRec() : startRec()));
    placeBtn = btn('이 자리에 남기기', 'btn red', placeTake);
    row.append(recBtn, placeBtn);
    dock.append(head, pick, b.svg, hint, row);
    const mine = save.recs.filter((r) => usable(r));
    if (mine.length) {
      const box = el('div', 'dock-mine');
      box.appendChild(el('span', 'muted', `남긴 연주 ${mine.length}/${MAX.recs}`));
      mine.forEach((r, k) => box.appendChild(btn(`${k + 1}. ${instOf(r.inst).name} 거두기`, 'chip', () => removeRec(r.id))));
      dock.appendChild(box);
    }
    syncRow();
    for (const h of held.values()) light(h.i, true);
  }
  /** 손가락·마우스: 칸을 누르면 그 칸, 누른 채 옆으로 밀면 지나가는 칸마다 소리가 난다 (여러 손가락 동시에) */
  function bindBoard(svg) {
    const at = new Map();
    const pick = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY); const c = t && t.closest ? t.closest('.cell') : null; return c && svg.contains(c) ? +c.dataset.i : null; };
    const srcOf = (e, i) => 'p' + e.pointerId + ':' + i;
    svg.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const i = pick(e);
      at.set(e.pointerId, i);
      if (i != null) noteOn(srcOf(e, i), i, e.timeStamp);
      try { svg.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    });
    svg.addEventListener('pointermove', (e) => {
      if (!at.has(e.pointerId)) return;
      const i = pick(e), cur = at.get(e.pointerId);
      if (i === cur) return;
      if (cur != null) noteOff(srcOf(e, cur), e.timeStamp);
      if (i != null) noteOn(srcOf(e, i), i, e.timeStamp);
      at.set(e.pointerId, i);
    });
    const end = (e) => { const cur = at.get(e.pointerId); if (cur != null) noteOff(srcOf(e, cur), e.timeStamp); at.delete(e.pointerId); };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  M.setInstrument = (id) => { allOff(); inst = instOf(id); preloadInst(); if (M.open) renderDock(); };
  M.inst = () => inst;
  M.openDock = () => { M.open = true; dock.classList.remove('hidden'); document.body.classList.add('docked'); renderDock(); };
  M.close = () => {
    if (M.recording) stopRec();
    allOff();
    M.open = false; dock.classList.add('hidden'); document.body.classList.remove('docked');
  };
  /** 자판 누름. 처리했으면 true. 연주 창이 열려 있는 동안 A~K 는 악기가 되고, 다른 글자 자판은 걷기에 쓰지 않는다 (방향키로 걷는다) */
  M.keyDown = (e) => {
    if (!M.open || e.ctrlKey || e.metaKey || e.altKey) return false;
    const i = KEY_CODES.indexOf(e.code);
    if (i >= 0) { if (!e.repeat) noteOn(e.code, i, e.timeStamp); return true; }
    return e.code.startsWith('Key') && e.code !== 'KeyM';
  };
  M.keyUp = (e) => {
    if (!M.open) return false;
    if (KEY_CODES.includes(e.code)) { noteOff(e.code, e.timeStamp); return true; }
    return false;
  };
  window.addEventListener('blur', () => { if (M.open) allOff(); });
  M.performAt = () => (M.open && fakeClock - M.lastPlay < 6 ? hooks.playerPos() : null);
  M.sources = sources;
  M.state = () => ({ inst: inst.id, held: [...held.values()].map((h) => h.m), recording: M.recording, take: M.take ? M.take.ev.length : 0, bedGain });

  M.update = (dt, pos) => {
    listener = pos;
    fakeClock += dt;
    const n = nodes();
    const now = n ? n.ctx.currentTime : fakeClock;
    if (loadEl && M.open) { const p = inst.pads ? 1 : SMP.progress(SMP.GM[inst.id], inst.lo, inst.hi); loadEl.textContent = p < 1 ? `악기 소리 받는 중 ${Math.round(p * 100)}%` : ''; }
    M.level = Math.max(0, M.level - dt * 3.2);
    for (let i = 0; i < M.eq.length; i++) M.eq[i] = Math.max(0.04, M.eq[i] - dt * 2.4);
    while (pending.length && pending[0].t <= now) {
      const ev = pending.shift();
      for (const [code, amt, kick] of ev.hits) bump(code, amt, kick);
    }
    M.bedLevel = bedGain * M.level;
    M.phase = ((now / STEP) % 2) / 2;
    for (const f of floats) {
      if (f.t >= 1) { f.sp.visible = false; continue; }
      f.t = Math.min(1, f.t + dt * 0.9);
      f.sp.visible = true;
      f.sp.position.set(f.x + Math.sin(f.t * 7) * 0.12, f.y + f.t * 1.1, f.z);
      f.sp.material.opacity = Math.sin(f.t * Math.PI) * 0.95;
    }
    for (const s of sources) {
      const act = s.kind === 'npc' ? (s.muted ? 0 : bedGain > 0.05 ? 1 : 0.3) : (s.gain > 0.3 ? 1 : 0.4);
      for (const nt of s.marker.notes) {
        nt.t = (nt.t + dt * 0.35) % 1;
        nt.s.position.set(Math.sin(nt.t * 9 + s.x) * 0.5, 1.4 + nt.t * 2.4, Math.cos(nt.t * 7) * 0.4);
        nt.s.material.opacity = Math.sin(nt.t * Math.PI) * 0.9 * act;
      }
    }
  };
  return M;
}
