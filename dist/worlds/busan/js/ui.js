import * as THREE from 'three';
import { save, persist, MAX } from './store.js';
import { COLORS, HATS, INSTRUMENTS, MEDIA, SKINS, HAIRS, HAIR_COLORS, BODIES, AGES, CHARACTERS, GENDERS, AGE_BANDS, OUTFITS, instOf, mediumOf } from './data.js';
import { DISPLAY_FONT } from './util.js';
import { CREDIT } from './samples.js';

const $ = (id) => document.getElementById(id);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export function el(tag, props = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return n;
}

/* ---------- 토스트 ---------- */
export function toast(msg, gold = false, ms = 2600) {
  const t = el('div', { class: 'toast' + (gold ? ' gold' : ''), text: msg });
  $('toasts').appendChild(t);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 450); }, ms);
}

/* ---------- 행동 버튼 ---------- */
let actionFn = null, actionLabel = '';
export function setAction(label, fn) {
  const b = $('action');
  if (!label) { if (actionLabel) { b.classList.add('hidden'); actionLabel = ''; actionFn = null; } return; }
  actionFn = fn;
  if (label === actionLabel) return;
  actionLabel = label;
  b.innerHTML = '';
  b.append(label, el('kbd', { text: 'E' }));
  b.classList.remove('hidden');
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
}
export function fireAction() { if (actionFn && !panelOpen()) actionFn(); }
$('action').addEventListener('click', (e) => { e.stopPropagation(); fireAction(); });

/* ---------- 패널 ---------- */
let onClose = null;
export function openPanel(title, nodes, closeCb) {
  $('panelTitle').textContent = title;
  const body = $('panelBody');
  body.innerHTML = '';
  for (const n of [].concat(nodes)) if (n) body.appendChild(n);
  body.scrollTop = 0;
  $('panel').classList.remove('hidden', 'wide', 'small');
  onClose = closeCb || null;
}
export function closePanel() {
  if ($('panel').classList.contains('hidden')) return;
  $('panel').classList.add('hidden');
  const cb = onClose; onClose = null;
  if (cb) cb();
}
export const panelOpen = () => !$('panel').classList.contains('hidden');
export const panelTitle = () => $('panelTitle').textContent;
$('panelClose').addEventListener('click', closePanel);
$('panel').addEventListener('pointerdown', (e) => { if (e.target === $('panel') && !$('panel').classList.contains('wide')) closePanel(); });

/* ---------- 말풍선 (3D 위치를 화면에 붙인다) ---------- */
const bubbles = [];
const v3 = new THREE.Vector3();
/** opt: { hear: () => 듣는 사람 자리, range: 그 거리 안에서만 보이고 멀수록 옅어진다 (R13 대화), small: 이름 뒤 작은 글 (예: '예시') } */
export function bubble(text, getPos, seconds = 3, cls = '', maxDist = 0, opt = {}) {
  const node = el('div', { class: 'bubble ' + cls, text });
  if (opt.small) node.appendChild(el('small', { text: opt.small }));
  $('bubbles').appendChild(node);
  const b = { node, getPos, maxDist, tag: cls.split(' ').includes('tag'), hear: opt.hear || null, range: opt.range || 0, until: seconds > 0 ? performance.now() + seconds * 1000 : Infinity };
  bubbles.push(b);
  return { remove() { b.until = 0; }, set(t) { node.textContent = t; } };
}
export function updateBubbles(camera) {
  const w = window.innerWidth, h = window.innerHeight, now = performance.now();
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (now > b.until) { b.node.remove(); bubbles.splice(i, 1); continue; }
    const p = b.getPos();
    const far = b.maxDist > 0 && p.distanceTo(camera.position) > b.maxDist;      // 멀리 있는 이름표는 숨긴다 (화면이 지저분하지 않게)
    v3.copy(p).project(camera);
    let fade = 1;
    if (b.hear) { const q = b.hear(), d = Math.hypot(p.x - q.x, p.z - q.z), R = typeof b.range === 'function' ? b.range(p, q) : b.range; fade = d > R ? 0 : Math.min(1, (R - d) / (R * 0.3)); }      // range 는 함수일 수 있다 (R14 아지트: 안의 말은 바깥에 6m 까지만)      // R14: 끝 30% 에서만 옅어진다 (가까이서는 바탕이 비치지 않게)      // 가까울수록 또렷하게, 범위 밖은 보이지 않는다
    let vis = !far && fade > 0 && v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
    if (vis && w <= 640 && b.tag && (v3.x * 0.5 + 0.5) * w < 84) vis = false;      // R14: 휴대폰에서 왼쪽 단추 줄과 겹치는 이름표는 숨긴다
    if (b.hear) b.node.style.opacity = fade.toFixed(2);
    b.node.style.display = vis ? '' : 'none';
    if (vis) { b.sx = (v3.x * 0.5 + 0.5) * w; b.sy = (-v3.y * 0.5 + 0.5) * h; b.node.style.left = b.sx + 'px'; b.node.style.top = b.sy + 'px'; }
    b.vis = vis;
  }
  /* R14: 이름표끼리 화면에서 겹치면 뒤의 것을 위로 비켜 세운다 (말풍선은 z-index 로 이름표 위에) */
  const tags = bubbles.filter((q) => q.vis && q.tag).sort((a, c) => c.sy - a.sy), placed = [];
  for (const q of tags) {
    const hw = (q.node.offsetWidth || 80) / 2 + 4;
    let y = q.sy;
    for (let k = 0; k < 6; k++) { const hit = placed.find((o) => Math.abs(o.x - q.sx) < o.hw + hw && Math.abs(o.y - y) < 22); if (!hit) break; y = hit.y - 23; }
    if (y !== q.sy) q.node.style.top = y + 'px';
    placed.push({ x: q.sx, y, hw });
  }
}

/* ---------- 탑돌이 표시 ---------- */
const dots = [];
for (let i = 0; i < 12; i++) { const d = el('i'); $('lapDots').appendChild(d); dots.push(d); }
export function setLap(lit, text, show) {
  $('lapbar').classList.toggle('hidden', !show);
  dots.forEach((d, i) => d.classList.toggle('on', i < lit));
  if (text) $('lapText').textContent = text;
}

/* ---------- 입장: 한 번에 한 가지씩 고르는 네 단계 ---------- */
/** 확인 창: 확인을 누르면 onOk */
export function confirmBox(title, text, okLabel, onOk) {
  openPanel(title, [
    el('p', { text }),
    el('div', { class: 'row confirm' }, [
      el('button', { class: 'btn', text: '취소', onclick: closePanel }),
      el('button', { class: 'btn red', text: okLabel, onclick: () => { closePanel(); onOk(); } }),
    ]),
  ]);
  $('panel').classList.add('small');
}

/** 이미지를 JPG 파일로 내려받는다 (투명한 부분은 흰색으로 채운다) */
export function downloadJpg(src, filename) {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/jpeg', 0.92);
    a.download = filename.replace(/\.[a-z]+$/i, '') + '.jpg';
    document.body.appendChild(a); a.click(); a.remove();
  };
  img.src = src;
}

export function showGate({ onEnter, onLook, onBig, start }) {
  const gate = $('gate'), card = $('gateCard');
  const P = save.profile;
  let step = start != null ? start : save.entered ? 3 : 0;
  gate.classList.remove('hidden');
  $('ui').classList.add('hidden');

  const choice = (items, cur, pick, cls = 'opt') => el('div', { class: 'opts ' + cls }, items.map((it) => {
    const b = el('button', { type: 'button', class: 'o' + (it.id === cur ? ' on' : ''), title: it.name || '', 'aria-label': it.name || '' }, [it.icon ? el('i', { text: it.icon }) : null, it.swatch ? null : el('span', { text: it.name }), it.desc ? el('small', { text: it.desc }) : null]);
    if (it.swatch) b.style.background = it.swatch;
    b.addEventListener('click', () => { pick(it.id); onLook(); render(); });
    return b;
  }));
  const row = (label, node) => el('div', { class: 'g-row' }, [el('label', { text: label }), node]);
  const summary = () => (P.role === 'music' ? `${instOf(P.inst).icon} ${instOf(P.inst).name} 연주자` : `${mediumOf(P.medium).icon} ${mediumOf(P.medium).name} 작가`);

  function render() {
    card.innerHTML = '';
    const titles = ['무엇을 하는 사람인가요?', P.role === 'music' ? '어떤 악기를 드나요?' : '주로 무엇으로 그리나요?', '어떤 모습인가요?', '광장에서 부를 이름'];
    card.append(
      el('div', { class: 'gate-kicker', text: COPY.gateKicker }),
      el('div', { class: 'g-steps' }, titles.map((t, i) => el('i', { class: i === step ? 'on' : i < step ? 'done' : '' }))),
      el('h1', { text: titles[step] }),
    );
    if (step === 0) {
      card.append(
        el('p', { class: 'gate-lead', text: COPY.gateLead }),
        choice([
          { id: 'music', icon: '🎵', name: '음악인', desc: '악기를 골라 직접 연주합니다' },
          { id: 'art', icon: '🎨', name: '미술인', desc: '재료를 골라 그리고, 종이를 남깁니다' },
        ], P.role, (v) => { P.role = v; }, 'big'),
      );
    } else if (step === 1 && P.role === 'music') {
      card.append(el('p', { class: 'gate-lead', text: '어떤 악기든 자판 A부터 K까지가 도레미파솔라시도입니다. 화면의 칸을 눌러도 됩니다.' }));
      card.append(choice(INSTRUMENTS, instOf(P.inst).id, (v) => { P.inst = v; }, 'chips'));
    } else if (step === 1) {
      card.append(
        el('p', { class: 'gate-lead', text: '주로 쓰는 재료를 고릅니다. 화실에서는 연필·붓·크레파스·지우개를 다 쓸 수 있습니다.' }),
        choice(MEDIA, mediumOf(P.medium).id, (v) => { P.medium = v; }, 'cards'),
      );
    } else if (step === 2) {
      // 주인공은 시민과 같은 3D 캐릭터 일곱 가운데 하나 (예전 도형 아바타의 체형·머리·옷 색 고르기는 뺐다)
      // 성별 → 나이 → 외모 순서로 좁혀 고른다 (2026-12-01)
      const cur = CHARACTERS.find((c) => c.id === P.char) || CHARACTERS[0];
      const g = cur.g, a = cur.age;
      const firstOf = (gg, aa) => CHARACTERS.find((c) => c.g === gg && (!aa || c.age === aa));
      const ages = AGE_BANDS.filter((b) => CHARACTERS.some((c) => c.g === g && c.age === b.id));
      const looks = CHARACTERS.filter((c) => c.g === g && c.age === a);
      card.append(
        el('p', { class: 'gate-lead', text: '고르는 대로 광장에 선 모습이 바뀝니다.' }),
        row('성별', choice(GENDERS, g, (v) => { if (v !== g) P.char = (firstOf(v, a) || firstOf(v)).id; }, 'chips')),
        row('나이', choice(ages, a, (v) => { if (v !== a) P.char = firstOf(g, v).id; }, 'chips')),
        row('외모', choice(looks, P.char, (v) => { P.char = v; }, 'chips')),
        row('옷차림', choice(OUTFITS, P.outfit, (v) => { P.outfit = v; }, 'chips')),
      );
    } else {
      const nick = el('input', { id: 'nick', type: 'text', maxlength: '8', placeholder: '예: 서면갈매기', autocomplete: 'off', value: P.nick || '' });
      nick.addEventListener('input', () => { P.nick = nick.value.trim().slice(0, 8); });
      nick.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); });
      const big = el('input', { type: 'checkbox' });
      big.checked = !!save.big;
      big.addEventListener('change', () => onBig(big.checked));
      card.append(
        el('p', { class: 'gate-lead', text: summary() + '로 들어갑니다.' }),
        row('활동명 (선택, 이 기기에만 저장)', nick),
        el('button', { class: 'cta', text: '광장으로', onclick: go }),
        el('p', { class: 'gate-note', text: COPY.gateNote }),
      );
    }
    const nav = el('div', { class: 'g-nav' });
    if (step > 0) nav.appendChild(el('button', { class: 'btn', text: step === 3 && save.entered ? '역할 · 모습 바꾸기' : '이전', onclick: () => { step = step === 3 && save.entered ? 0 : step - 1; render(); } }));
    if (step < 3) nav.appendChild(el('button', { class: 'btn red next', text: '다음', onclick: () => { step++; render(); } }));
    card.appendChild(nav);
    card.scrollTop = 0;
  }
  function go() {
    save.entered = true;
    persist();
    gate.classList.add('hidden');
    $('ui').classList.remove('hidden');
    onEnter();
  }
  render();
}

/* ---------- 맵마다 다른 문구 ----------
 * 기본값은 서면 광장의 글 그대로다. 다른 맵은 맵 모듈의 copy 가 덮어쓴다 (main.js 가 Object.assign 으로 넣는다). */
export const COPY = {
  gateKicker: '화혜목 · 부산 인디 아티스트 광장',
  gateLead: '부산탑 아래 넓은 광장이 통째로 무대입니다. 나중에 언제든 바꿀 수 있습니다.',
  gateNote: '실제 서면교차로 자리에 놓아 본 상상의 광장입니다. 실제 부산탑은 1981년에 철거되었습니다. 로그인도 채팅도 없습니다.',
  helpIntro: '부산탑이 서 있는 넓은 광장입니다. 로그인도 채팅도 없고, 남긴 것은 이 기기에만 저장됩니다.',
  helpLook: '둘러봅니다. 위로 끌면 하늘과 탑 꼭대기까지 올려다봅니다',
  helpE: '눈앞의 행동 (종이 줍기, 전차 타기, 차 타기·내리기 등)',
  helpPlace: '찻길을 건너 건물 앞 인도와 다섯 갈래 거리까지 걸어갈 수 있습니다. 찻길에 서면 차가 멈추고, 가까운 차나 버스에 탈 수 있습니다.',
  helpTime: '광장의 시간은 24분에 한 바퀴 돕니다. 밤이 가장 길고, 새벽과 노을이 그다음, 낮은 잠깐입니다.',
  stamp: ['서면', '로터리 광장'],
};

/* ---------- 패널 내용 ---------- */
/** 맵의 이야기판. story: { ifText: [문단], facts: [{t, s}], note } (맵 폴더가 넘긴다) */
export function storyPanel(story) {
  return [
    el('span', { class: 'tagline if', text: '이 광장은 (상상)' }),
    ...story.ifText.map((t) => el('p', { text: t })),
    el('span', { class: 'tagline real', text: '실제로는 (사실)' }),
    ...story.facts.map((f) => el('div', { class: 'fact' }, [el('div', { text: f.t }), el('small', { text: '출처: ' + f.s })])),
    el('p', { class: 'muted', text: story.note }),
  ];
}

export function helpPanel(role) {
  return [
    el('p', { text: COPY.helpIntro }),
    el('div', { class: 'keys' }, [
      el('b', { text: '땅 누르기' }), el('span', { text: '그 자리로 걸어갑니다' }),
      el('b', { text: '끌기' }), el('span', { text: COPY.helpLook }),
      el('b', { text: '휠 · 두 손가락' }), el('span', { text: '가까이, 멀리' }),
      el('b', { text: 'WASD · 방향키' }), el('span', { text: '직접 걷기 (연주 창이 열려 있으면 방향키만)' }),
      el('b', { text: 'E' }), el('span', { text: COPY.helpE }),
      el('b', { text: role === 'music' ? 'M' : 'P' }), el('span', { text: role === 'music' ? '악기 꺼내기' : '화실 열기' }),
    ]),
    role === 'music'
      ? el('p', { text: '악기 창에서는 누르는 대로 소리가 납니다. ‘이소모픽 배열’을 고르면 자판 네 줄이 악기가 됩니다(오른쪽 = 온음, 윗줄 = 4도 위). [ ] 로 조를 옮기고 \' 로 음계를 바꾸며, Space 는 서스테인입니다. 오른손은 아래 표현 패드 위에서 좌우로 음 높이, 위아래로 세기, 흔들면 비브라토. 녹음해서 그 자리에 남기면 떠나도 계속 울립니다.' })
      : el('p', { text: '화실에서 그린 그림은 종이 한 장으로 발 앞에 놓입니다. 광장의 종이는 누구든 주워 작품집에 넣을 수 있고, 자유 벽에 걸 수 있습니다.' }),
    COPY.helpPlace ? el('p', { class: 'muted', text: COPY.helpPlace }) : null,
    el('p', { class: 'muted', text: CREDIT }),
    el('p', {}, [el('a', {href:'https://github.com/gleitz/midi-js-soundfonts',target:'_blank',rel:'noopener noreferrer',text:'음원 출처'}), ' · ', el('a', {href:'https://creativecommons.org/licenses/by/3.0/',target:'_blank',rel:'noopener noreferrer',text:'CC BY 3.0 이용조건'})]),
    el('p', {class:'muted',text:'활동명·그림·연주·소원은 이 브라우저에만 저장되며 다른 방문자와 공유되지 않습니다. 실명이나 연락처는 입력하지 마세요.'}),
    COPY.helpTime ? el('p', { class: 'muted', text: COPY.helpTime }) : null,
  ];
}

/** 한 줄 남기기 목록 */
export function noteEditor({ list, placeholder, button, onAdd, onRemove, hint }) {
  const wrap = el('div');
  const input = el('input', { type: 'text', maxlength: '24', placeholder });
  const status = el('p', { class: 'muted', text: hint || '' });
  const listEl = el('div', { class: 'list' });
  const draw = () => {
    listEl.innerHTML = '';
    list.slice().reverse().forEach((t, ri) => {
      const idx = list.length - 1 - ri;
      listEl.appendChild(el('div', { class: 'item' }, [el('span', { text: t }), el('button', { class: 'x', text: '지우기', onclick: () => { list.splice(idx, 1); persist(); onRemove && onRemove(); draw(); } })]));
    });
  };
  const submit = () => {
    const t = input.value.trim();
    if (!t) { status.textContent = '한 줄을 써 주세요.'; return; }
    if (list.length >= MAX.wishes) { status.textContent = `최대 ${MAX.wishes}개까지 남길 수 있습니다. 하나를 지우고 다시 남겨 주세요.`; return; }
    list.push(t.slice(0, 24));
    persist();
    input.value = '';
    status.textContent = '남겼습니다.';
    draw();
    onAdd(t);
  };
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); });
  wrap.append(el('div', { class: 'row' }, [input, el('button', { class: 'btn red', text: button, onclick: submit })]), status, listEl);
  draw();
  return wrap;
}

/* ---------- 사진 ---------- */
export function composePhoto(srcCanvas, caption, sub) {
  const W = 1080, PAD = 54, IMG = W - PAD * 2;
  const sw = srcCanvas.width, sh = srcCanvas.height;
  const ar = Math.max(0.75, Math.min(1.4, sw / sh));
  const ih = Math.round(IMG / ar);
  const H = ih + PAD + 250;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, W, H);
  const srcAr = sw / sh;
  let sx = 0, sy = 0, cw = sw, ch = sh;
  if (srcAr > ar) { cw = sh * ar; sx = (sw - cw) / 2; } else { ch = sw / ar; sy = (sh - ch) / 2; }
  g.drawImage(srcCanvas, sx, sy, cw, ch, PAD, PAD, IMG, ih);
  g.fillStyle = '#1d2433'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.font = `72px ${DISPLAY_FONT}`;
  g.fillText(caption, PAD, ih + PAD + 86);
  g.font = `36px ${DISPLAY_FONT}`; g.fillStyle = '#6b7284';
  g.fillText(sub, PAD, ih + PAD + 164);
  g.save();
  g.translate(W - PAD - 110, ih + PAD + 120); g.rotate(-0.16);
  g.strokeStyle = '#ff4f6d'; g.lineWidth = 7;
  g.beginPath(); g.arc(0, 0, 88, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(0, 0, 74, 0, Math.PI * 2); g.lineWidth = 2.5; g.stroke();
  g.fillStyle = '#ff4f6d'; g.textAlign = 'center';
  g.font = `40px ${DISPLAY_FONT}`; g.fillText(COPY.stamp[0], 0, -18);
  g.font = `30px ${DISPLAY_FONT}`; g.fillText(COPY.stamp[1], 0, 26);
  g.restore();
  return c.toDataURL('image/jpeg', 0.92);
}

export function imagePanel(dataUrl, filename, note) {
  return [
    el('img', { class: 'photo-out', src: dataUrl, alt: '만든 이미지' }),
    el('div', { class: 'row' }, [el('button', { class: 'btn blue', text: 'JPG로 저장', onclick: () => downloadJpg(dataUrl, filename) })]),
    el('p', { class: 'muted', text: note }),
  ];
}

export function flash() { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
export function countdown(n) { const c = $('count'); if (n == null) { c.classList.add('hidden'); return; } c.textContent = n; c.classList.remove('hidden'); }
