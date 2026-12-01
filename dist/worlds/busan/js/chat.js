/*
 * 대화 (R13, 시연용 · 이 브라우저 안에서만. 서버로 보내지 않는다).
 *  - T 키 또는 화면의 말풍선 단추 → 아래쪽 입력 칸. Enter 로 보내고 Esc 로 닫는다. 최대 40자.
 *  - 보낸 말은 머리 위 말풍선으로 6초쯤 떠 있다가 사라진다.
 *  - 가까운 사람만 보인다: 말한 사람에게서 12m 안에서만 보이고, 멀어질수록 옅어진다 (ui.bubble 의 hear).
 *  - 화면 왼쪽 아래 작은 대화 기록 (최근 6줄, 접을 수 있다). 들린 말만 적힌다.
 * 예시 방문자(js/visitors.js)도 같은 say() 로 말한다.
 */
export const HEAR = 12, MAX_LEN = 40, SAY_SEC = 6;

/** zoneOf(pos): 그 자리가 들어 있는 아지트 id (없으면 null). 아지트 안의 말은 같은 아지트 사람에게는 12m, 바깥 사람에게는 6m 까지만 보인다 (R14) */
export const ROOM_OUT = 6;
export function buildChat({ ui, player, myName, headPos, onSend, zoneOf = () => null }) {
  const $ = (id) => document.getElementById(id);
  const bar = $('chatbar'), input = $('chatIn'), log = $('chatlog'), list = $('chatLines');
  const lines = [];
  const listener = () => player.pos;
  function addLine(name, text, me) {
    lines.push({ name, text, me });
    while (lines.length > 6) lines.shift();
    list.replaceChildren(...lines.map((l) => { const li = document.createElement('li'); if (l.me) li.className = 'me'; const b = document.createElement('b'); b.textContent = l.name; li.append(b, ' ' + l.text); return li; }));
    log.classList.remove('hidden');
  }
  /** 누군가 말한다. getPos: 머리 위 자리. 들을 수 있는 거리(12m) 안이면 기록에도 적는다 */
  function say(name, text, getPos, { me = false, cls = '' } = {}) {
    const t = String(text).slice(0, MAX_LEN);
    const rangeOf = (p, q) => { const zs = zoneOf(p); return zs && zs !== zoneOf(q) ? ROOM_OUT : HEAR; };
    ui.bubble(t, getPos, SAY_SEC, 'say' + (me ? ' me' : '') + (cls ? ' ' + cls : ''), 0, { hear: listener, range: rangeOf });
    const p = getPos();
    if (me || Math.hypot(p.x - player.pos.x, p.z - player.pos.z) <= rangeOf(p, player.pos)) addLine(name, t, me);
  }
  const api = {
    get open() { return !bar.classList.contains('hidden'); },
    show() { bar.classList.remove('hidden'); input.value = ''; setTimeout(() => input.focus(), 0); },
    hide() { bar.classList.add('hidden'); input.blur(); },
    say,
  };
  bar.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = input.value.trim().slice(0, MAX_LEN);
    if (t) { say(myName(), t, headPos, { me: true }); if (onSend) onSend(t); }
    input.value = '';
    api.hide();
  });
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); api.hide(); } });
  input.addEventListener('keyup', (e) => e.stopPropagation());
  $('chatFold').addEventListener('click', () => log.classList.toggle('fold'));
  $('chatBtn').addEventListener('click', () => (api.open ? api.hide() : api.show()));
  return api;
}
