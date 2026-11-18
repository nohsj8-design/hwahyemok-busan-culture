import * as THREE from 'three';
import { input } from './input.js?v=973b7733e829';
import { save, persist, MAX } from './store.js?v=973b7733e829';
import { FACTS, IF_STORY, COLORS, HATS, INSTRUMENTS, MEDIA, SKINS, HAIRS, HAIR_COLORS, BODIES, AGES, CHARACTERS, OUTFITS, instOf, mediumOf } from './data.js?v=973b7733e829';
import { DISPLAY_FONT } from './util.js?v=973b7733e829';
import { CREDIT } from './samples.js?v=973b7733e829';

const $ = (id) => document.getElementById(id);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
document.querySelectorAll('.emo').forEach(button => { button.setAttribute('aria-label', button.querySelector('span')?.textContent || '동작'); });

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
  b.append(el('span', { class: 'action-label', text: label }), el('span', { class: 'action-touch', text: '눌러서 행동' }), el('kbd', { text: 'E' }));
  b.setAttribute('aria-label', label);
  b.classList.remove('hidden');
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
}
export function fireAction() { if (actionFn && !panelOpen()) actionFn(); }
$('action').addEventListener('click', (e) => { e.stopPropagation(); fireAction(); });

/* ---------- 패널 ---------- */
let onClose = null, panelReturnFocus = null;
export function openPanel(title, nodes, closeCb) {
  if (!panelOpen()) panelReturnFocus = document.activeElement;
  $('panelTitle').textContent = title;
  const body = $('panelBody');
  body.innerHTML = '';
  for (const n of [].concat(nodes)) if (n) body.appendChild(n);
  body.scrollTop = 0;
  $('panel').classList.remove('hidden', 'wide', 'small');
  onClose = closeCb || null;
  $('panelClose').focus();
}
export function closePanel() {
  if ($('panel').classList.contains('hidden')) return;
  $('panel').classList.add('hidden');
  const cb = onClose; onClose = null;
  if (cb) cb();
  if (panelReturnFocus?.isConnected) panelReturnFocus.focus();
}
export const panelOpen = () => !$('panel').classList.contains('hidden');
export const panelTitle = () => $('panelTitle').textContent;
$('panelClose').addEventListener('click', closePanel);
$('panel').addEventListener('pointerdown', (e) => { if (e.target === $('panel') && !$('panel').classList.contains('wide')) closePanel(); });
$('panel').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePanel(); }
  if (e.key !== 'Tab') return;
  const focusable = [...$('panel').querySelectorAll('button, a[href], input, select, textarea, [tabindex="0"]')].filter(n => !n.disabled && n.getClientRects().length);
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/* ---------- 말풍선 (3D 위치를 화면에 붙인다) ---------- */
const bubbles = [];
const v3 = new THREE.Vector3();
export function bubble(text, getPos, seconds = 3, cls = '') {
  const node = el('div', { class: 'bubble ' + cls, text });
  $('bubbles').appendChild(node);
  const b = { node, getPos, until: seconds > 0 ? performance.now() + seconds * 1000 : Infinity };
  bubbles.push(b);
  return { remove() { b.until = 0; }, set(t) { node.textContent = t; } };
}
export function updateBubbles(camera) {
  const w = window.innerWidth, h = window.innerHeight, now = performance.now();
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (now > b.until) { b.node.remove(); bubbles.splice(i, 1); continue; }
    v3.copy(b.getPos()).project(camera);
    const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
    b.node.style.display = vis ? '' : 'none';
    if (vis) { b.node.style.left = ((v3.x * 0.5 + 0.5) * w) + 'px'; b.node.style.top = ((-v3.y * 0.5 + 0.5) * h) + 'px'; }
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
  let prepared=false;
  if(start==null){try{prepared=sessionStorage.getItem('hwahyemok.entry-profile.v1')==='yes';sessionStorage.removeItem('hwahyemok.entry-profile.v1');}catch{}}
  let step = start != null ? start : (save.entered || prepared) ? 3 : 0;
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
      el('div', { class: 'gate-kicker', text: '화혜목 · 부산 인디 아티스트 광장' }),
      el('div', { class: 'g-steps' }, titles.map((t, i) => el('i', { class: i === step ? 'on' : i < step ? 'done' : '' }))),
      el('h1', { text: titles[step] }),
    );
    if (step === 0) {
      card.append(
        el('p', { class: 'gate-lead', text: '부산탑 아래 넓은 광장이 통째로 무대입니다. 나중에 언제든 바꿀 수 있습니다.' }),
        choice([
          { id: 'music', icon: '🎵', name: '음악인', desc: '악기를 골라 직접 연주합니다' },
          { id: 'art', icon: '🎨', name: '미술인', desc: '재료를 골라 그리고, 종이를 남깁니다' },
        ], P.role, (v) => { P.role = v; }, 'big'),
        el('button', { class: 'btn gate-quick', type: 'button', text: '기본 모습으로 바로 들어가기', onclick: () => { Object.assign(P, { nick: '', role: 'music', inst: 'piano', char: '06', outfit: 0 }); onLook(); go(); } }),
        el('p', { class: 'gate-note', text: '입장 후 상단 캐릭터 재설정에서 바꿀 수 있습니다.' }),
      );
    } else if (step === 1 && P.role === 'music') {
      card.append(el('p', { class: 'gate-lead', text: '악기마다 낼 수 있는 음은 빠짐없이 열려 있습니다. 누르는 대로 소리가 납니다.' }));
      for (const grp of ['건반', '현악', '관악', '타악']) {
        card.append(row(grp, choice(INSTRUMENTS.filter((i) => i.group === grp), P.inst, (v) => { P.inst = v; }, 'chips')));
      }
    } else if (step === 1) {
      card.append(
        el('p', { class: 'gate-lead', text: '주로 쓰는 재료를 고릅니다. 화실에서는 모든 재료를 다 쓸 수 있습니다.' }),
        choice(MEDIA, P.medium, (v) => { P.medium = v; }, 'cards'),
      );
    } else if (step === 2) {
      // 주인공은 시민과 같은 3D 캐릭터 일곱 가운데 하나 (예전 도형 아바타의 체형·머리·옷 색 고르기는 뺐다)
      card.append(
        el('p', { class: 'gate-lead', text: '고르는 대로 광장에 선 모습이 바뀝니다.' }),
        row('캐릭터', choice(CHARACTERS, P.char, (v) => { P.char = v; }, 'chips')),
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
        row('활동명 (선택)', nick),
        el('label', { class: 'gate-check' }, [big, ' 큰 글씨로 보기']),
        el('button', { class: 'cta', text: '광장으로', onclick: go }),
        el('p', { class: 'gate-note', text: '실제 서면교차로 자리에 놓아 본 상상의 광장입니다. 실제 부산탑은 1981년에 철거되었습니다. 로그인도 채팅도 없습니다.' }),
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

/* ---------- 패널 내용 ---------- */
export function storyPanel() {
  return [
    el('span', { class: 'tagline if', text: '이 광장은 (상상)' }),
    ...IF_STORY.map((t) => el('p', { text: t })),
    el('span', { class: 'tagline real', text: '실제로는 (사실)' }),
    ...FACTS.map((f) => el('div', { class: 'fact' }, [el('div', { text: f.t }), el('small', { text: '출처: ' + f.s })])),
    el('p', { class: 'muted', text: '부산탑(원작 박칠성, 1963)을 모티프로 재창작한 가상 공간입니다.' }),
  ];
}

export function placesPanel() {
  return [
    el('h3', { text: '광장에서 해 볼 것' }),
    el('ul', { class: 'places-list' }, [
      '부산탑: 소원 빌기 · 탑돌이', '포토존: 기념사진', '전차 타는 곳',
      '벤치에 앉기', '자유 벽: 종이 걸기',
    ].map(text => el('li', { text }))),
    el('p', { class: 'muted', text: input.touch ? '바닥을 톡 누르면 걷고, 손가락으로 끌면 둘러봅니다. 가까이 가서 나타나는 행동 버튼을 누르세요.' : '땅 누르기 = 걷기 / 끌기 = 둘러보기 / E 또는 화면의 행동 버튼 = 행동' }),
  ];
}

let placesShown = false;
export function showPlacesOnce() {
  const key = 'hwahyemok.seomyeon.onboard.v1';
  if (placesShown) return;
  try { if (localStorage.getItem(key) === 'done') return; } catch { /* Still usable without storage. */ }
  placesShown = true;
  const remember = () => { try { localStorage.setItem(key, 'done'); } catch { /* Session-only dismissal. */ } };
  const nodes = placesPanel().slice(1);
  nodes.push(el('div', { class: 'visit-actions' }, [
    el('button', { class: 'btn red', type: 'button', text: '시작하기', onclick: closePanel }),
    el('button', { class: 'btn', type: 'button', text: '건너뛰기', onclick: closePanel }),
  ]));
  openPanel('광장에서 해 볼 것', nodes, remember);
  $('panelBody').querySelector('button').focus();
}

export function helpPanel(role) {
  return [
    ...placesPanel(),
    el('p', { text: '부산탑이 서 있는 넓은 광장입니다. 로그인과 채팅이 없는 혼자 즐기는 공간입니다.' }),
    el('div', { class: 'keys' }, [
      el('b', { text: '땅 누르기' }), el('span', { text: '그 자리로 걸어갑니다' }),
      el('b', { text: '끌기' }), el('span', { text: '둘러봅니다. 위로 끌면 하늘과 탑 꼭대기까지 올려다봅니다' }),
      el('b', { text: input.touch ? '두 손가락 벌리기 · 오므리기' : '휠 · 두 손가락' }), el('span', { text: '가까이, 멀리' }),
      ...(input.touch ? [] : [el('b', { text: 'WASD · 방향키' }), el('span', { text: '직접 걷기 (연주 창이 열려 있으면 방향키만)' })]),
      el('b', { text: input.touch ? '화면의 행동 버튼' : 'E' }), el('span', { text: '눈앞의 행동 (종이 줍기, 전차 타기, 차 타기·내리기 등)' }),
      el('b', { text: input.touch ? (role === 'music' ? '연주 버튼' : '그리기 버튼') : (role === 'music' ? 'M' : 'P') }), el('span', { text: role === 'music' ? '악기 꺼내기' : '화실 열기' }),
    ]),
    role === 'music'
      ? (input.touch ? el('p', { text: '연주 버튼을 누른 뒤, 캐주얼에서는 칸을 눌러 리듬을 만들고 건반 치기에서는 손가락으로 건반을 누릅니다. 마음에 들면 ‘이 자리에 남기기’를 누르세요.' }) : el('p', { text: '악기 창에서는 누르는 대로 소리가 납니다. ‘이소모픽 배열’을 고르면 자판 네 줄이 악기가 됩니다(오른쪽 = 온음, 윗줄 = 4도 위). [ ] 로 조를 옮기고 \' 로 음계를 바꾸며, Space 는 서스테인입니다. 오른손은 아래 표현 패드 위에서 좌우로 음 높이, 위아래로 세기, 흔들면 비브라토. 녹음해서 그 자리에 남기면 떠나도 계속 울립니다.' }))
      : el('p', { text: '화실에서 그린 그림은 종이 한 장으로 발 앞에 놓입니다. 광장의 종이는 누구든 주워 작품집에 넣을 수 있고, 자유 벽에 걸 수 있습니다.' }),
    el('p', { class: 'muted', text: '찻길을 건너 건물 앞 인도와 다섯 갈래 거리까지 걸어갈 수 있습니다. 찻길에 서면 차가 멈추고, 가까운 차나 버스에 탈 수 있습니다.' }),
    el('p', { class: 'muted', text: CREDIT }),
    el('p', {}, [el('a', {href:'https://github.com/gleitz/midi-js-soundfonts',target:'_blank',rel:'noopener noreferrer',text:'음원 출처'}), ' · ', el('a', {href:'https://creativecommons.org/licenses/by/3.0/',target:'_blank',rel:'noopener noreferrer',text:'CC BY 3.0 이용조건'})]),
    el('p', {class:'muted',text:'활동명·그림·연주·소원은 다른 방문자와 공유되지 않습니다. 실명이나 연락처는 입력하지 마세요.'}),
    el('p', { class: 'muted', text: '광장은 언제나 ‘빛 축제의 밤’입니다.' }),
  ];
}

window.addEventListener('world-input-change', () => {
  if (panelOpen() && panelTitle() === '도움말') openPanel('도움말', helpPanel(save.profile.role));
});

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
  g.font = `40px ${DISPLAY_FONT}`; g.fillText('서면', 0, -18);
  g.font = `30px ${DISPLAY_FONT}`; g.fillText('로터리 광장', 0, 26);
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
