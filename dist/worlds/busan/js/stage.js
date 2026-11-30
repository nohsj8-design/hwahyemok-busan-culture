import * as THREE from 'three';

/**
 * 버스킹 무대 바닥 (새 맵이 고른다. 서면은 예전 검은 원판을 자기 props.js 에서 그대로 쓴다).
 *  - 'deck'  : 나무 판재 원형 데크 + 가장자리를 따라 은은한 따뜻한 빛 테두리
 *  - 'stone' : 밝은 돌 원판 + 빛 테두리
 * makeStageFloor(scene, { x, z, y, r, style }) → 만든 묶음 (맵이 합쳐 그리기 목록에 넣어도 된다)
 */
let deckTex = null, stoneTex = null;
function planks() {
  if (deckTex) return deckTex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  let s = 17; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {      // 판재 16줄: 판마다 색을 조금씩 다르게, 사이에 어두운 줄눈
    const y = i * 32, h = 30, base = 150 + r() * 40;
    g.fillStyle = `rgb(${base},${base * 0.72 | 0},${base * 0.48 | 0})`; g.fillRect(0, y, 512, h);
    for (let k = 0; k < 14; k++) {      // 결
      g.strokeStyle = `rgba(70,40,18,${0.08 + r() * 0.18})`; g.lineWidth = 0.6 + r() * 1.4;
      const yy = y + 2 + r() * (h - 4); g.beginPath(); g.moveTo(0, yy);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, yy + Math.sin(x * 0.02 + k) * 1.5);
      g.stroke();
    }
    g.fillStyle = 'rgba(30,18,10,0.85)'; g.fillRect(0, y + h, 512, 2);
    const cut = (r() * 512) | 0; g.fillRect(cut, y, 2, h);      // 판 이음매
  }
  deckTex = new THREE.CanvasTexture(c); deckTex.colorSpace = THREE.SRGBColorSpace; deckTex.anisotropy = 4;
  return deckTex;
}
function stone() {
  if (stoneTex) return stoneTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c9c2b6'; g.fillRect(0, 0, 256, 256);
  let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) { const v = 150 + r() * 90; g.fillStyle = `rgba(${v},${v * 0.96 | 0},${v * 0.9 | 0},0.35)`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
  stoneTex = new THREE.CanvasTexture(c); stoneTex.colorSpace = THREE.SRGBColorSpace; stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.repeat.set(3, 3);
  return stoneTex;
}

export function makeStageFloor(scene, { x, z, y = 0, r = 3, style = 'deck', glow = 0xffc488 }) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const top = style === 'deck'
    ? new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.7, color: 0xffffff })
    : new THREE.MeshStandardMaterial({ map: stone(), roughness: 0.6, color: 0xffffff });
  const h = style === 'deck' ? 0.08 : 0.06;      // 낮게 (연주자 발이 데크에 묻히지 않게)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.05, h, 48), [new THREE.MeshStandardMaterial({ color: style === 'deck' ? 0x4a3020 : 0x8f8a82, roughness: 0.8 }), top, top]);
  disc.position.y = h / 2; disc.receiveShadow = true; disc.castShadow = false;
  g.add(disc);
  // 가장자리 빛 테두리: 바닥 바로 위 가는 띠가 따뜻하게 빛난다 (빛 번짐이 살짝 걸리는 밝기)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.12, 0.035, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(1.25) }));
  rim.position.y = h + 0.01;
  g.add(rim);
  scene.add(g);
  return g;
}
