/*
 * 어디서나 앉기 (R13, 모든 맵 공통). "앉기"(C 키·화면 버튼)를 누르면 발밑과 바로 앞을 보고 자세를 고른다.
 *  1. 벤치·의자 (맵의 benches, 앉는 면 0.45m)                       → 'sit'
 *  2. 맵이 표시한 턱·끝 (M.ledges)                                     → 'sit'(높은 턱 0.35~0.6m) · 'sitstep' · 'sitedge'
 *  3. 발 앞 0.8m 안의 높이 차 (M.groundY): 0.15~0.6m 높으면 계단, 0.6m 넘게 낮으면 끝
 *  4. 그 밖의 바닥: 양반다리 → 무릎 감싸기 → 뒤로 기대기 (앉을 때마다 돌아간다)
 * 차도·물 속·무대 위는 앉지 않는다 (M.noSit, 무대는 엔진이 안다).
 *
 * M.ledges: [{ kind: 'seat'|'step'|'edge', a: [x, z], b: [x, z] | circle: { x, z, r }, face: 앉았을 때 볼 방향(라디안, circle 이면 바깥),
 *              h: 앉는 높이(m, 아랫바닥 기준), y: 아랫바닥 높이(없으면 groundY), top: 끝의 윗면 높이(edge) }]
 *   seat: 높은 턱(화단 턱 등)에 벤치처럼 앉는다. step: 턱에 앉고 발은 아랫바닥. edge: 끝에 걸터앉아 다리를 늘어뜨린다.
 * M.sitFace(x, z): 바닥에 앉을 때 볼 방향 (바다·광장 쪽). 없으면 지금 방향
 */
import { FLOOR_SITS } from './people.js';

const NEAR = 1.1;
const dirOf = (a) => [Math.sin(a), Math.cos(a)];      // 바라보는 방향(회전 y) → 앞쪽 단위 벡터

function nearestOnLedge(L, x, z) {
  if (L.circle) {
    const c = L.circle, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1;
    return { px: c.x + dx / d * c.r, pz: c.z + dz / d * c.r, dist: Math.abs(d - c.r), face: L.inward ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz) };
  }
  const [ax, az] = L.a, [bx, bz] = L.b, vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2)), px = ax + vx * t, pz = az + vz * t;
  return { px, pz, dist: Math.hypot(x - px, z - pz), face: L.face };
}

export function buildSit({ M, groundY, stages = [] }) {
  let floorIdx = 0;
  const onStage = (x, z) => stages.some((s) => Math.hypot(x - s.x, z - s.z) < 3.2);
  /** 앉을 자리를 찾는다. 돌려주는 것: { mode, x, z, y, face, seatH, kind } 또는 { no: 안내 글 } */
  function find(pos, face) {
    const x = pos.x, z = pos.z;
    // 0. 아지트 가구 (의자·소파·방석·바 의자). 탁자가 0.95m 안에 있으면 '탁자에 앉기' (R14)
    let bs = null, bd = 1.05;
    for (const H of M.hangouts || []) for (const s of H.seats || []) {
      if (s.y != null && Math.abs((pos.y ?? 0) - s.y) > 1.5) continue;      // 다른 층 (옥상)
      const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; bs = { s, H }; }
    }
    if (bs) {
      const { s, H } = bs, y = s.y ?? groundY(s.x, s.z);
      const tb = (H.tables || []).find((t) => Math.hypot(t.x - s.x, t.z - s.z) < 0.95 && t.h > s.h + 0.15);
      return { kind: s.kind, mode: s.pose || (s.floor ? 'sitcross' : tb ? 'sittable' : 'sit'), x: s.x, z: s.z, y, face: s.face, seatH: s.h, hangout: H.id };      // pose: 계단식 좌석처럼 자리가 자세를 정하면
    }
    if (onStage(x, z)) return { no: '무대 위에는 앉을 수 없습니다' };
    if (M.noSit && M.noSit(x, z)) return { no: '여기는 앉을 수 없습니다' };
    // 1. 벤치
    for (const g of M.benches || []) {
      if (Math.hypot(g.position.x - x, g.position.z - z) > 1.6) continue;
      const ry = g.rotation.y, bx = Math.sin(ry) * -0.08, bz = Math.cos(ry) * -0.08;      // 앉는 면 가운데 (등받이 쪽으로 조금)
      return { kind: 'bench', mode: 'sit', x: g.position.x + bx, z: g.position.z + bz, y: groundY(g.position.x, g.position.z), face: ry, seatH: 0.45, bench: g };
    }
    // 2. 맵이 표시한 턱·끝
    let best = null;
    for (const L of M.ledges || []) { const n = nearestOnLedge(L, x, z); if (n.dist < NEAR && (!best || n.dist < best.n.dist)) best = { L, n }; }
    if (best) {
      const { L, n } = best, [fx, fz] = dirOf(n.face);
      if (L.kind === 'edge') { const rx = n.px - fx * 0.12, rz = n.pz - fz * 0.12; return { kind: 'edge', mode: 'sitedge', x: rx, z: rz, y: L.top ?? groundY(rx, rz), face: n.face, seatH: 0 }; }
      const rx = n.px + fx * (L.kind === 'seat' ? 0.1 : 0.3), rz = n.pz + fz * (L.kind === 'seat' ? 0.1 : 0.3);      // 발은 턱 앞 아랫바닥
      return { kind: L.kind, mode: L.kind === 'seat' ? 'sit' : 'sitstep', x: rx, z: rz, y: L.y ?? groundY(rx, rz), face: n.face, seatH: L.h };
    }
    // 3. 발 앞 높이 차 (계단식 호안·데크 끝처럼 높이가 맵에 들어 있는 곳)
    const h0 = groundY(x, z), [fx, fz] = dirOf(face);
    for (let s = 0.1; s <= 0.8 + 1e-6; s += 0.1) {
      const qx = x + fx * s, qz = z + fz * s, dh = groundY(qx, qz) - h0;
      if (Math.abs(dh) < 0.12) continue;
      if (dh >= 0.15 && dh <= 0.6) { const rx = qx - fx * 0.3, rz = qz - fz * 0.3; return { kind: 'step', mode: 'sitstep', x: rx, z: rz, y: groundY(rx, rz), face: face + Math.PI, seatH: dh }; }      // 앞이 높다: 돌아앉아 윗칸에 앉는다
      if (dh < -0.6) { const rx = qx - fx * 0.22, rz = qz - fz * 0.22; return { kind: 'edge', mode: 'sitedge', x: rx, z: rz, y: h0, face, seatH: 0 }; }      // 앞이 떨어진다: 걸터앉는다
      break;
    }
    // 4. 바닥
    const mode = FLOOR_SITS[floorIdx++ % FLOOR_SITS.length];
    const f = M.sitFace ? M.sitFace(x, z) : null;
    return { kind: 'floor', mode, x, z, y: h0, face: f ?? face, seatH: 0, ground: M.groundKind ? M.groundKind(x, z) : null };
  }
  return { find };
}
