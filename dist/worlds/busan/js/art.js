import * as THREE from 'three';
import { save, persist, MAX } from './store.js';
import { POSTER_KINDS, POSTER_COLORS, POSTER_DEFAULTS } from './data.js';
import { PLACE } from './place.js';
import { DISPLAY_FONT, wrapText, TAU, rng } from './util.js';
import * as ui from './ui.js';

/*
 * 광장의 미술.
 *  - 화실: 연필·붓·크레파스·지우개 넷, 색 여덟, 굵기 둘(가늘게·굵게). 설명 없이 바로 그릴 수 있게 덜어 냈다.
 *  - 그린 그림은 종이 한 장으로 광장에 남는다. 누구든 주워 작품집에 넣고, 다시 내려놓거나 자유 벽에 걸 수 있다.
 *  - 게시 기둥에는 포스터를 붙인다. 모두 이 기기에만 저장한다.
 */
const SIZE = 512;
/* 색 여덟 (먹, 흰, 빨강, 주황, 노랑, 초록, 파랑, 분홍). 네 맵의 시간대 어디서나 어울리게 채도를 조금 낮췄다 */
const PALETTE = [['먹', '#1d1e24'], ['흰', '#fbfaf5'], ['빨강', '#e0465a'], ['주황', '#ee8a3e'], ['노랑', '#f2cc4a'], ['초록', '#4fae6e'], ['파랑', '#3a7fcf'], ['분홍', '#ee8fb8']];
const PAPER = '#fbfaf5';
/** 도구 넷. size: [가늘게, 굵게] */
const TOOLS = [
  { id: 'pencil', name: '연필', size: [3, 7], alpha: 0.85 }, { id: 'brush', name: '붓', size: [14, 32], alpha: 0.7 },
  { id: 'crayon', name: '크레파스', size: [9, 20], alpha: 0.95 }, { id: 'eraser', name: '지우개', size: [12, 34], alpha: 1 },
];

export function buildArt(scene, props, world, hooks) {
  const A = {};
  const meshes = new Map();   // id -> 광장의 종이
  const images = new Map();   // id -> 불러온 이미지
  const who = () => save.profile.nick || '익명의 작가';

  function texOf(img) { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; }
  function withImage(it, cb) {
    if (images.has(it.id)) { cb(images.get(it.id)); return; }
    const img = new Image();
    img.onload = () => { images.set(it.id, img); cb(img); refreshGallery(); };
    img.src = it.data;
  }

  /* ---------- 다른 작가가 두고 간 종이 (예시 작품) ---------- */
  function sampleArt(k) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), r = rng(900 + k);
    g.fillStyle = ['#fbfaf5', '#17181d', '#f3ead2', '#cfe6f5', '#fbfaf5', '#c9a777'][k % 6]; g.fillRect(0, 0, 256, 256);
    g.lineCap = 'round';
    if (k % 3 === 0) for (let i = 0; i < 10; i++) { g.strokeStyle = `hsl(${180 + i * 17},85%,60%)`; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 14 + i * 11, i * 0.5, i * 0.5 + 4.1); g.stroke(); }
    else if (k % 3 === 1) { for (let i = 0; i < 7; i++) { g.fillStyle = `hsla(${r() * 360},80%,60%,.8)`; g.beginPath(); g.arc(40 + r() * 176, 40 + r() * 176, 18 + r() * 36, 0, TAU); g.fill(); } }
    else { g.strokeStyle = k % 6 === 5 ? '#17181d' : '#ff4f6d'; g.lineWidth = 7; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 62, 226); g.quadraticCurveTo(128 + s * 54, 150, 128 + s * 10, 130); g.lineTo(128 + s * 10, s < 0 ? 52 : 34); g.stroke(); } g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(128, 132, 9, 0, TAU); g.fill(); }
    return c.toDataURL('image/webp', 0.8);
  }
  const MAP = hooks.mapId || 'seomyeon';
  const here = (it) => (it.map || 'seomyeon') === MAP;      // 바닥에 놓이거나 벽에 걸린 종이는 그 맵에서만 보인다 (작품집 안의 종이는 어디서나)
  if (!save.seeded && MAP === 'seomyeon') {
    save.seeded = true;
    const r = rng(41), names = ['소리의 결', '색 연습', '탑 스케치', '밤 광장', '둥근 것들', '탑 크로키'];
    for (let k = 0; k < 6; k++) {
      const a = r() * TAU, rr = 15 + r() * 27;
      save.items.push({ id: 's' + k, data: sampleArt(k), title: names[k], by: '거리의 화가 (예시)', mine: false, state: 'ground', map: 'seomyeon', x: +(Math.cos(a) * rr).toFixed(2), z: +(Math.sin(a) * rr).toFixed(2), rot: +(r() * TAU).toFixed(2) });
    }
    persist();
  }

  function refreshGallery() {
    world.gallery = save.items.filter((it) => images.has(it.id)).slice(-10).map((it) => ({ img: images.get(it.id), title: it.title || '무제', by: it.by, bg: '#e8e3d6' }));
  }

  /* ---------- 광장에 놓인 종이 ---------- */
  const paperGeo = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2);
  const backMat = new THREE.MeshLambertMaterial({ color: 0xf2efe6 });
  function showOnGround(it) {
    hide(it.id);
    const g = new THREE.Group();
    g.position.set(it.x, PLACE.y + 0.03, it.z);
    g.rotation.y = it.rot || 0;
    const sheet = new THREE.Group();
    sheet.rotation.x = 0.16;                 // 살짝 들려 있어 멀리서도 보인다
    sheet.position.y = 0.12;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.02, 1.58), backMat); back.castShadow = true;
    const face = new THREE.Mesh(paperGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    face.position.y = 0.016; face.visible = false;
    sheet.add(back, face); g.add(sheet);
    scene.add(g);
    meshes.set(it.id, g);
    withImage(it, (img) => { face.material.map = texOf(img); face.material.needsUpdate = true; face.visible = true; });
  }
  function hide(id) { const g = meshes.get(id); if (g) { scene.remove(g); meshes.delete(id); } }
  function refreshWalls() {
    props.walls.forEach((w, wi) => {
      const hung = save.items.filter((it) => it.state === 'wall' && it.wall === wi && here(it)).slice(-MAX.wallSlots);
      w.slots.forEach((s, i) => {
        const it = hung[i];
        if (!it) { s.mesh.visible = false; return; }
        withImage(it, (img) => { s.mesh.material.map = texOf(img); s.mesh.material.needsUpdate = true; s.mesh.visible = true; });
      });
    });
  }
  const bag = () => save.items.filter((it) => it.state === 'bag');
  function store() { if (!persist()) { hooks.toast('저장 공간이 가득 찼습니다. 작품집에서 몇 장 버려 주세요'); return false; } return true; }

  /** 발밑 가까이에 있는 종이 (없으면 null) */
  A.nearPaper = (pos) => {
    let best = null, bd = 2.3;
    for (const it of save.items) { if (it.state !== 'ground' || !here(it)) continue; const d = Math.hypot(it.x - pos.x, it.z - pos.z); if (d < bd) { best = it; bd = d; } }
    return best;
  };
  A.pickUp = (it) => { it.state = 'bag'; hide(it.id); store(); hooks.onPick(it); };
  function dropAt(it) {
    const p = hooks.playerPos(), f = hooks.playerFace();
    let x = p.x + Math.sin(f) * 1.9, z = p.z + Math.cos(f) * 1.9;
    if (hooks.clampDrop) [x, z] = hooks.clampDrop(x, z);      // 맵이 놓을 수 있는 곳을 정한다 (서면: 탑 화단과 광장 밖은 피한다)
    it.x = +x.toFixed(2); it.z = +z.toFixed(2); it.map = MAP; it.rot = +(f + Math.PI).toFixed(2); it.state = 'ground';
    showOnGround(it);
  }
  function discard(it) { hide(it.id); images.delete(it.id); save.items = save.items.filter((x) => x.id !== it.id); }

  /* ---------- 작품집 ---------- */
  A.bagCount = () => bag().length;
  A.openBag = (wallIndex = null) => {
    const list = bag();
    const nodes = [ui.el('p', { class: 'muted', text: wallIndex == null ? '주운 종이와 내가 그린 종이가 들어 있습니다. 내려놓으면 광장에 남아 다른 사람이 주울 수 있습니다.' : '벽에 걸 종이를 고르세요. 벽마다 네 칸이고, 새로 걸면 가장 오래된 종이가 작품집으로 돌아옵니다.' })];
    if (!list.length) nodes.push(ui.el('p', { text: '작품집이 비어 있습니다. 광장에 놓인 종이를 줍거나 직접 그려 보세요.' }));
    const grid = ui.el('div', { class: 'bag' });
    list.slice().reverse().forEach((it) => {
      const btns = [];
      if (wallIndex != null) btns.push(ui.el('button', { class: 'btn red', text: '여기 걸기', onclick: () => { hang(it, wallIndex); ui.closePanel(); } }));
      else {
        btns.push(ui.el('button', { class: 'btn', text: '내려놓기', onclick: () => { dropAt(it); store(); ui.closePanel(); hooks.toast('종이를 내려놓았습니다'); } }));
        btns.push(ui.el('button', { class: 'btn', text: '예술방에 걸기', onclick: () => { hangInRoom(it, false); store(); A.openBag(); } }));
        btns.push(ui.el('button', { class: 'btn', text: 'JPG 저장', onclick: () => ui.downloadJpg(it.data, (it.title || 'seomyeon-paper') + '.jpg') }));
        btns.push(ui.el('button', { class: 'btn', text: '버리기', onclick: () => { discard(it); store(); refreshGallery(); A.openBag(); } }));
      }
      grid.appendChild(ui.el('div', { class: 'bag-item' }, [ui.el('img', { src: it.data, alt: it.title || '무제' }), ui.el('b', { text: it.title || '무제' }), ui.el('small', { text: it.by }), ui.el('div', { class: 'row' }, btns)]));
    });
    nodes.push(grid);
    ui.openPanel(wallIndex == null ? `작품집 (${list.length}장)` : '자유 벽에 걸기', nodes);
  };
  function hang(it, wi) {
    const hung = save.items.filter((x) => x.state === 'wall' && x.wall === wi && here(x));
    if (hung.length >= MAX.wallSlots) hung[0].state = 'bag';
    it.state = 'wall'; it.wall = wi; it.map = MAP;
    save.items = save.items.filter((x) => x !== it).concat(it);   // 가장 최근에 건 것이 뒤로
    store(); refreshWalls();
    hooks.onHang(it);
  }
  /** 서면 예술방 오른쪽 벽에 건다 (자리는 둘. 셋째를 걸면 가장 오래된 것이 작품집으로 돌아온다) */
  function hangInRoom(it, fresh) {
    const hung = save.items.filter((x) => x.state === 'artroom');
    if (hung.length >= 2) hung[0].state = 'bag';
    it.state = 'artroom'; it.map = 'seomyeon';
    if (fresh) save.items.push(it); else save.items = save.items.filter((x) => x !== it).concat(it);
    withImage(it, () => {});
    if (hooks.onArtroom) hooks.onArtroom(it);
  }
  A.wallPapers = (wi) => save.items.filter((x) => x.state === 'wall' && x.wall === wi && here(x));
  A.takeDown = (wi) => { A.wallPapers(wi).forEach((x) => { x.state = 'bag'; }); store(); refreshWalls(); };

  /* ---------- 화실 ---------- */
  A.openStudio = () => {
    if (save.items.length >= MAX.items) { hooks.toast(`종이는 ${MAX.items}장까지 둘 수 있습니다. 작품집에서 몇 장 버려 주세요`); A.openBag(); return; }
    const cv = document.createElement('canvas');
    cv.width = cv.height = SIZE; cv.className = 'draw-cv';
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.lineCap = 'round'; g.lineJoin = 'round';
    const paper = PAPER;
    g.fillStyle = paper; g.fillRect(0, 0, SIZE, SIZE);
    let tool = TOOLS.find((t) => t.id === save.profile.medium) || TOOLS[1];
    let color = PALETTE[0][1], thick = 0, used = false;
    const sizeOf = () => tool.size[thick];
    const undo = [];
    const snap = () => g.getImageData(0, 0, SIZE, SIZE);
    const push = () => { if (undo.length > 14) undo.shift(); undo.push(snap()); };
    const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * SIZE / r.width, y: (e.clientY - r.top) * SIZE / r.height, t: performance.now() }; };

    let down = false, last = null, width = 0;
    function dab(p, q) {          // 도구마다 다른 한 획
      const size = sizeOf(), alpha = tool.alpha;
      const dist = Math.hypot(q.x - p.x, q.y - p.y), speed = dist / Math.max(1, q.t - p.t);
      if (tool.id === 'pencil') {
        g.strokeStyle = rgba(color, alpha * (0.55 + Math.random() * 0.45)); g.lineWidth = Math.max(0.6, size * (0.7 + Math.random() * 0.5));
        g.beginPath(); g.moveTo(p.x + (Math.random() - 0.5), p.y + (Math.random() - 0.5)); g.lineTo(q.x, q.y); g.stroke();
      } else if (tool.id === 'brush') {      // 천천히 그으면 굵고 진하게, 빨리 그으면 가늘게
        width += (size * Math.max(0.35, 1.25 - speed * 0.9) - width) * 0.35;
        const n = Math.max(1, Math.ceil(dist / Math.max(1, width * 0.18)));
        for (let i = 0; i < n; i++) {
          const x = p.x + (q.x - p.x) * (i / n), y = p.y + (q.y - p.y) * (i / n);
          const gr = g.createRadialGradient(x, y, 0, x, y, width / 2);
          gr.addColorStop(0, rgba(color, alpha * 0.22)); gr.addColorStop(0.7, rgba(color, alpha * 0.12)); gr.addColorStop(1, rgba(color, 0));
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, width / 2, 0, TAU); g.fill();
        }
      } else if (tool.id === 'crayon') {
        // R13: 진하고 거친 결이 이어지는 획. 획 폭 안에 가는 결 여러 줄을 나란히 긋고, 군데군데 종이 결처럼 비게 한다
        const nx = -(q.y - p.y) / (dist || 1), ny = (q.x - p.x) / (dist || 1), lanes = Math.max(4, Math.round(size * 0.7));
        g.lineWidth = 1.7; g.lineCap = 'round';
        for (let i = 0; i < lanes; i++) {
          if (Math.random() < 0.14) continue;
          const o = (i / (lanes - 1) - 0.5) * size + (Math.random() - 0.5) * 1.4, edge = Math.abs(i / (lanes - 1) - 0.5) * 2;
          g.strokeStyle = rgba(color, alpha * (0.95 - edge * 0.35) * (0.7 + Math.random() * 0.3));
          g.beginPath(); g.moveTo(p.x + nx * o, p.y + ny * o); g.lineTo(q.x + nx * o + (Math.random() - 0.5), q.y + ny * o + (Math.random() - 0.5)); g.stroke();
        }
      } else {
        g.strokeStyle = paper; g.lineWidth = size;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      }
    }
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 일부 환경에서는 잡을 수 없다 */ }
      push(); used = true;
      const p = pos(e);
      down = true; last = p; width = sizeOf() * 0.6;
      dab(p, { x: p.x + 0.1, y: p.y + 0.1, t: p.t + 8 });
    });
    cv.addEventListener('pointermove', (e) => {
      if (!down) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of (evs.length ? evs : [e])) { const p = pos(ce); dab(last, p); last = p; }
    });
    const end = () => { down = false; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

    /* 도구 넷 · 색 여덟 · 굵기 둘 */
    const pickOne = (list, b) => { list.forEach((x) => x.classList.remove('on')); b.classList.add('on'); };
    const toolBtns = TOOLS.map((t) => { const b = ui.el('button', { class: 'btn' + (t === tool ? ' on' : ''), text: t.name }); b.onclick = () => { tool = t; pickOne(toolBtns, b); }; return b; });
    const toolRow = ui.el('div', { class: 'tool-grid four' }, toolBtns);
    const marks = PALETTE.map(([name, c]) => {
      const b = ui.el('button', { class: 'sw' + (c === color ? ' on' : ''), title: name, 'aria-label': name });
      b.style.background = c;
      b.onclick = () => { color = c; pickOne(marks, b); if (tool.id === 'eraser') { tool = TOOLS[1]; pickOne(toolBtns, toolBtns[1]); } };      // 지우개를 든 채 색을 고르면 붓으로 돌아간다
      return b;
    });
    const sw = ui.el('div', { class: 'row tools chips8' }, marks);
    const thickBtns = ['가늘게', '굵게'].map((name, i) => { const b = ui.el('button', { class: 'btn' + (i === thick ? ' on' : ''), text: name }); b.onclick = () => { thick = i; pickOne(thickBtns, b); }; return b; });
    const thickRow = ui.el('div', { class: 'row tools' }, thickBtns);
    const acts = ui.el('div', { class: 'row tools' }, [
      ui.el('button', { class: 'btn', text: '되돌리기', onclick: () => { const d = undo.pop(); if (d) g.putImageData(d, 0, 0); } }),
      ui.el('button', { class: 'btn', text: '다 지우기', onclick: () => { push(); g.fillStyle = paper; g.fillRect(0, 0, SIZE, SIZE); } }),
    ]);
    const title = ui.el('input', { type: 'text', maxlength: '12', placeholder: '작품 제목 (선택, 12자)' });
    title.addEventListener('keydown', (e) => e.stopPropagation());
    const status = ui.el('p', { class: 'muted', text: '다 그리면 종이 한 장이 발 앞에 놓입니다. 누구든 주울 수 있습니다.' });
    const done = ui.el('button', {
      class: 'btn red wide', text: '종이를 광장에 내려놓기',
      onclick: () => {
        if (!used) { status.textContent = '먼저 무언가 그려 주세요.'; return; }
        const webp = cv.toDataURL('image/webp', 0.82);
        const it = { id: 'p' + Date.now(), data: webp.startsWith('data:image/webp') ? webp : cv.toDataURL('image/jpeg', 0.82), title: title.value.trim().slice(0, 12), by: who(), mine: true, state: 'ground', map: MAP };
        save.items.push(it);
        dropAt(it);
        if (!persist()) { discard(it); status.textContent = '저장 공간이 가득 찼습니다. 작품집에서 몇 장 버리고 다시 해 주세요.'; return; }
        ui.closePanel();
        hooks.onArt(it);
      },
    });
    const toRoom = ui.el('button', {      // R14: 서면 예술방 오른쪽 벽 액자에 건다 (최근 둘, 이 브라우저에만 저장)
      class: 'btn wide', text: '서면 예술방에 걸기',
      onclick: () => {
        if (!used) { status.textContent = '먼저 무언가 그려 주세요.'; return; }
        const webp = cv.toDataURL('image/webp', 0.82);
        const it = { id: 'p' + Date.now(), data: webp.startsWith('data:image/webp') ? webp : cv.toDataURL('image/jpeg', 0.82), title: title.value.trim().slice(0, 12), by: who(), mine: true, state: 'artroom', map: 'seomyeon' };
        hangInRoom(it, true);
        if (!persist()) { discard(it); status.textContent = '저장 공간이 가득 찼습니다. 작품집에서 몇 장 버리고 다시 해 주세요.'; return; }
        ui.closePanel();
      },
    });
    ui.openPanel('화실', [ui.el('div', { class: 'studio' }, [ui.el('div', { class: 'studio-cv' }, [cv]), ui.el('div', { class: 'studio-tools' }, [toolRow, sw, thickRow, acts, title, status, done, toRoom])])], end);
    document.getElementById('panel').classList.add('wide');
  };

  /* ---------- 포스터 ---------- */
  function posterCanvas(p) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 384;
    const g = c.getContext('2d');
    g.fillStyle = '#14161d'; g.fillRect(0, 0, 256, 384);
    g.fillStyle = p.color; g.fillRect(0, 0, 256, 120);
    g.fillStyle = '#14161d'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = `40px ${DISPLAY_FONT}`; g.fillText(p.kind, 18, 62);
    g.fillStyle = '#fff'; g.font = `46px ${DISPLAY_FONT}`; g.textBaseline = 'top';
    const y = wrapText(g, p.title, 18, 146, 222, 54, 2);
    g.fillStyle = p.color; g.font = `28px ${DISPLAY_FONT}`;
    wrapText(g, p.line || '', 18, y + 12, 222, 36, 3);
    g.fillStyle = 'rgba(255,255,255,.5)'; g.font = `20px ${DISPLAY_FONT}`; g.fillText('서면 로터리 광장', 18, 348);
    return c;
  }
  function refreshPosters() {
    const total = props.columns.reduce((n, c) => n + c.faces.length, 0);
    const mine = save.posters.slice(-total);
    let k = 0;
    props.columns.forEach((col, ci) => col.faces.forEach((face, fi) => {
      const p = (fi % 2 === 0 && mine[Math.floor(fi / 2) * props.columns.length + ci]) || POSTER_DEFAULTS[(k + ci) % POSTER_DEFAULTS.length];
      k++;
      const t = new THREE.CanvasTexture(posterCanvas(p));
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      if (face.material.map) face.material.map.dispose();
      face.material.map = t; face.material.needsUpdate = true;
    }));
  }
  A.openPoster = () => {
    let kind = POSTER_KINDS[0], color = POSTER_COLORS[0];
    const title = ui.el('input', { type: 'text', maxlength: '10', placeholder: '제목 (10자)' });
    const line = ui.el('input', { type: 'text', maxlength: '22', placeholder: '한 줄 (언제, 어디서, 무엇을)' });
    [title, line].forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
    const preview = ui.el('img', { class: 'poster-prev', alt: '포스터 미리보기' });
    const draw = () => { preview.src = posterCanvas({ kind, color, title: title.value || '제목', line: line.value || '' }).toDataURL(); };
    title.addEventListener('input', draw); line.addEventListener('input', draw);
    const kinds = ui.el('div', { class: 'row tools' });
    const kb = POSTER_KINDS.map((k) => { const b = ui.el('button', { class: 'btn' + (k === kind ? ' on' : ''), text: k }); b.onclick = () => { kind = k; kb.forEach((x) => x.classList.remove('on')); b.classList.add('on'); draw(); }; return b; });
    kinds.append(...kb);
    const cols = ui.el('div', { class: 'row tools' });
    const cb = POSTER_COLORS.map((c) => { const b = ui.el('button', { class: 'sw' + (c === color ? ' on' : ''), 'aria-label': '색 ' + c }); b.style.background = c; b.onclick = () => { color = c; cb.forEach((x) => x.classList.remove('on')); b.classList.add('on'); draw(); }; return b; });
    cols.append(...cb);
    const status = ui.el('p', { class: 'muted', text: '실제 사람 이름이나 연락처, 남을 헐뜯는 말은 쓰지 마세요. 이 기기에만 저장됩니다.' });
    const post = ui.el('button', {
      class: 'btn red wide', text: '기둥에 붙이기',
      onclick: () => {
        if (!title.value.trim()) { status.textContent = '제목을 써 주세요.'; return; }
        if (save.posters.length >= MAX.posters) save.posters.shift();
        save.posters.push({ kind, color, title: title.value.trim(), line: line.value.trim() });
        persist(); refreshPosters(); ui.closePanel();
        hooks.toast('포스터를 붙였습니다');
      },
    });
    const nodes = [ui.el('div', { class: 'poster-form' }, [preview, ui.el('div', {}, [kinds, cols, title, line])]), status, post];
    if (save.posters.length) nodes.push(ui.el('button', { class: 'btn wide', text: `내 포스터 모두 떼기 (${save.posters.length}장)`, onclick: () => { save.posters = []; persist(); refreshPosters(); ui.closePanel(); hooks.toast('뗐습니다'); } }));
    ui.openPanel('포스터 붙이기', nodes);
    draw();
  };

  save.items.forEach((it) => { if (it.state === 'ground') { if (here(it)) showOnGround(it); } else withImage(it, () => {}); });
  refreshWalls();
  refreshPosters();
  refreshGallery();
  return A;
}
