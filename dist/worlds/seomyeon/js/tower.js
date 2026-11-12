import * as THREE from 'three';
import { TAU, mat, glowMat, signMat, textTex, add, polar, lerp, mod, setInst, rng, env } from './util.js?v=2dc94ba0912d';
import { R } from './data.js?v=2dc94ba0912d';

import {TOWER_H, TOWER_FRONT_YAW, TOWER_PROFILE as P} from './tower-profile.mjs?v=2dc94ba0912d';
export {TOWER_H, TOWER_FRONT_YAW};
// Photo-informed interpretation; see docs/busan-tower-shape-review.md.
export function buildTower(scene) {
  const g = new THREE.Group();
  g.position.y = R.y;
  scene.add(g);
  // 밝은 콘크리트: 밤에도 읽히되 정면·옆면의 음영은 유지한다
  const white = new THREE.MeshLambertMaterial({ color: 0xf3f2ee, emissive: 0xcbd5e1, emissiveIntensity: 0 });
  const stone = mat(0xdcd6c6), stone2 = mat(0xc8c1b0);
  const bronze = mat(0x6e5631, true);

  /* 기단: 낮은 원형 단 */
  add(g, new THREE.CylinderGeometry(6.6, 6.8, 0.35, 64), stone2, 0, 0.175, 0, { cast: true, recv: true });
  add(g, new THREE.CylinderGeometry(5.6, 5.8, 0.3, 64), stone, 0, 0.5, 0, { cast: true, recv: true });
  const BASE = P.base;

  const core = new THREE.Group();
  core.name='busan-tower-structural-core';
  core.rotation.y=TOWER_FRONT_YAW;g.add(core);
  const profileMesh=(shape,depth,name,angle=0)=>{
    const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:48});
    geo.translate(0,0,-depth/2);
    const mesh=add(core,geo,white,0,BASE,0,{cast:true,recv:true});
    mesh.name=name;mesh.rotation.y=angle;return mesh;
  };
  // Three complete ribbon arches. Section sizes and arch planes are estimates
  // from photographs, not a recovered construction drawing.
  for(const [i,a] of P.arches.entries()){
    const arch=new THREE.Shape();arch.moveTo(-a.radius,0);
    arch.bezierCurveTo(-a.radius,a.height*.59,-a.radius*.57,a.height,0,a.height);
    arch.bezierCurveTo(a.radius*.57,a.height,a.radius,a.height*.59,a.radius,0);
    arch.lineTo(a.radius-a.band,0);
    arch.bezierCurveTo(a.radius-a.band,a.height*.53,a.radius*.48,a.height-a.band,0,a.height-a.band);
    arch.bezierCurveTo(-a.radius*.48,a.height-a.band,-a.radius+a.band,a.height*.53,-a.radius+a.band,0);
    arch.closePath();profileMesh(arch,a.depth,'crossing-arch-'+i,a.angle);
  }
  // A continuous open V, with both broad fins in the same front/back plane.
  // The old offset boxes overlapped and obscured the silhouette.
  const fin=(side,top)=>{
    const h=top-BASE,x=side,shape=new THREE.Shape();
    shape.moveTo(x*.02,P.finRoot);
    shape.bezierCurveTo(x*1.35,10.2,x*2.64,15.45,x*P.topHalfWidth,h);
    shape.lineTo(x*1.55,h);
    shape.bezierCurveTo(x*1.72,16.4,x*1.12,11.15,x*-.10,P.finRoot);
    shape.closePath();return profileMesh(shape,P.panelDepth,side<0?'left-fin':'right-fin');
  };
  fin(-1,TOWER_H-1.05);fin(1,TOWER_H);
  // Oryukdo reads as one light ridge across the V, not dark loose boulders.
  const ridge=new THREE.Shape();ridge.moveTo(-2.15,P.crownY-BASE);
  ridge.lineTo(2.15,P.crownY-BASE);ridge.lineTo(2.15,P.crownY-BASE+.40);
  const peaks=[[2.48,.95],[2.02,.42],[1.48,1.12],[.94,.48],[.40,.92],[-.14,.40],[-.66,1.08],[-1.18,.47],[-1.73,.96],[-2.16,.42],[-2.60,.88],[-2.15,.40]];
  for(const [x,h] of peaks)ridge.lineTo(x*(2.15/2.92),P.crownY-BASE+h);
  ridge.closePath();profileMesh(ridge,.92,'oryukdo-connected-crest');
  // A separate two-figure silhouette. Indistinct anatomy is not reconstructed.
  const statue=new THREE.Group();statue.name='torch-figure-group';
  statue.position.set(0,BASE+7.30,1.12);core.add(statue);
  add(statue,new THREE.BoxGeometry(2.15,.26,1.15),white,0,0,0,{cast:true});
  const limb=(a,b,r=.10)=>{
    const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),d=vb.clone().sub(va);
    const mid=va.clone().add(vb).multiplyScalar(.5);
    const mesh=add(statue,new THREE.CylinderGeometry(r,r*.92,d.length(),8),bronze,mid.x,mid.y,mid.z,{cast:true});
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
  };
  for(const [sx,z,lean] of [[-.42,.14,-.14],[.48,-.13,.12]]){
    limb([sx-.16,.13,z+.12],[sx-.12,1.35,z]);limb([sx+.22,.13,z-.25],[sx+.10,1.35,z]);
    const torso=add(statue,new THREE.CapsuleGeometry(.25,1.0,4,10),bronze,sx+lean,1.99,z,{cast:true});torso.rotation.z=-lean;
    add(statue,new THREE.SphereGeometry(.22,10,8),bronze,sx+lean*1.6,2.91,z+.02,{cast:true});
  }
  limb([-.56,2.40,.14],[-.19,3.30,.20],.095);limb([-.19,3.30,.20],[.10,3.56,.20],.085);
  limb([.56,2.42,-.13],[.97,2.10,-.06],.10);limb([.97,2.10,-.06],[1.20,2.45,.02],.085);
  limb([-.55,2.4,.1],[-.94,1.90,.24],.085);
  add(statue,new THREE.CylinderGeometry(.14,.065,.40,8),bronze,.10,3.56,.20);
  const flame=add(statue,new THREE.ConeGeometry(.21,.48,9),new THREE.MeshBasicMaterial({color:0xc97a20}),.10,3.96,.20);
  const flameIn=add(statue,new THREE.ConeGeometry(.105,.30,8),new THREE.MeshBasicMaterial({color:0xe0b060}),.10,3.92,.20);
  const flameLight=new THREE.PointLight(0xffa040,0,50,1.6);flameLight.position.set(0,BASE+11.25,1.12);g.add(flameLight);

  /* 밤에 탑을 비추는 조명 */
  const ups = [];
  for (let i = 0; i < 3; i++) {
    const p = polar(8.6, i * (TAU / 3) + 0.5);
    const L = new THREE.PointLight(0xfff1dc, 0, 7.5, 1.6);
    L.position.set(p.x, 0.9, p.z);
    g.add(L);
    ups.push(L);
    add(g, new THREE.CylinderGeometry(0.22, 0.28, 0.3, 10), mat(0x30343e), p.x, 0.15, p.z);
  }
  const ringGlow = new THREE.MeshLambertMaterial({ color: 0xc7a25c });          // 바닥의 테두리 선: 빛을 내지 않는다
  add(g, new THREE.TorusGeometry(6.75, 0.07, 6, 96), ringGlow, 0, 0.36, 0, { rx: Math.PI / 2 });
  const beacon = add(g, new THREE.SphereGeometry(0.2, 10, 8), glowMat(0xff4a4a, 5, 0.4, 0x551111), 1.05, TOWER_H + 0.15, 0);

  /* 둘레의 화단 (사진 속 철쭉과 낮은 울타리) */
  const rand = rng(63);
  add(g, new THREE.TorusGeometry(10.2, 0.42, 6, 72), mat(0x2f6b3c, true), 0, 0.3, 0, { rx: Math.PI / 2, cast: true }).scale.z = 1.2;
  add(g, new THREE.RingGeometry(7.2, 9.8, 72).rotateX(-Math.PI / 2), mat(0x8fb651), 0, 0.03, 0, { recv: true });
  const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 0), mat(0xe2568f, true), 16);
  const bush2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 0), mat(0x3f7f52, true), 16);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    setInst(bush, i, Math.cos(a) * 8.5, 0.45, Math.sin(a) * 8.5, rand() * 3, 1, 0.8, 1);
    setInst(bush2, i, Math.cos(a + 0.2) * 8.5, 0.4, Math.sin(a + 0.2) * 8.5, rand() * 3, 1, 0.8, 1);
  }
  bush.castShadow = true;
  g.add(bush, bush2);

  /* 탑돌이 등불 12개 */
  const lanterns = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const p = polar(R.lantern, a);
    add(g, new THREE.CylinderGeometry(0.12, 0.16, 0.8, 8), mat(0x4a4f5c), p.x, 0.4, p.z, { cast: true });
    const m = new THREE.MeshLambertMaterial({ color: 0xfff2d6, emissive: 0xffc24a, emissiveIntensity: 0 });
    const bulb = add(g, new THREE.SphereGeometry(0.26, 12, 10), m, p.x, 0.98, p.z);
    lanterns.push({ a, m, bulb, on: 0, target: 0, wpos: new THREE.Vector3(p.x, R.y + 0.98, p.z) });
  }

  /* 높이를 알려 주는 표석 */
  const pl = polar(11.4, 2.4);
  const stoneG = new THREE.Group();
  stoneG.position.set(pl.x, 0, pl.z);
  stoneG.rotation.y = Math.atan2(pl.x, pl.z);
  add(stoneG, new THREE.BoxGeometry(2.0, 1.25, 0.3), mat(0x30343e), 0, 0.85, 0, { cast: true });
  add(stoneG, new THREE.BoxGeometry(2.3, 0.22, 0.6), mat(0x4a4f5c), 0, 0.11, 0);
  const pt = textTex('부산탑 · 1963 · 높이 23m', { w: 512, h: 300, bg: '#16203a', fg: '#ffd34d', glow: false, border: '#ffd34d' });
  add(stoneG, new THREE.PlaneGeometry(1.86, 1.1), signMat(pt, 1, 1.5), 0, 0.85, 0.16);
  g.add(stoneG);
  const plaquePos = new THREE.Vector3(pl.x * 1.14, 0, pl.z * 1.14);

  let flameLevel = 0, t = 0;
  return {
    group: g, lanterns, plaquePos,
    setProgress(startA, signed) {
      const span = Math.abs(signed), dir = Math.sign(signed) || 1;
      let n = 0;
      for (const L of lanterns) {
        L.target = span > 0.02 && mod((L.a - startA) * dir, TAU) <= span ? 1 : 0;
        if (L.target) n++;
      }
      return n;
    },
    flash() { for (const L of lanterns) { L.on = 2.2; L.target = 0; } },
    setFlame(level) { flameLevel = level; },
    lanternPos(i) { return lanterns[i].wpos; },
    update(dt, level = 0) {
      t += dt;
      white.emissiveIntensity = env.night * 0.20;
      for (const L of lanterns) {
        L.on = lerp(L.on, L.target, Math.min(1, dt * 6));
        L.m.emissiveIntensity = 0.12 + env.night * 0.5 + L.on * 3.2;
        L.bulb.scale.setScalar(1 + L.on * 0.25);
      }
      const fl = 0.7 + flameLevel * 0.35;
      const flick = 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06;
      flame.scale.set(fl * flick, fl * (1.1 + Math.sin(t * 9) * 0.12), fl * flick);
      flameIn.scale.setScalar(fl);
      flameLight.intensity = 0;                                  // 탑 자체는 빛을 내지 않는다
      for (const L of ups) L.intensity = env.night * 9;          // 화단만 은은하게 비춘다 (탑까지 닿지 않는다)

      beacon.visible = false;
    },
  };
}
