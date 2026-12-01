import * as THREE from 'three';

/*
 * 바닷가 (모든 맵 공통, R04 에 광안리 js/maps/gwangalli/sea.js 에서 옮김). 광안리·해운대가 같이 쓴다.
 *  - buildSea: 그림 파일 없이 코드로 만든 물결(여러 방향 물결의 합)로 면 방향을 흔들고,
 *      하늘 반사(하늘 그라데이션을 같은 식으로 계산, 반사용 장면을 한 번 더 그리지 않아 싸다) + 해 쪽 반짝임 + 멀리는 잔물결을 줄이고 안개색으로 녹인다
 *  - buildFoam: 모래 위를 밀려왔다 빠지는 흰 거품 띠
 *  - buildSand: 마른 모래(밝은 금빛) → 경계 → 젖은 모래(어둡고 하늘을 비춤) + 젖은 모래의 작은 물웅덩이. 모래 결은 코드로 그린 그림
 * 좌표 약속: -z 가 바다, +z 가 육지 (맵이 그 방향으로 놓는다).
 * bend: { x0, k } (R07) 반달 해변. |x| 가 x0 를 넘으면 물가가 k*(|x|-x0)^2 만큼 바다 쪽(-z)으로 휜다. 없으면 곧은 물가 (예전과 같다).
 *   yAt(z, x) 처럼 모래 높이 함수에 x 도 넘긴다 (휜 물가를 아는 맵만 쓰면 된다).
 */
export const bendOf = (bend) => (bend ? (x) => bend.k * Math.max(Math.abs(x) - bend.x0, 0) ** 2 : () => 0);
const bendU = (bend) => ({ value: new THREE.Vector2(bend ? bend.x0 : 1e6, bend ? bend.k : 0) });

/** 하늘 색 셋(sky)과 해 방향으로 바다를 만든다. sky: { top, mid, bot, glow, sun, deep } */
export function buildSea({ level = -0.6, sunDir, sky, fog, size = 9000, waveFar = 450, shore = null, bend = null }) {      // shore: { z, w } 물가(물이 모래와 만나는 z)에서 바다 쪽 w m 까지는 얕아 비친다
  const U = {
    uTime: { value: 0 }, uSun: { value: sunDir.clone().normalize() },
    uSunCol: { value: new THREE.Color(sky.sun) }, uTop: { value: new THREE.Color(sky.top) }, uMid: { value: new THREE.Color(sky.mid) }, uHor: { value: new THREE.Color(sky.bot) },
    uGlow: { value: new THREE.Color(sky.glow) }, uDeep: { value: new THREE.Color(sky.deep) }, uFog: { value: new THREE.Color(fog.color) }, uFogFar: { value: fog.far },
    uWaveFar: { value: waveFar }, uShore: { value: new THREE.Vector2(shore ? shore.z : 1e5, shore ? shore.w : 1) }, uBend: bendU(bend),
  };
  const m = new THREE.ShaderMaterial({
    uniforms: U, fog: false, transparent: !!shore, depthWrite: !shore,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uSun, uSunCol, uTop, uMid, uHor, uGlow, uDeep, uFog; uniform float uFogFar, uWaveFar; uniform vec2 uShore, uBend; varying vec3 vW;
      float bendZ(float x){ return uBend.y * pow(max(abs(x) - uBend.x, 0.0), 2.0); }

      vec3 skyCol(vec3 r) {
        float h = max(r.y, 0.0);
        vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.18, h));
        c = mix(c, uTop, smoothstep(0.12, 0.8, h));
        float s = max(dot(normalize(r.xz + 1e-5), normalize(uSun.xz)), 0.0);
        c += uGlow * pow(s, 4.0) * exp(-h * 9.0) * 0.9;
        return c;
      }
      // 여러 방향 물결의 기울기 합 (방향, 파장, 속도를 조금씩 다르게)
      vec2 waves(vec2 p, float t, float fade) {
        vec2 g = vec2(0.0);
        const int N = 6;
        float L[6]; L[0] = 9.0; L[1] = 5.7; L[2] = 3.3; L[3] = 2.1; L[4] = 1.3; L[5] = 0.8;
        float A[6]; A[0] = 0.10; A[1] = 0.075; A[2] = 0.055; A[3] = 0.04; A[4] = 0.03; A[5] = 0.022;
        for (int i = 0; i < N; i++) {
          float a = float(i) * 1.7 + 0.4;
          vec2 d = vec2(cos(a), sin(a) * 0.6 - 0.7);      // 대체로 해변 쪽(+z)으로 밀려온다
          d = normalize(d);
          float k = 6.2831 / L[i], w = sqrt(9.8 * k);
          float ph = dot(d, p) * k - w * t;
          float f = fade * clamp(1.0 - float(i) * 0.12, 0.2, 1.0);
          g += d * cos(ph) * A[i] * k * f;
        }
        return g;
      }
      void main() {
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        float fade = clamp(1.0 - dist / uWaveFar, 0.0, 1.0); fade *= fade;      // 멀리는 잔물결을 줄여 자글거리지 않게
        vec2 g = waves(vW.xz, uTime, fade) * 0.55 + waves(vW.xz * 0.21 + 3.0, uTime * 0.5, clamp(1.0 - dist / 2600.0, 0.0, 1.0)) * 0.35;
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float cosT = max(dot(n, V), 0.0);
        float fres = 0.02 + 0.98 * pow(max(1.0 - cosT, 0.0), 5.0);      // R11: 음수의 거듭제곱(NaN) 막기
        vec3 r = reflect(-V, n); r.y = abs(r.y);
        vec3 refl = skyCol(r);
        float sd = max(dot(r, uSun), 0.0);
        vec3 spec = uSunCol * (pow(sd, 1400.0) * 10.0 + pow(sd, 220.0) * 0.35);      // 해 쪽 반짝임 (가까운 물결일수록 잘게 부서진다)
        spec *= mix(uShore.x > 1e4 ? 1.0 : 0.12, 1.0, smoothstep(10.0, 70.0, dist));      // 발밑 가까운 물의 반짝임은 줄인다 (빛 번짐이 모래까지 하얗게 덮지 않게)
        vec3 body = uDeep * (0.55 + 0.45 * max(uSun.y, 0.0));
        vec3 col = mix(body, refl, clamp(fres * 1.15, 0.0, 1.0)) + spec;
        float fogK = clamp(dist / uFogFar, 0.0, 1.0);
        col = mix(col, uFog, pow(fogK, 1.6) * 0.85);
        float shallow = smoothstep(uShore.x + 0.2, uShore.x - uShore.y, vW.z + bendZ(vW.x) + (g.x + g.y) * 0.8);      // 물가 쪽은 얕아 모래가 비친다 (물결 따라 경계가 흔들린다)
        gl_FragColor = vec4(col, mix(0.0, 1.0, shallow));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1).rotateX(-Math.PI / 2), m);
  mesh.position.y = level;
  mesh.renderOrder = -0.2;
  return { mesh, U, update(dt) { U.uTime.value += dt; } };
}

/**
 * 해변 거품: 모래 비탈 위에 얹는 띠. 파도 끝선이 밀려 올라왔다가 빠지고, 지나간 자리에 옅은 거품 무늬가 남는다.
 * yAt(z): 모래 높이. z0~z1: 띠 범위 (바다 쪽 → 모래 쪽). color: 거품 색 (노을은 살짝 주황, 낮은 흰색)
 */
export function buildFoam({ x0 = -180, x1 = 180, z0 = -56, z1 = -42, yAt, color = [1.0, 0.94, 0.88], bright = 1.05, bend = null, breakup = [0.45, 0.25, 0.75] }) {      // breakup: 끝선이 끊기는 [잦기, 시작, 끝] (R08 광안리는 길게 이어지게)
  const bz = bendOf(bend), nx = bend ? 180 : 90, nz = 24, geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - bz(x); p.setZ(i, z); p.setY(i, yAt(z, x) + 0.025); }      // 휜 물가를 따라 띠를 옮긴다
  const U = { uTime: { value: 0 }, uZ0: { value: z0 }, uZ1: { value: z1 }, uCol: { value: new THREE.Vector3(...color).multiplyScalar(bright) }, uBend: bendU(bend), uBrk: { value: new THREE.Vector3(...breakup) } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime, uZ0, uZ1; uniform vec3 uCol, uBrk; uniform vec2 uBend; varying vec3 vW;
      float bendZ(float x){ return uBend.y * pow(max(abs(x) - uBend.x, 0.0), 2.0); }

      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float x = vW.x, z = vW.z + bendZ(vW.x), t = uTime;
        float ph = t * 0.42 + sin(x * 0.013) * 1.4 + sin(x * 0.031 + 1.7) * 0.6;      // 파도마다 들어오는 때가 조금씩 다르다
        float run = 0.5 + 0.5 * sin(ph);                                               // 0: 빠짐, 1: 가장 높이 밀려옴
        float edge = mix(uZ0 + 6.0, uZ1 - 1.0, run * run) + (noise(vec2(x * 0.11, t * 0.07)) - 0.5) * 2.2 + (noise(vec2(x * 0.5, 3.0)) - 0.5) * 0.6;      // 파도 끝선 (자로 그은 듯 곧지 않게)
        float d = z - edge;
        float line = smoothstep(0.22, 0.0, abs(d + 0.08)) * smoothstep(-1.2, -0.05, d);  // 끝선의 가는 흰 띠
        float lace = noise(vec2(x * 0.7, z * 1.6 + t * 0.3)) * noise(vec2(x * 2.3 - t * 0.2, z * 3.1));
        float behind = smoothstep(0.0, -5.0, d) * smoothstep(0.38, 0.7, lace) * 0.16;    // 끝선 뒤(바다 쪽) 레이스 같은 거품
        float a = clamp(line * smoothstep(uBrk.y, uBrk.z, noise(vec2(x * uBrk.x, t * 0.5))) + behind, 0.0, 1.0);      // 끝선이 군데군데 끊긴다
        a *= smoothstep(uZ0, uZ0 + 3.0, z);
        gl_FragColor = vec4(uCol * 0.92, a * 0.5);
      }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.renderOrder = 1;
  return { mesh, update(dt) { U.uTime.value += dt; } };
}

/** 모래 질감: 고운 알갱이 + 바람결 물결무늬 (코드로 그린다, 내려받기 없음) */
export function sandTexture(base = '#ead6b0') {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  let sd = 3; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {      // 바람결 물결
    const y0 = r() * S, amp = 6 + r() * 10;
    g.strokeStyle = `rgba(160,130,96,${0.035 + r() * 0.03})`; g.lineWidth = 6 + r() * 8;
    g.beginPath(); for (let x = 0; x <= S; x += 16) { const y = y0 + Math.sin(x * 0.03 + i) * amp; if (x) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
  }
  const img = g.getImageData(0, 0, S, S), p = img.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 34; p[i] += n; p[i + 1] += n * 0.9; p[i + 2] += n * 0.75; }      // 알갱이
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/**
 * 모래사장 판. yAt(z): 높이 (바다 쪽으로 낮아진다). wetZ: 젖은 모래가 시작하는 z (이보다 바다 쪽은 젖음).
 * sky: { hor, mid, glow, sunDir } 젖은 모래·물웅덩이가 비추는 하늘 (빛을 따로 계산하지 않고 그라데이션으로)
 * tint: 마른 모래 색, wetMul: 젖은 모래가 얼마나 어두운지, reflect: 젖은 곳이 하늘을 비추는 세기
 */
export function buildSand({ w = 420, z0 = -88, z1 = 2, yAt, wetZ = -43.5, tint = 0xffe6bc, base, repeat = [42, 9], wetMul = 0.5, wetTint = [0.86, 0.8, 0.94], reflect = 0.35, puddles = true, specWet = 0.3, sky, bend = null, x0: sx0 = null, x1: sx1 = null }) {      // x0·x1: 모래가 놓이는 x 범위 (없으면 가운데 w)      // specWet: 젖은 모래의 해 반짝임 세기
  const tex = sandTexture(base); tex.repeat.set(...repeat);
  const bz = bendOf(bend), W = sx0 != null ? sx1 - sx0 : w;
  const geo = new THREE.PlaneGeometry(W, z1 - z0, Math.min(bend ? 220 : 140, Math.round(W / 3)), Math.round((z1 - z0) / 2)).rotateX(-Math.PI / 2);      // 높이는 z 로만 바뀌어 가로는 성기게 (휜 해변은 휘는 곳을 따라 조금 더 잘게)
  geo.translate(sx0 != null ? (sx0 + sx1) / 2 : 0, 0, (z0 + z1) / 2);
  const sp = geo.attributes.position;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), z = sp.getZ(i) - bz(x); sp.setZ(i, z); sp.setY(i, Math.min(yAt(z, x), 0)); }
  geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: tint, map: tex, roughness: 0.95, metalness: 0 });
  const U = {
    uWetZ: { value: wetZ }, uWetMul: { value: wetMul }, uWetTint: { value: new THREE.Vector3(...wetTint) }, uRefl: { value: reflect }, uPud: { value: puddles ? 1 : 0 }, uSpecWet: { value: specWet },
    uHor: { value: new THREE.Color(sky.hor) }, uMid: { value: new THREE.Color(sky.mid) }, uGlow: { value: new THREE.Color(sky.glow) }, uSunD: { value: new THREE.Vector2(sky.sunDir.x, sky.sunDir.z).normalize() }, uBend: bendU(bend),
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vSW;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vSW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `varying vec3 vSW; uniform float uWetZ, uWetMul, uRefl, uPud, uSpecWet; uniform vec3 uWetTint, uHor, uMid, uGlow; uniform vec2 uSunD, uBend;
      float bendZ(float x){ return uBend.y * pow(max(abs(x) - uBend.x, 0.0), 2.0); }

      float sHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float sNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(sHash(i), sHash(i + vec2(1, 0)), f.x), mix(sHash(i + vec2(0, 1)), sHash(i + vec2(1, 1)), f.x), f.y); }
      float wetK, pudK;
      void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float edgeWob = (sNoise(vSW.xz * vec2(0.09, 0.3)) - 0.5) * 1.6;                       // 경계선이 자로 그은 듯 곧지 않게
        float zz = vSW.z + bendZ(vSW.x) - edgeWob;
        wetK = smoothstep(uWetZ + 0.35, uWetZ - 0.35, zz);                                     // 마른 모래 / 젖은 모래 경계 (분명하게)
        float damp = smoothstep(uWetZ + 3.5, uWetZ + 0.3, zz) * (1.0 - wetK);                   // 경계 바로 위 덜 마른 띠
        pudK = uPud * wetK * smoothstep(0.76, 0.8, sNoise(vSW.xz * vec2(0.16, 0.42) + 7.0)) * smoothstep(uWetZ - 0.8, uWetZ - 2.5, zz);      // 젖은 모래의 얕은 물웅덩이
        float big = sNoise(vSW.xz * 0.045) * 0.6 + sNoise(vSW.xz * 0.13 + 3.0) * 0.4;      // 마른 모래의 넓은 결: 바람에 쓸린 밝은 곳 / 밟혀 그늘진 곳
        diffuseColor.rgb *= mix(0.86 + 0.24 * big, 1.0, wetK);
        diffuseColor.rgb *= mix(vec3(1.0), uWetTint * uWetMul, wetK) * (1.0 - damp * 0.14) * (1.0 - pudK * 0.55);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.62, wetK); roughnessFactor = mix(roughnessFactor, 0.4, pudK);      // 너무 매끄러우면 낮은 해가 젖은 모래 전체에 하얀 번짐을 만든다`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular *= mix(0.06, uSpecWet, wetK);      // 낮은 해를 마주 보면 모래 전체가 하얗게 번진다 → 해 반짝임은 젖은 곳에만 조금`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {      // 젖은 모래·물웅덩이가 하늘을 비춘다 (반사 장면 없이 하늘 그라데이션을 다시 계산)
          vec3 V = normalize(cameraPosition - vSW);
          vec2 rxz = -V.xz; float ry = V.y;
          vec3 sc = mix(uHor, uMid, smoothstep(0.0, 0.3, ry));
          float s = max(dot(normalize(rxz + 1e-5), uSunD), 0.0);
          sc += uGlow * pow(s, 8.0) * exp(-ry * 6.0) * 0.35;
          float fres = 0.08 + 0.6 * pow(max(1.0 - ry, 0.0), 5.0);
          totalEmissiveRadiance += sc * fres * (wetK * uRefl + pudK * 0.5);
        }`);
  };
  m.customProgramCacheKey = () => 'beach-sand';
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true;
  return { mesh, U };
}

/**
 * 모래 위 발자국 (이유 있는 자리에만: 맵이 길·자리를 준다). 발자국 하나 = 작은 판, 전부 합쳐 한 번에 그린다.
 * trails: [{ pts: [[x,z],...], step }] 걸어간 줄,  spots: [{ x, z, r0, r1, n }] 사람들이 서성인 자리 (무대 주변, 계단 앞)
 */
export function buildFootprints({ trails = [], spots = [], yAt, seed = 5, color = 0x6e5040, opacity = 0.55 }) {
  let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  // 발자국 한 짝: 오목하게 눌린 자리(어둡게) + 해 쪽 가장자리 밝은 턱
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128);      // alphaMap 은 밝기를 읽는다: 검정 = 투명, 흰색 = 발자국
  const sole = (dx, dy, a) => { g.beginPath(); g.ellipse(32 + dx, 44 + dy, 17, 30, 0, 0, Math.PI * 2); g.ellipse(32 + dx, 98 + dy, 13, 18, 0, 0, Math.PI * 2); g.fillStyle = `rgba(255,255,255,${a})`; g.fill(); };
  sole(0, 0, 0.9);
  const t = new THREE.CanvasTexture(c);
  const parts = [], base = new THREE.PlaneGeometry(0.13, 0.27).rotateX(-Math.PI / 2);
  const put = (x, z, yaw, side) => {
    const q = base.clone(); q.rotateY(yaw); const ox = Math.cos(yaw) * side * 0.09, oz = -Math.sin(yaw) * side * 0.09;
    q.translate(x + ox, yAt(x, z) + 0.012, z + oz); parts.push(q);
  };
  for (const tr of trails) {
    const step = tr.step || 0.72; let side = 1;
    for (let i = 0; i < tr.pts.length - 1; i++) {
      const [ax, az] = tr.pts[i], [bx, bz] = tr.pts[i + 1], L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
      for (let s = 0; s < L; s += step * (0.9 + r() * 0.2)) { put(ax + (bx - ax) * s / L + (r() - 0.5) * 0.06, az + (bz - az) * s / L, yaw + (r() - 0.5) * 0.25, side); side = -side; }
    }
  }
  for (const sp of spots) {
    for (let i = 0; i < sp.n; i++) {
      const a = r() * Math.PI * 2, rr = sp.r0 + r() * (sp.r1 - sp.r0), x = sp.x + Math.cos(a) * rr, z = sp.z + Math.sin(a) * rr;
      put(x, z, r() * Math.PI * 2, r() < 0.5 ? 1 : -1);
    }
  }
  if (!parts.length) return null;
  const merged = mergeAll(parts);
  const m = new THREE.MeshStandardMaterial({ color, alphaMap: t, transparent: true, opacity, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mesh = new THREE.Mesh(merged, m); mesh.receiveShadow = true; mesh.renderOrder = 1;
  return mesh;
}
function mergeAll(list) {
  let n = 0; for (const q of list) n += q.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  let o = 0;
  for (const q of list) {
    pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3); uv.set(q.attributes.uv.array, o * 2);
    for (const i of q.index.array) idx.push(i + o);
    o += q.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
