/**
 * 기기에 맞는 화질 단계. 그래픽 성능이 낮은 기기(내장 그래픽, 메모리 1GB 안팎의 그래픽카드, 휴대폰)는 '가벼운 단계'로 연다.
 *
 * 왜 필요한가: 3D 모델 23종의 그림(색 + 요철 + 거칠기, 각 2K)만 800MB 가 넘는다. 그래픽 메모리가 1GB 인 카드에서는
 * 다 올리지 못해 화면이 심하게 끊긴다 (구형 지포스 GT 계열에서 확인). 가벼운 단계에서는 그림을 1K 로 줄이고
 * 요철·거칠기 그림을 쓰지 않아 그림 메모리가 1/5 이하가 된다.
 *
 * 단계를 정하는 순서: 주소의 ?q=high 또는 ?q=light → 지난번에 느려서 기억해 둔 값 → 그래픽카드 이름과 화면 크기.
 */
const KEY = 'hwahyemok.seomyeon.light';
const asked = new URLSearchParams(location.search).get('q');

function gpuName() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    const e = gl.getExtension('WEBGL_debug_renderer_info'), s = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '';
    const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
    return s || '';
  } catch (err) { return ''; }
}
/* 성능이 낮은 그래픽: 인텔 내장, 지포스 GT 계열·MX·구형 노트북용, AMD 내장, 휴대폰 칩, 소프트웨어 렌더링 */
const WEAK = /Intel|GeForce GT[ X]?[ -]?\d{3}|GeForce MX|GeForce \d{3}M|Radeon\(TM\) Graphics|Radeon (HD|R[2-7])|Vega \d|Mali|Adreno|PowerVR|Apple A\d|SwiftShader|llvmpipe|Basic Render/i;

const gpu = gpuName();
let remembered = false;
try { remembered = localStorage.getItem(KEY) === '1'; } catch (err) { /* 저장소를 못 쓰면 기억 없이 간다 */ }
const smallScreen = Math.min(screen.width || 9999, screen.height || 9999) < 700;
const light = asked === 'light' ? true : asked === 'high' ? false : remembered || WEAK.test(gpu) || smallScreen;

export const QUALITY = {
  light, gpu,
  texMax: light ? 1024 : 0,          // 모델 그림의 가장 긴 변 (0 은 원본 그대로)
  detailMaps: !light,                // 요철·거칠기 그림을 쓸지
  msaa: light ? 0 : 4,               // 계단 현상 줄이기 (화면 전체 메모리를 네 배로 쓴다)
  prMax: light ? 1 : 2,              // 화면 배율 상한
  shadow: light ? 1024 : 2048,
  personNear: light ? 5 : 13,        // 이 거리 안의 시민만 자세한 모델로
  buildingNear: light ? 60 : 78,     // 이 거리 안의 건물만 자세한 모델로
  atlas: light ? 512 : 768,          // 먼 건물 상자 그림의 한 칸 폭 (예전 256 / 384 는 건물이 흐릿했다. 그리는 양은 같고 그림 메모리만 는다)
};

/** 다음 접속부터 가벼운 단계로 열게 기억한다 (높은 단계에서 계속 느릴 때 main.js 가 부른다) */
export function rememberLight() { try { localStorage.setItem(KEY, '1'); } catch (err) { /* 무시 */ } }

function shrink(t, max) {
  const im = t && t.image;
  if (!im || !max || Math.max(im.width, im.height) <= max) return;
  const k = max / Math.max(im.width, im.height), c = document.createElement('canvas');
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  if (im.close) im.close();          // 원본 그림은 메모리에서 내린다
  t.image = c; t.needsUpdate = true;
}
/** 모델에서 읽은 재질의 그림을 이 기기의 단계에 맞춘다 (그래픽카드에 올리기 전에 부른다) */
export function slim(material) {
  if (!QUALITY.light || !material) return material;
  shrink(material.map, QUALITY.texMax);
  for (const k of ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
    const t = material[k];
    if (t) { if (t.image && t.image.close) t.image.close(); t.dispose(); material[k] = null; }
  }
  return material;
}
