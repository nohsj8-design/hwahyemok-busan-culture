/*
 * 실제 악기 녹음 소리(샘플).
 * 출처: FluidR3_GM 사운드폰트를 음 하나씩 mp3 로 렌더링한 MIDI.js Soundfonts (Benjamin Gleitzman)
 *   - 사운드폰트 라이선스: Creative Commons Attribution 3.0 (출처만 밝히면 상업적 이용·변경 모두 자유)
 *   - 저장소: https://github.com/gleitz/midi-js-soundfonts  (변환 코드는 MIT)
 *   - 파일은 jsDelivr CDN 으로 받는다. 음마다 따로 된 파일이라 고른 악기의 음역만 받는다.
 */
const BASE = 'https://cdn.jsdelivr.net/gh/gleitz/midi-js-soundfonts@gh-pages/FluidR3_GM/';
export const CREDIT = '악기 소리: FluidR3_GM 사운드폰트 (CC BY 3.0), MIDI.js Soundfonts (Benjamin Gleitzman) 변환본';

/** 광장 악기 → General MIDI 악기 이름. null 이면 합성음을 쓴다 */
export const GM = {
  piano: 'acoustic_grand_piano', epiano: 'electric_piano_1', organ: 'drawbar_organ', synth: 'lead_2_sawtooth', pad: 'pad_2_warm',
  aguitar: 'acoustic_guitar_steel', eguitar: 'electric_guitar_clean', bass: 'electric_bass_finger',
  violin: 'violin', cello: 'cello', gayageum: 'koto',
  flute: 'flute', daegeum: 'shakuhachi', trumpet: 'trumpet', sax: 'alto_sax',
  marimba: 'marimba', musicbox: 'music_box',
  drums: null, janggu: null,
  // 주법에 따라 바꿔 쓰는 소리
  pizz: 'pizzicato_strings', mutedTrumpet: 'muted_trumpet',
};
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const fileOf = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1) + '.mp3';

const cache = new Map();      // `${gm}:${m}` → AudioBuffer
const loading = new Map();    // `${gm}:${m}` → Promise
const failed = new Set();
let active = 0;
const queue = [];
const LIMIT = 6;              // 동시에 받는 파일 수

function pump(ctx) {
  while (active < LIMIT && queue.length) {
    const { key, url, res } = queue.shift();
    active++;
    fetch(url)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((ab) => ctx.decodeAudioData(ab))
      .then((buf) => { cache.set(key, buf); res(buf); })
      .catch(() => { failed.add(key); res(null); })
      .finally(() => { active--; loading.delete(key); pump(ctx); });
  }
}
/** 한 음을 받는다 (이미 있으면 바로) */
export function load(ctx, gm, m) {
  m = Math.max(21, Math.min(108, m));
  const key = gm + ':' + m;
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (failed.has(key)) return Promise.resolve(null);
  if (loading.has(key)) return loading.get(key);
  const p = new Promise((res) => queue.push({ key, url: BASE + gm + '-mp3/' + fileOf(m), res }));
  loading.set(key, p);
  pump(ctx);
  return p;
}
/** 음역 전체를 미리 받는다. 가운데 음부터 받아 자주 쓰는 음이 먼저 준비된다 */
export function preload(ctx, gm, lo, hi) {
  if (!gm) return Promise.resolve();
  const mid = Math.round((lo + hi) / 2), list = [];
  for (let d = 0; d <= hi - lo; d++) { if (mid + d <= hi) list.push(mid + d); if (d && mid - d >= lo) list.push(mid - d); }
  return Promise.all(list.map((m) => load(ctx, gm, m)));
}
export function get(gm, m) { return gm ? cache.get(gm + ':' + Math.max(21, Math.min(108, m))) || null : null; }
/** lo~hi 중 몇 %가 준비됐는지 */
export function progress(gm, lo, hi) {
  if (!gm) return 1;
  let n = 0;
  for (let m = lo; m <= hi; m++) if (cache.has(gm + ':' + Math.max(21, Math.min(108, m))) || failed.has(gm + ':' + m)) n++;
  return n / (hi - lo + 1);
}
