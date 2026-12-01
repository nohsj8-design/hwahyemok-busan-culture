import * as THREE from 'three';
import { makePerson, BONE } from './people.js';

/*
 * 예시 방문자 (R13). 맵마다 두세 무리(4~7명)가 곳곳에 앉아 이야기한다. 광장이 '사람이 머무는 곳'으로 보이게.
 *  - 시민과 같은 3D 캐릭터(js/people.js)에 같은 앉기 자세를 쓴다. 무리마다 자세가 다르다.
 *  - 머리 위 이름표: 활동명 + 작은 "예시" (늘 보인다). 이름은 새로 지은 가상 이름.
 *  - 무리 안에서 대본대로 20~40초마다 한 줄씩 말한다 (js/chat.js 의 say, 12m 안에서만 보인다).
 *  - 내가 4m 안에서 말을 걸면 가장 가까운 한 명이 낱말을 보고 짧게 대답한다 (정해 둔 대답 중 하나. 대답을 만들어 내는 서비스는 쓰지 않는다).
 *  - 내가 무리 곁에 앉으면 한 번 반겨 준다.
 * 맵이 주는 것: M.visitors = [{ place: {...}, names: [...], lines: [[누가, 말], ...], welcome }]
 *   place: { type: 'row', x, z, face, gap, mode, seatH, y }        나란히 (벤치·턱·계단·끝)
 *          { type: 'circle', x, z, r, modes: [...], y }               빙 둘러앉기 (바닥)
 *          { type: 'arc', x, z, r, a0, da, mode, seatH, y, out }       둥근 턱 둘레 (조형 받침 등)
 *          { type: 'list', members: [{ x, z, face, mode, seatH, y }] }   아지트 의자 (R14, js/hangout.js 의 membersFrom)
 */
const REPLIES = [
  [/안녕|하이|헬로|hi|hello|반가|처음/i, ['안녕하세요! 반가워요', '안녕! 여기 처음 왔어요?', '반가워요, 편하게 앉아요']],
  [/연주|노래|음악|기타|피아노|가야금|대금|바이올린|마림바|장구|드럼|버스킹|공연/, ['아까 버스킹 좋았어요. 한 곡 해 줄래요?', '무대에서 연주하면 사람들이 모여요', '저도 음악 듣다가 여기 앉았어요']],
  [/그림|그리|미술|전시|화실|크레파스|연필|붓/, ['그리면 종이가 광장에 남아요', '자유 벽에 걸린 그림 봤어요? 좋더라고요', '크레파스로 그리면 결이 예뻐요']],
  [/추천|볼만|볼 만|뭐 볼|좋은 곳|어디가 좋|영상|게시판/, ['게시판에 올라온 거리 공연 영상 추천해요', '저쪽 무대 쪽에 가 보세요', '게시판에서 영상 보다가 놀러 왔어요']],
  [/택시|이동|다른 곳|딴 데|어떻게 가|서면|부산역|광안리|해운대|구남로/, ["택시 승강장에서 '택시 부르기' 누르면 돼요", '다른 광장도 다 가 볼 만해요, 택시 타면 금방이에요']],
  [/어디서|어디 살|어디에서|왔어|왔어요|오셨/, ['저는 다른 광장에서 택시 타고 왔어요', '근처라서 자주 와요']],
  [/고마|감사|땡큐|thank/i, ['천만에요!', '별말씀을요, 또 봐요']],
];
const DEFAULT_REPLY = ['그렇구나!', '여기 앉아서 같이 봐요', '오, 좋네요'];
const LOOKS = [['01', 0], ['02', 1], ['03', 2], ['04', 0], ['05', 1], ['06', 2], ['07', 0], ['01', 2], ['02', 0], ['03', 1], ['04', 2], ['05', 0], ['06', 1], ['07', 2], ['01', 1], ['02', 2], ['03', 0], ['04', 1], ['05', 2], ['06', 0], ['07', 1]];
const MIN_SIT = 0.9, MIN_FLOOR = 1.1;      // R14: 한 무리 안 자리 사이 최소 거리 (의자·턱 0.9m, 바닥 1.1m)
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function placeMembers(P, n) {
  const out = [];
  if (P.type === 'list') return P.members.slice(0, n).map((m) => ({ seatH: 0, ...m }));      // R14: 아지트 의자처럼 자리를 하나씩 정해 준 무리
  if (P.type === 'circle') {
    const r = Math.max(P.r, MIN_FLOOR / (2 * Math.sin(Math.PI / n)));      // R14: 바닥에 앉은 사람 사이 최소 1.1m (몸이 서로 파고들지 않게)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (P.a0 || 0), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
      out.push({ x, z, face: Math.atan2(P.x - x, P.z - z), mode: P.modes[i % P.modes.length], seatH: 0, y: P.y });
    }
  } else if (P.type === 'arc') {
    const rr = P.r + (P.out ?? 0.3), da = Math.sign(P.da || 1) * Math.max(Math.abs(P.da), MIN_SIT / rr);      // 최소 0.9m
    for (let i = 0; i < n; i++) {
      const a = P.a0 + i * da, dx = Math.sin(a), dz = Math.cos(a);
      out.push({ x: P.x + dx * rr, z: P.z + dz * rr, face: a, mode: P.mode, seatH: P.seatH, y: P.y });
    }
  } else {
    const rx = Math.cos(P.face), rz = -Math.sin(P.face);      // 바라보는 방향의 옆
    const gap = Math.max(P.gap || 0.9, MIN_SIT);
    for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * gap; out.push({ x: P.x + rx * o, z: P.z + rz * o, face: P.face + (i - (n - 1) / 2) * 0.12, mode: P.mode, seatH: P.seatH ?? 0, y: P.y }); }
  }
  return out;
}

export function buildVisitors({ scene, M, groundY, ui, chat, player, light }) {
  const defs = (M.visitors || []).slice(0, light ? 2 : 3);      // 저사양 단계는 무리 수를 줄인다
  const groups = [];
  let li = 0;
  const vTmp = new THREE.Vector3();
  for (const d of defs) {
    const ms = placeMembers(d.place, d.names.length).map((m, i) => {
      const [type, variant] = LOOKS[(li++ * 5) % LOOKS.length];
      const y = m.y ?? groundY(m.x, m.z);
      const av = makePerson({ type, variant });
      av.group.position.set(m.x, y, m.z); av.group.rotation.y = m.face;
      av.seatH = m.seatH; av.setMode(m.mode);
      scene.add(av.group);
      const name = d.names[i];
      const head = () => (av.bones ? av.bones[BONE.HEAD].getWorldPosition(vTmp).clone() : new THREE.Vector3(m.x, y + 1.2, m.z));
      const lift = 0.34 + (i % 2) * 0.24;      // R14: 이웃한 이름표는 위아래로 엇갈려 겹치지 않게
      const top = () => head().add(new THREE.Vector3(0, lift, 0));
      ui.bubble(name, top, 0, 'tag visitor', 20, { small: '예시' });
      return { ...m, y, av, name, head: () => head().add(new THREE.Vector3(0, lift + 0.36, 0)) };      // 말풍선은 제 이름표 바로 위
    });
    const cx = ms.reduce((s, m) => s + m.x, 0) / ms.length, cz = ms.reduce((s, m) => s + m.z, 0) / ms.length;
    groups.push({ d, ms, cx, cz, next: 5 + Math.random() * 12, line: 0, welcomed: false });
  }
  function speak(m, text) { chat.say(m.name, text, m.head, { cls: 'visitor' }); }
  return {
    groups,
    count: groups.reduce((s, g) => s + g.ms.length, 0),
    update(dt) {
      for (const g of groups) {
        for (const m of g.ms) m.av.update(dt, false, 0);
        g.next -= dt;
        if (g.next <= 0) {
          const [who, text] = g.d.lines[g.line % g.d.lines.length];
          speak(g.ms[who % g.ms.length], text);
          g.line++;
          g.next = g.line % g.d.lines.length === 0 ? 70 + Math.random() * 40 : 20 + Math.random() * 20;      // 대본을 한 바퀴 돌면 길게 쉰다
        }
      }
    },
    /** 내가 말했다: 4m 안의 가장 가까운 한 명이 대답한다 */
    reply(text) {
      let best = null, bd = 4;
      for (const g of groups) for (const m of g.ms) { const dd = Math.hypot(m.x - player.pos.x, m.z - player.pos.z); if (dd < bd) { bd = dd; best = m; } }
      if (!best) return false;
      const hit = REPLIES.find(([re]) => re.test(text));
      setTimeout(() => speak(best, pick(hit ? hit[1] : DEFAULT_REPLY)), 1000 + Math.random() * 700);
      return true;
    },
    /** 내가 앉았다: 곁의 무리가 한 번 반겨 준다 */
    onSit(pos) {
      for (const g of groups) {
        if (g.welcomed || Math.hypot(g.cx - pos.x, g.cz - pos.z) > 4.5) continue;
        g.welcomed = true;
        const m = g.ms.reduce((a, b) => (Math.hypot(a.x - pos.x, a.z - pos.z) < Math.hypot(b.x - pos.x, b.z - pos.z) ? a : b));
        setTimeout(() => speak(m, g.d.welcome || '어서 와요, 여기 앉아요'), 900);
      }
    },
  };
}
