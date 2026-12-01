/**
 * 화면 단추·안내 2판 (기본. ?ui=v1 이면 예전 단추).
 *
 * 기준: 화혜목 디자인 시안 v10 ('plaza-hud')
 *   - 어두운 반투명 바탕(먹 #242822 계열) + 종이색 글씨(#f4f2eb) + 가는 테두리, 강조는 코랄(#ed492c) 하나
 *   - 글꼴 Pretendard, 굵기 600~700, 이모지 대신 시안의 가는 선 아이콘(1.7px)
 * index.html·style.css·ui.js 는 고치지 않는다. body 에 ui2 를 붙이고 css/ui2.css 로 덮어쓰며, 이모지 아이콘만 선 아이콘으로 바꿔 끼운다.
 * main.js 가 소리·배경음·만들기 아이콘을 글자로 바꾸면(🔊/🔇 등) 그때마다 선 아이콘으로 다시 바꾼다.
 */
export const UI_V2 = new URLSearchParams(location.search).get('ui') !== 'v1';      // 기본 켬. ?ui=v1 이면 예전 단추

const S = (d, extra = '') => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const ICON = {
  home: S('<path d="M4 11l8-6.5 8 6.5"/><path d="M6.5 9.5V19.5h11V9.5"/><path d="M10 19.5v-5h4v5"/>'),
  camera: S('<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4z"/><circle cx="12" cy="13.2" r="3.4"/>'),
  soundOn: S('<path d="M4 10v4h3l4 3.5V6.5L7 10H4Z"/><path d="M15.2 9.2a3.2 3.2 0 0 1 0 5.6"/><path d="M17.6 7.2a6 6 0 0 1 0 9.6"/>'),
  soundOff: S('<path d="M4 10v4h3l4 3.5V6.5L7 10H4Z"/><path d="M16 10.5l4 4M20 10.5l-4 4"/>'),
  music: S('<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.8" cy="17.6" r="2.2"/><circle cx="16.8" cy="15.6" r="2.2"/>'),
  musicOff: S('<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.8" cy="17.6" r="2.2"/><circle cx="16.8" cy="15.6" r="2.2"/><path d="M4 4l16 16"/>'),
  type: '<b class="u2-glyph" aria-hidden="true">가</b>',
  person: S('<circle cx="12" cy="8" r="3.4"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/><path d="M18.5 4.5l1.5 1.5-1.5 1.5"/>'),
  help: S('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.7-.9 1.3v.6"/><path d="M12 16.6v.2"/>'),
  wave: S('<path d="M8 13V6.5a1.4 1.4 0 0 1 2.8 0V12"/><path d="M10.8 11V5a1.4 1.4 0 0 1 2.8 0v6"/><path d="M13.6 11V6.2a1.4 1.4 0 0 1 2.8 0V13c0 4-2.4 7-6 7-2.6 0-4-1.4-5.2-3.6L3.8 13.6a1.4 1.4 0 0 1 2.4-1.4L8 14.6"/>'),
  bed: S('<path d="M3 18V7"/><path d="M3 14h18v4"/><path d="M21 14v-2.5a3 3 0 0 0-3-3h-7v5.5"/><circle cx="6.8" cy="11" r="1.8"/>'),
  jump: S('<path d="M12 15V4"/><path d="M8 8l4-4 4 4"/><path d="M5 20h14"/>'),
  dance: S('<path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9L18 18M18 6l-2.1 2.1M8.1 15.9L6 18"/>'),
  run: S('<path d="M5 7l5 5-5 5"/><path d="M12 7l5 5-5 5"/>'),
  sit: S('<path d="M7 4v9h9"/><path d="M7 13v7M16 13v7"/><path d="M5 13h13"/>'),      // R13 앉기: 의자
  chat: S('<path d="M4.5 6.5h15v9h-9l-4 3.5v-3.5h-2z"/>'),      // R13 말하기: 말풍선
  bookmark: S('<path d="M7 3.5h10v17.2L12 16.5 7 20.7z"/>'),
  note: S('<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.8" cy="17.6" r="2.2"/><circle cx="16.8" cy="15.6" r="2.2"/>'),
  brush: S('<path d="M14.5 4.5l5 5-8 8-5-5z"/><path d="M6.5 12.5c-2 0-3 1.5-3 3.5 0 1.5-.5 2.5-1 3 3 .5 6-.5 6.5-3.5"/>'),
};
const MARK = '<svg viewBox="0 0 128 128" width="18" height="18" aria-hidden="true"><g fill="#ed492c"><polygon points="64,67.2 110,67.6 110,60.4 64,60.8"/><polygon points="61.74,66.26 93.98,99.07 99.07,93.98 66.26,61.74"/><polygon points="60.8,64 60.4,110 67.6,110 67.2,64"/><polygon points="61.74,61.74 28.93,93.98 34.02,99.07 66.26,66.26"/><polygon points="64,60.8 18,60.4 18,67.6 64,67.2"/><polygon points="66.26,61.74 34.02,28.93 28.93,34.02 61.74,66.26"/><polygon points="67.2,64 67.6,18 60.4,18 60.8,64"/><polygon points="66.26,66.26 99.07,34.02 93.98,28.93 61.74,61.74"/><circle cx="64" cy="64" r="8"/><circle cx="110" cy="64" r="3.6"/><circle cx="96.53" cy="96.53" r="3.6"/><circle cx="64" cy="110" r="3.6"/><circle cx="31.47" cy="96.53" r="3.6"/><circle cx="18" cy="64" r="3.6"/><circle cx="31.47" cy="31.47" r="3.6"/><circle cx="64" cy="18" r="3.6"/><circle cx="96.53" cy="31.47" r="3.6"/></g></svg>';

const $ = (id) => document.getElementById(id);
function setIcon(el, svg) {
  if (!el) return;
  if (el.dataset.u2 === svg && el.querySelector('svg,.u2-glyph')) return;      // 이미 같은 아이콘 (main.js 가 글자로 바꿔 놓았으면 다시 넣는다)
  el.innerHTML = svg; el.dataset.u2 = svg;
}
/** main.js 가 아이콘 글자를 바꿀 때마다 선 아이콘으로 되돌린다 */
function watch(el, pick) {
  if (!el) return;
  const fix = () => { const t = el.textContent; if (el.querySelector('svg,.u2-glyph') && !t.trim().length) return; setIcon(el, pick(t)); };
  fix();
  new MutationObserver(() => { if (!el.querySelector('svg,.u2-glyph')) fix(); }).observe(el, { childList: true, characterData: true, subtree: true });
}

export function applyUiV2() {
  if (!UI_V2) return;
  document.body.classList.add('ui2');
  for (const href of ['https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css', 'css/ui2.css']) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
  }
  // 이름표: 화혜목 별표 + 광장 이름
  const brand = $('brand');
  if (brand && !brand.querySelector('.u2-mark')) brand.insertAdjacentHTML('afterbegin', `<i class="u2-mark">${MARK}</i>`);
  // 위 도구
  const q = (sel) => document.querySelector(sel);
  setIcon(q('#tools .home-link i'), ICON.home);
  setIcon(q('#tPhoto i'), ICON.camera);
  setIcon(q('#tBig i'), ICON.type);
  setIcon(q('#tMe i'), ICON.person);
  setIcon(q('#tHelp i'), ICON.help);
  watch($('soundIcon'), (t) => (t.includes('🔇') ? ICON.soundOff : ICON.soundOn));
  watch($('bgmIcon'), (t) => (t.includes('🔕') ? ICON.musicOff : ICON.music));
  const me = q('#tMe span'); if (me) me.textContent = '캐릭터';      // 짧게 (원래 '캐릭터 재설정', 설명은 title 에 남아 있다)
  // 몸짓: 이모지 글자 대신 아이콘 칸
  const emoIcon = { bow: ICON.wave, lie: ICON.bed, jump: ICON.jump, dance: ICON.dance, sit: ICON.sit, chat: ICON.chat };
  document.querySelectorAll('#emotes .emo').forEach((b) => {
    const key = b.dataset.e || ({ runBtn: 'run', sitBtn: 'sit', chatBtn: 'chat' })[b.id] || '';
    const svg = emoIcon[key] || ICON.run;
    for (const n of [...b.childNodes]) if (n.nodeType === 3 && n.textContent.trim()) n.remove();
    if (!b.querySelector('i.u2')) b.insertAdjacentHTML('afterbegin', `<i class="u2">${svg}</i>`);
  });
  // 만들기 · 작품집
  setIcon(q('#bBag i'), ICON.bookmark);
  watch($('makeIcon'), () => (($('makeLabel') && $('makeLabel').textContent.includes('그리')) ? ICON.brush : ICON.note));
  const label = $('makeLabel');
  if (label) new MutationObserver(() => { const mi = $('makeIcon'); if (mi) setIcon(mi, label.textContent.includes('그리') ? ICON.brush : ICON.note); }).observe(label, { childList: true, characterData: true, subtree: true });
}
