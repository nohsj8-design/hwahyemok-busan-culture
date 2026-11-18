import * as THREE from 'three';
import { mergeStatic } from './batch.js?v=5c021a3066af';

/**
 * 자유 벽 3개를 갤러리 벽으로 (js/photos.js 가 ?art=v2 일 때 부른다). props.js 는 고치지 않는다 (만들어진 벽을 찾아 재질과 장식만 바꾼다).
 *
 * 왜: 무늬 없는 흰 상자(9.4×3.5m)라 밤 조명 아래 뒷면은 '회색 상자', 앞면은 빈 액자 칸이 '흰 상자'처럼 보였다 (2026-11-16 확인).
 * 바꾸는 것:
 *   - 뒷면: 화혜목 공식 패턴 '인디 거리'(assets/patterns/indie-street.jpg) 벽화.
 *     사이트의 종이·코랄·먹색 토큰과 같은 그림이라 광장과 사이트가 한 브랜드로 이어진다. 그림에 글자는 없다.
 *   - 앞면: 따뜻한 회벽 색. 옆·위: 짙은 금속. 양옆 기둥과 아래 받침을 더해 '설치물'로 보이게.
 *   - 액자: 검은 테 + 크림색 안쪽 판 (그림이 걸리면 그 위에 덮인다, art.js 의 자리는 그대로).
 *   - 액자마다 위에서 내려 비추는 갤러리 조명 (빛 번짐 판, 더하기 혼합) + 작은 조명 머리.
 * 그림을 거는 기능(액자 자리, 정류장)은 건드리지 않는다.
 */
const load = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });

function washTexture() {      // 위에서 비춘 빛: 위가 밝고 아래로 부채꼴로 옅어진다
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 0, 4, 64, 40, 230);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export async function restyleWalls(scene) {
  const walls = [];
  scene.traverse((o) => { const p = o.geometry && o.geometry.parameters; if (o.isMesh && o.geometry.type === 'BoxGeometry' && p.width === 9.4 && p.height === 3.5 && Math.abs(p.depth - 0.36) < 1e-6) walls.push(o); });
  if (!walls.length) return { walls: 0 };
  const img = await load('assets/patterns/indie-street.jpg');
  const mural = new THREE.Texture(img); mural.colorSpace = THREE.SRGBColorSpace; mural.wrapS = mural.wrapT = THREE.RepeatWrapping; mural.anisotropy = 4;
  mural.repeat.set(9.4 / 3.6, 3.5 / 3.6); mural.needsUpdate = true;      // 패턴 한 장 = 3.6m (그림 안의 점·조각이 사람 키 정도로 보이게)

  const metal = new THREE.MeshLambertMaterial({ color: 0x2a2d33 });
  const plaster = new THREE.MeshLambertMaterial({ color: 0xd8d1c4 });
  const back = new THREE.MeshLambertMaterial({ map: mural, color: 0xd6d0c4 });      // 밤이라 종이색을 조금 누른다
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x17181b });
  const matMat = new THREE.MeshLambertMaterial({ color: 0xece4d2, emissive: 0xfff0d8, emissiveIntensity: 0.22 });      // 위 조명을 받은 크림색 (밤빛만 받으면 회보라 빈 화면처럼 보였다)
  const lampMat = new THREE.MeshLambertMaterial({ color: 0x1b1d22, emissive: 0xffe2b8, emissiveIntensity: 0 });
  const washMat = new THREE.MeshBasicMaterial({ map: washTexture(), color: 0xffd6a0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  for (const w of walls) {
    const g = w.parent;
    // 상자 면 순서: +x, -x, +y, -y, +z(앞, 광장 가운데 쪽), -z(뒤)
    w.material = [metal, metal, metal, metal, plaster, back];
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.22, 3.75, 0.52), metal, sx * 4.81, 1.87, 0);      // 양옆 기둥
    add(new THREE.BoxGeometry(9.86, 0.24, 0.56), metal, 0, 0.12, 0);      // 받침
    // 액자: 검은 테 + 크림색 안쪽 판, 위에 작은 조명 머리와 빛 번짐
    g.children.forEach((c) => {
      const p = c.geometry && c.geometry.parameters;
      if (!(c.isMesh && c.geometry.type === 'BoxGeometry' && p.width === 2.0 && p.height === 2.0)) return;
      c.material = frameMat;
      add(new THREE.PlaneGeometry(1.82, 1.82), matMat, c.position.x, c.position.y, 0.212).castShadow = false;
      const lamp = add(new THREE.BoxGeometry(0.34, 0.08, 0.3), lampMat, c.position.x, 3.12, 0.33);
      lamp.castShadow = false;
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.1), washMat);
      wash.position.set(c.position.x, 3.1 - 1.55, 0.2); wash.renderOrder = 3; g.add(wash);
    });
  }
  lampMat.emissiveIntensity = 1.6;
  const merged = mergeStatic(scene, walls.map((w) => w.parent), 'gallery');      // 움직이지 않는 장식은 재질별로 합쳐 그리기를 줄인다 (그림이 걸릴 자리는 숨겨져 있어 합치지 않는다)
  return { walls: walls.length, merged };
}
