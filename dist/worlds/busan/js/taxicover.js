/*
 * 택시 안 화면 (R12). 맵 사이를 오가는 동안 덮는 화면: 차창 틀 + 창밖으로 흐르는 불빛·건물 띠 + 작은 부산 지도.
 *  - 떠나는 페이지: main.js 가 document 에 'taxi-cover' 이벤트(detail: {from, to})를 보내면 덮고, 지도 선을 반쯤 그린 뒤 → 주소를 바꾼다.
 *  - 새 페이지: 주소에 ?from= 이 있으면 이 파일이 <body> 맨 앞에서 바로 같은 화면을 띄운다 (입장 화면이 끼지 않게).
 *    선을 마저 그리고, main.js 가 'taxi-ready' 이벤트를 보내면(맵 준비 끝) 그 위에서 사라진다.
 * 창밖 색은 출발 맵 시간대에서 도착 맵 시간대로 천천히 바뀐다. three.js 없이 DOM·canvas 만 쓴다 (먼저 떠야 하므로).
 * 이 파일은 모듈이 아닌 보통 스크립트다 (index.html 에서 <body> 맨 앞에 바로 읽는다).
 */
(function () {
  var SPOTS = { artroom: '서면 예술방', rooftop: '광안리 옥상 카페', terrace: '구남로 노천 탁자', steps: '부산역 계단 쉼터', deck: '광안리 데크 끝' };      // R14: 아지트로 가는 길이면 그 이름
  var NAMES = { seomyeon: '서면 광장', busanstation: '부산역 광장', gwangalli: '광안리 해변', gunamro: '해운대 구남로' };
  /* 시간대 색: [하늘 위, 하늘 아래(지평선), 불빛]. 서면 밤 · 부산역 해 질 녘~밤 · 광안리 노을 · 구남로 낮~오후 */
  var SKY = {
    seomyeon: ['#191734', '#4a2e6a', '#ffcf7a'],
    busanstation: ['#2a2d5a', '#c46e5a', '#ffd08a'],
    gwangalli: ['#d9708a', '#f5ad66', '#fff0c8'],
    gunamro: ['#77afdc', '#efdcae', '#ffffff'],
  };
  /* 지도 점: 실제 위치 관계 (경도·위도를 지도 상자 안으로). 해안선 한 줄 */
  var GEO = { seomyeon: [129.059, 35.158], busanstation: [129.041, 35.115], gwangalli: [129.118, 35.153], gunamro: [129.160, 35.163] };
  var COAST = [[129.005, 35.085], [129.03, 35.097], [129.045, 35.108], [129.06, 35.105], [129.075, 35.118], [129.09, 35.13], [129.105, 35.143], [129.12, 35.148], [129.135, 35.146], [129.145, 35.155], [129.165, 35.158], [129.19, 35.16]];
  var MW = 200, MH = 120;
  function mp(ll) { return [12 + (ll[0] - 129.0) / 0.19 * (MW - 24), MH - 14 - (ll[1] - 35.08) / 0.095 * (MH - 30)]; }
  var LINE_SEC = 1.7;      // 지도 선을 다 그리는 시간 (떠나는 페이지와 새 페이지가 나눠 쓴다)
  var KEY = 'hwahyemok.taxi';
  var LBL = { seomyeon: [-8, 4, 'end'], busanstation: [-8, 3, 'end'], gwangalli: [0, 18, 'middle'], gunamro: [8, 4, 'start'] };      // 이름표 자리: 점 옆 빈 곳 (R13: 선·해안선과 겹치지 않게. 서면·부산역은 왼쪽, 광안리는 아래 바다 쪽, 해운대는 오른쪽)

  function particle(name) {      // '광안리 해변으로', '해운대 구남로로'
    var c = name.charCodeAt(name.length - 1) - 0xac00, jong = c >= 0 && c <= 11171 ? c % 28 : 0;
    return name + (jong === 0 || jong === 8 ? '로' : '으로');
  }
  function hex(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { var A = hex(a), B = hex(b); return 'rgb(' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * t); }).join(',') + ')'; }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }

  function build(from, to, p0, spot) {
    var old = document.getElementById('taxi-cover'); if (old) old.remove();
    var box = el('div', 'tx-cover'); box.id = 'taxi-cover'; box.dataset.t = String(Math.round(performance.now()));      // 언제 떴는지 (첫 그림보다 먼저인지 확인용)
    var cv = el('canvas', 'tx-sky'); box.appendChild(cv);
    /* 차창 틀: 화면 전체 어두운 실내에 둥근 창 하나 + 가운데 기둥 */
    box.appendChild(el('div', 'tx-frame', '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path fill-rule="evenodd" d="M0 0H100V100H0Z M8 12 Q8 8 13 8 H87 Q92 8 92 13 V49 Q92 54 87 54 H13 Q8 54 8 49 Z"/><rect x="61" y="7" width="3.2" height="48" rx="1"/></svg>'));
    /* 작은 부산 지도 */
    var pts = { from: mp(GEO[from] || GEO.seomyeon), to: mp(GEO[to] || GEO.gwangalli) };
    var coast = COAST.map(mp), sea = 'M' + coast.map(function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' L') + ' L' + MW + ' ' + MH + ' L0 ' + MH + ' Z';
    var mx = (pts.from[0] + pts.to[0]) / 2, my = Math.min(pts.from[1], pts.to[1]) - 10;
    var route = 'M' + pts.from.join(' ') + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + pts.to.join(' ');
    var dots = Object.keys(GEO).map(function (k) { var q = mp(GEO[k]), on = k === from || k === to; return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + (on ? 4.2 : 3) + '" class="' + (k === to ? 'to' : k === from ? 'from' : '') + '"/><text x="' + (q[0] + LBL[k][0]).toFixed(1) + '" y="' + (q[1] + LBL[k][1]).toFixed(1) + '" text-anchor="' + LBL[k][2] + '">' + ({ seomyeon: '서면', busanstation: '부산역', gwangalli: '광안리', gunamro: '해운대' })[k] + '</text>'; }).join('');
    var map = el('div', 'tx-map', '<svg viewBox="0 0 ' + MW + ' ' + MH + '" aria-hidden="true"><path class="sea" d="' + sea + '"/><path class="coast" d="M' + coast.map(function (q) { return q.join(' '); }).join(' L') + '"/><path class="route" d="' + route + '" pathLength="1"/>' + dots + '</svg>');
    /* 차 안 아래쪽: 앞좌석 등받이 둘과 계기판 불빛 한 줄 (요금 미터는 없다) */
    box.appendChild(el('div', 'tx-dash'));
    box.appendChild(el('div', 'tx-seat l')); box.appendChild(el('div', 'tx-seat r'));
    /* 글과 지도를 한 판으로 */
    var card = el('div', 'tx-card');
    card.appendChild(el('p', 'tx-text', particle((spot && SPOTS[spot]) || NAMES[to] || to) + ' 가는 중'));
    card.appendChild(map);
    box.appendChild(card);
    document.body.appendChild(box);

    var g = cv.getContext('2d'), routeEl = map.querySelector('.route');
    var A = SKY[from] || SKY.seomyeon, B = SKY[to] || SKY.gwangalli;
    var t0 = performance.now(), p = p0, x = 0, raf = 0, done = false, wantHide = false, onLine = null;
    /* 창밖 풍경: 낮은 건물 띠 둘(먼 것·가까운 것)과 흐린 불빛. 미리 정해 두고 옆으로 흘린다 */
    var bands = [0, 1].map(function (k) { var a = [], w = 0; while (w < 2400) { var bw = 30 + Math.random() * 90; a.push([w, bw, (k ? 0.16 : 0.1) + Math.random() * (k ? 0.18 : 0.12)]); w += bw + Math.random() * 10; } return { list: a, len: w }; });
    var lights = []; for (var i = 0; i < 26; i++) lights.push([Math.random() * 2400, 0.3 + Math.random() * 0.45, 6 + Math.random() * 20, 0.25 + Math.random() * 0.5]);
    function size() { var r = window.devicePixelRatio > 1 ? 1.5 : 1; cv.width = Math.max(2, innerWidth * r); cv.height = Math.max(2, innerHeight * r); }
    size(); window.addEventListener('resize', size);
    function frame(now, byGuard) {
      var dt = Math.min(0.05, (now - (frame.last || now)) / 1000); frame.last = now;
      p = Math.min(1, p0 + (now - t0) / 1000 / LINE_SEC);
      x += dt * 260;
      var W = cv.width, H = cv.height, k = p * p * (3 - 2 * p);
      var sky = g.createLinearGradient(0, 0, 0, H * 0.7);
      sky.addColorStop(0, mix(A[0], B[0], k)); sky.addColorStop(1, mix(A[1], B[1], k));
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      var hz = H * 0.6, s = W / 1280;
      bands.forEach(function (b, bi) {      // 먼 건물 띠는 천천히, 가까운 띠는 빠르게
        var off = (x * (bi ? 1 : 0.35)) % b.len;
        g.fillStyle = bi ? 'rgba(14,14,22,.78)' : 'rgba(30,28,44,.45)';
        for (var j = 0; j < b.list.length; j++) {
          var q = b.list[j], bx = (q[0] - off) * s; if (bx < -200 * s) bx += b.len * s; if (bx > W) continue;
          var bh = q[2] * H; g.fillRect(bx, hz - bh, q[1] * s, bh + H);
        }
      });
      g.globalCompositeOperation = 'lighter';
      var lc = mix(A[2], B[2], k);
      lights.forEach(function (L) {
        var lx = ((L[0] - x * 1.6) % 2400 + 2400) % 2400 * s, ly = L[1] * H, r = L[2] * s * 2.2;
        var gr = g.createRadialGradient(lx, ly, 0, lx, ly, r);
        gr.addColorStop(0, lc.replace('rgb', 'rgba').replace(')', ',' + L[3] + ')')); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(lx - r, ly - r, r * 2, r * 2);
      });
      g.globalCompositeOperation = 'source-over';
      routeEl.style.strokeDashoffset = String(1 - p);
      if (p >= 1 && onLine) { var f = onLine; onLine = null; f(); }
      if (p >= 1 && wantHide && !done) hide();
      if (!done && !byGuard) raf = requestAnimationFrame(frame);      // 보조 타이머로 부른 장면은 새 갱신을 겹쳐 걸지 않는다
    }
    function hide() {
      done = true; box.classList.add('out');
      setTimeout(function () { cancelAnimationFrame(raf); window.removeEventListener('resize', size); box.remove(); }, 700);
    }
    requestAnimationFrame(function () { box.classList.add('on'); });
    raf = requestAnimationFrame(frame);
    var guard = setInterval(function () { if (done) { clearInterval(guard); return; } if (performance.now() - (frame.last || 0) > 250) { box.classList.add("on"); frame(performance.now(), true); } }, 120);      // 화면 갱신이 멈춘 탭(가려진 창 등)에서도 선이 끝까지 가고 걷히게
    return {
      progress: function () { return p; },
      /** 선이 p 까지 그려지면 cb */
      at: function (target, cb) { var chk = function () { if (p >= target) cb(); else setTimeout(chk, 40); }; chk(); },
      /** 선을 다 그린 뒤 사라진다 */
      finish: function () { wantHide = true; if (p >= 1 && !done) hide(); },
    };
  }

  var q = new URLSearchParams(location.search), from = q.get('from'), to = q.get('map');
  var cur = null;
  /* 새 페이지: 떠난 페이지에서 이어 받는다 (같은 이동이면 지도 선을 그리던 자리부터) */
  if (from && NAMES[from]) {
    var p0 = 0.5;
    try { var s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s && s.to === (to || 'seomyeon') && Date.now() - s.t < 20000) p0 = s.p; sessionStorage.removeItem(KEY); } catch (e) { /* 저장소를 못 쓰면 반부터 */ }
    cur = build(from, NAMES[to] ? to : 'seomyeon', p0, q.get('spot'));
  }
  document.addEventListener('taxi-ready', function () { if (cur) cur.finish(); });
  /* 떠나는 페이지: 덮고, 선을 반쯤 그리면 새 주소로 */
  document.addEventListener('taxi-cover', function (e) {
    var d = e.detail || {};
    cur = build(d.from, d.to, 0, d.spot);
    cur.at(0.5, function () {
      try { sessionStorage.setItem(KEY, JSON.stringify({ to: d.to, p: cur.progress(), t: Date.now() })); } catch (err) { /* 무시 */ }
      if (d.go) d.go();
    });
  });
})();
