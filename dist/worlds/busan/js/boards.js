/*
 * 연주판 그림 (악기 여덟 가지). 그림 파일 없이 SVG 로 그린다.
 * 모두 A S D F G H J K 여덟 칸이고 칸마다 data-i(0~7)가 붙는다. 칸에는 계이름(타악기는 소리 이름)과 작은 자판 글자를 적는다.
 * 바탕은 크림, 선은 먹색, 악기 색 하나. 네 맵의 시간대 어디서나 읽히게.
 * board(inst) → { svg, cells: [g × 8] }. 누르면 칸에 .on 이 붙는다 (빛나기·줄 떨림·구멍 막힘은 css/style.css 의 .mk-board).
 */
const NS = 'http://www.w3.org/2000/svg';
export const KEY_CODES = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'];
export const KEY_CAPS = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K'];
export const SOLFA = ['도', '레', '미', '파', '솔', '라', '시', '도'];
const W = 800, H = 300;
const INK = '#2a2622', CREAM = '#f6efdf', PAPER = '#fffaf0';

function s(tag, attrs = {}, kids = []) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  for (const c of kids) if (c) n.appendChild(c);
  return n;
}
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
/** 칸 이름표: 크림 바탕의 둥근 딱지 위에 이름, 그 아래 작은 자판 글자 */
function tag(x, y, name, cap, small = false) {
  const fs = small ? 17 : name.length > 2 ? 19 : 26, w = Math.max(44, name.length * fs * 0.95 + 18);
  return s('g', { class: 'tag', transform: `translate(${x} ${y})` }, [
    s('rect', { x: -w / 2, y: -22, width: w, height: 50, rx: 14, fill: PAPER, stroke: INK, 'stroke-width': 1.5 }),
    Object.assign(s('text', { y: 4, 'font-size': fs, 'text-anchor': 'middle', fill: INK, class: 'nm' }), { textContent: name }),
    Object.assign(s('text', { y: 22, 'font-size': 13, 'text-anchor': 'middle', fill: '#8a7f6c', class: 'cap' }), { textContent: cap }),
  ]);
}
/** 칸 하나: hit(누르는 자리) + 그림 + 이름표 */
function cell(i, hit, art, tg) {
  hit.setAttribute('class', 'hit');
  return s('g', { class: 'cell', 'data-i': i }, [hit, ...art, tg]);
}

const DRAW = {
  piano(acc, names) {
    const out = [s('rect', { x: 28, y: 22, width: 744, height: 260, rx: 18, fill: INK }), s('rect', { x: 40, y: 34, width: 720, height: 18, rx: 4, fill: acc })];
    const cells = names.map((nm, i) => {
      const x = 44 + i * 89.5;
      return cell(i, s('rect', { x, y: 58, width: 85, height: 216, rx: 10, fill: PAPER }), [s('rect', { x: x + 4, y: 250, width: 77, height: 18, rx: 6, fill: '#000', opacity: 0.06 })], tag(x + 42.5, 214, nm, KEY_CAPS[i]));
    });
    return [out, cells];
  },
  guitar(acc, names) {
    // 옆으로 누운 기타: 오른쪽이 몸통, 왼쪽으로 지판이 뻗는다. 여섯 줄 위에 여덟 칸
    const body = 'M470,150 C470,40 560,30 610,62 C650,30 790,30 790,150 C790,270 650,270 610,238 C560,270 470,260 470,150 Z';
    const out = [
      s('rect', { x: 10, y: 108, width: 480, height: 84, rx: 8, fill: '#5a3b22' }),
      s('rect', { x: 4, y: 100, width: 26, height: 100, rx: 6, fill: '#3d2714' }),
      s('path', { d: body, fill: acc, stroke: '#7a4f24', 'stroke-width': 4 }),
      s('circle', { cx: 600, cy: 150, r: 40, fill: INK }),
      s('rect', { x: 700, y: 118, width: 18, height: 64, rx: 4, fill: '#3d2714' }),
    ];
    for (let f = 0; f < 7; f++) out.push(s('rect', { x: 60 + f * 62, y: 108, width: 4, height: 84, fill: '#d8cfb8' }));
    for (let k = 0; k < 6; k++) out.push(s('line', { x1: 18, y1: 116 + k * 13.6, x2: 712, y2: 116 + k * 13.6, stroke: '#efe6cf', 'stroke-width': 1 + k * 0.35, class: 'str' }));
    const cells = names.map((nm, i) => {
      const x = 30 + i * 90;
      return cell(i, s('rect', { x, y: 40, width: 84, height: 220, rx: 14, fill: CREAM, 'fill-opacity': 0.001 }), [s('rect', { x: x + 6, y: 104, width: 72, height: 92, rx: 10, fill: 'none', stroke: PAPER, 'stroke-width': 2, 'stroke-dasharray': '6 5', class: 'ring' })], tag(x + 42, 250, nm, KEY_CAPS[i]));
    });
    return [out, cells];
  },
  gayageum(acc, names) {
    // 비스듬히 놓인 몸통, 여덟 줄과 안족. 누르면 그 줄이 떨린다
    const out = [s('path', { d: 'M24,70 L776,30 L776,270 L24,248 Z', fill: acc, stroke: '#7a5a22', 'stroke-width': 4 }), s('path', { d: 'M24,70 L776,30 L776,52 L24,90 Z', fill: '#000', opacity: 0.12 })];
    const cells = names.map((nm, i) => {
      const xt = 120 + i * 82, xb = 60 + i * 82, ay = 140 + (i - 3.5) * -6, ax = xt + (xb - xt) * ((ay - 40) / 220);
      return cell(i, s('path', { d: `M${xt - 38},34 L${xt + 38},34 L${xb + 38},262 L${xb - 38},262 Z`, fill: CREAM, 'fill-opacity': 0.001 }), [
        s('line', { x1: xt, y1: 40, x2: xb, y2: 260, stroke: PAPER, 'stroke-width': 3, class: 'str' }),
        s('path', { d: `M${ax - 13},${ay + 12} L${ax},${ay - 10} L${ax + 13},${ay + 12} Z`, fill: '#f3ead2', stroke: INK, 'stroke-width': 1.5 }),
      ], tag(xb + 8, 222, nm, KEY_CAPS[i]));
    });
    return [out, cells];
  },
  flute(acc, names) {
    // 대금: 가로로 긴 대나무 관과 구멍 여덟. 누르면 손가락이 구멍을 막는다
    const out = [s('rect', { x: 20, y: 112, width: 760, height: 62, rx: 31, fill: acc, stroke: '#4f6a2f', 'stroke-width': 3 })];
    for (const x of [150, 330, 520, 700]) out.push(s('rect', { x, y: 110, width: 8, height: 66, rx: 3, fill: '#4f6a2f', opacity: 0.55 }));
    out.push(s('ellipse', { cx: 70, cy: 143, rx: 16, ry: 10, fill: INK }));      // 부는 구멍
    const cells = names.map((nm, i) => {
      const x = 200 + i * 75;
      return cell(i, s('rect', { x: x - 36, y: 40, width: 72, height: 230, rx: 16, fill: CREAM, 'fill-opacity': 0.001 }), [
        s('circle', { cx: x, cy: 143, r: 15, fill: INK }),
        s('circle', { cx: x, cy: 143, r: 21, fill: '#e9c4a0', stroke: '#b98a60', 'stroke-width': 2, class: 'finger' }),
      ], tag(x, 228, nm, KEY_CAPS[i], true));
    });
    return [out, cells];
  },
  violin(acc, names) {
    // 지판과 네 줄, 오른쪽에 몸통과 활. 칸 = 손가락 자리
    const out = [
      s('path', { d: 'M600,150 C600,60 650,40 700,70 C740,40 800,60 800,150 C800,240 740,260 700,230 C650,260 600,240 600,150 Z', fill: acc, stroke: '#6a3a1e', 'stroke-width': 3 }),
      s('path', { d: 'M30,120 L640,104 L640,196 L30,180 Z', fill: '#1f1a17' }),
    ];
    for (let k = 0; k < 4; k++) out.push(s('line', { x1: 30, y1: 128 + k * 15, x2: 760, y2: 118 + k * 21.5, stroke: '#efe6cf', 'stroke-width': 1.2 + k * 0.4 }));
    out.push(s('g', { class: 'bow' }, [s('line', { x1: 560, y1: 270, x2: 790, y2: 30, stroke: '#6a3a1e', 'stroke-width': 7, 'stroke-linecap': 'round' }), s('line', { x1: 575, y1: 278, x2: 800, y2: 44, stroke: '#f3ead2', 'stroke-width': 2.5 })]));
    const ys = [3, 3, 2, 2, 1, 1, 0, 0];
    const cells = names.map((nm, i) => {
      const x = 70 + i * 68, y = 128 + ys[i] * 15;
      return cell(i, s('rect', { x: x - 33, y: 30, width: 66, height: 240, rx: 14, fill: CREAM, 'fill-opacity': 0.001 }), [s('circle', { cx: x, cy: y, r: 13, fill: PAPER, stroke: INK, 'stroke-width': 2, class: 'dot' })], tag(x, 240, nm, KEY_CAPS[i], true));
    });
    return [out, cells];
  },
  marimba(acc, names) {
    // 나무 음판 여덟: 왼쪽이 길고 오른쪽이 짧다. 아래에 울림통
    const out = [s('rect', { x: 30, y: 118, width: 740, height: 12, rx: 4, fill: INK, opacity: 0.7 }), s('rect', { x: 30, y: 196, width: 740, height: 12, rx: 4, fill: INK, opacity: 0.7 })];
    const cells = names.map((nm, i) => {
      const x = 46 + i * 90, h = 236 - i * 14, y = 158 - h / 2;
      return cell(i, s('rect', { x, y, width: 76, height: h, rx: 10, fill: acc, stroke: '#7a4a24', 'stroke-width': 3 }), [
        s('rect', { x: x + 26, y: y + h - 4, width: 24, height: Math.max(8, 300 - (y + h)), fill: '#5b5f66', opacity: 0.6 }),
      ], tag(x + 38, 150, nm, KEY_CAPS[i]));
    });
    return [out, cells];
  },
  janggu(acc, names) {
    // 옆에서 본 장구: 왼쪽 북편, 오른쪽 채편. 덩·작은 덩은 가운데, 쿵은 북편, 덕 갈래는 채편
    const out = [
      s('path', { d: 'M190,40 C300,40 340,120 400,130 C460,120 500,46 610,50 L610,250 C500,254 460,180 400,170 C340,180 300,260 190,260 Z', fill: acc, stroke: '#7a2414', 'stroke-width': 3 }),
      s('ellipse', { cx: 190, cy: 150, rx: 72, ry: 118, fill: '#f3ead2', stroke: INK, 'stroke-width': 3 }),
      s('ellipse', { cx: 610, cy: 150, rx: 62, ry: 102, fill: '#f3ead2', stroke: INK, 'stroke-width': 3 }),
    ];
    for (let k = 0; k < 7; k++) out.push(s('line', { x1: 190, y1: 40 + k * 36, x2: 610, y2: 54 + ((k + 1) % 7) * 32, stroke: '#f2d58a', 'stroke-width': 1.5, opacity: 0.7 }));
    const at = [[400, 74], [190, 110], [610, 92], [680, 160], [610, 220], [190, 210], [535, 160], [400, 226]];
    const cells = names.map((nm, i) => cell(i, s('circle', { cx: at[i][0], cy: at[i][1], r: 44, fill: PAPER, 'fill-opacity': 0.001 }), [s('circle', { cx: at[i][0], cy: at[i][1], r: 36, fill: 'none', stroke: INK, 'stroke-width': 1.5, 'stroke-dasharray': '5 4', class: 'ring' })], tag(at[i][0], at[i][1], nm, KEY_CAPS[i], true)));
    return [out, cells];
  },
  stick(acc, names) {
    // 위에서 본 드럼 세트
    const brass = '#d9b45a', head = '#f3ead2';
    const at = [[400, 196, 72, head], [262, 206, 52, head], [118, 116, 50, brass], [118, 232, 46, brass], [322, 78, 44, head], [548, 210, 58, head], [668, 92, 62, brass], [700, 240, 40, acc]];
    const cells = names.map((nm, i) => {
      const [x, y, r, f] = at[i];
      const ring = i === 7 ? [] : [s('circle', { cx: x, cy: y, r: r - 7, fill: 'none', stroke: i === 2 || i === 3 || i === 6 ? '#a8822e' : acc, 'stroke-width': 4 })];
      return cell(i, s('circle', { cx: x, cy: y, r, fill: f, stroke: INK, 'stroke-width': 3 }), ring, tag(x, y, nm, KEY_CAPS[i], true));
    });
    return [[], cells];
  },
};

export function board(inst) {
  const acc = hex(inst.color);
  const names = inst.pads || SOLFA;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mk-board b-' + inst.gear, role: 'group', 'aria-label': inst.name + ' 연주판' });
  svg.style.setProperty('--acc', acc);
  svg.appendChild(s('rect', { x: 0, y: 0, width: W, height: H, rx: 22, fill: CREAM }));
  const [deco, cells] = (DRAW[inst.gear] || DRAW.piano)(acc, names);
  for (const d of deco) svg.appendChild(d);
  for (const c of cells) svg.appendChild(c);
  return { svg, cells };
}
