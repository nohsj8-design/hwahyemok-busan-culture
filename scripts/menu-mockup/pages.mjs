export const places = [
  { id: 'gwangalli', map: 'gwangalli', route: 'mokgong', name: '광안리 해변', english: 'GWANGALLI', line: '광안대교 너머로 이어지는 밤바다', feature: '광안대교', spot: '해변 산책로' },
  { id: 'haeundae', map: 'gunamro', route: 'hwahye', name: '해운대 구남로', english: 'HAEUNDAE', line: '모래사장과 도시가 만나는 해안', feature: '해운대 해변', spot: '해변 광장' },
  { id: 'busan-station', map: 'busanstation', route: 'station', name: '부산역 광장', english: 'BUSAN STATION', line: '부산에 도착하는 첫 장면', feature: '부산역', spot: '역 앞 광장' },
];

export const worldUrl = map => map ? `/worlds/busan/index.html?map=${map}` : '/worlds/busan/index.html';

export function placeArt(place, showLabels = false) {
  return `<div class="place-art place-art--${place.id}" ${showLabels ? '' : 'aria-hidden="true"'}>
    <div class="place-water"></div><div class="place-route"></div>
    <span class="place-pin place-pin--feature"><span>${place.feature}</span></span>
    <span class="place-pin place-pin--spot"><span>${place.spot}</span></span>
  </div>`;
}

function placeCard(place) {
  return `<article class="world-card is-open place-card" id="world-${place.id}">
    <div class="world-cover"><img src="/assets/world-cards/${place.map}.jpg" alt="${place.name} 플레이 화면" width="880" height="460"><span class="cover-status">입장 가능</span></div>
    <div class="world-body"><h2>${place.name}</h2><p class="hook">${place.line}</p>
      <a class="play-btn" href="${worldUrl(place.map)}"><span class="play-ko">${place.name} 입장</span></a>
    </div>
  </article>`;
}

function homeArtist() {
  return `<section class="mock-home-artists" id="artists" aria-labelledby="artists-title">
    <div><h2 id="artists-title">예술가 소개</h2><p>누구나 작품을 소개하는 게시판</p></div>
    <a class="mock-button mock-button--secondary" href="/heritage.html">게시판 보기</a>
  </section>`;
}

export function homeContent(main) {
  const plaza = main.match(/<article class="world-card is-open"[\s\S]*?<\/article>/)[0]
    .replace(/(<a class="play-btn"[^>]*>[\s\S]*?<\/a>)(\s*)(<a class="bridge"[^>]*>[\s\S]*?<\/a>)/, '$3$2$1')
    .replace('href="/map.html"', 'href="/worlds/busan/index.html"')
    .replace('/heritage.html#indie', '/heritage.html')
    .replace('이 공간과 이어질 작가 자리 →', '예술가 소개 둘러보기');
  const remaining = main.slice(main.indexOf('<nav class="info-row"'));
  return `<section class="worlds mock-worlds" id="worlds" aria-labelledby="worlds-title">
    <div class="worlds-head"><div><div class="eyebrow">WORLD SELECT / 공간으로 들어가기</div><h1 id="worlds-title">어느 공간부터 걸어 볼까요?</h1></div>
      <p class="hwm-origin"><b>화혜목</b>은 전통 가죽신 화혜신의 ‘화혜’와 불상 목조각의 ‘목’을 이어 만든 이름입니다. <a href="/about.html">화혜목 이야기 →</a></p>
    </div>
    <div class="mock-world-controls"><p>부산의 공간 4곳 <span>· 옆으로 밀어 더 보기</span></p>
      <div class="mock-scroll-buttons"><button type="button" data-world-step="-1" aria-controls="mock-world-track" aria-label="이전 맵" disabled>‹</button><button type="button" data-world-step="1" aria-controls="mock-world-track" aria-label="다음 맵">›</button></div>
    </div>
    <div class="world-row mock-world-track" id="mock-world-track" tabindex="0" role="region" aria-label="부산 맵 가로 목록">
      ${plaza}${places.map(placeCard).join('')}
    </div>
  </section>
  <div class="section-divider" aria-hidden="true"><img src="/assets/redesign/ui/divider-ornament.svg" alt=""></div>
  ${homeArtist()}${remaining}`;
}

export function placeContent(place) {
  return `<section class="mock-page mock-place-page" aria-labelledby="place-title">
    <a class="mock-back" href="/main.html#worlds">공간 목록</a>
    <header class="mock-place-header"><div><div class="eyebrow">${place.english}</div><h1 id="place-title">${place.name}</h1><p>${place.line}</p></div><span class="mock-label">맵 목업</span></header>
    <figure class="mock-place-figure">${placeArt(place, true)}<figcaption>${place.name}의 주요 지점을 표시한 임시 개념도입니다.</figcaption></figure>
    <nav class="mock-other-places" aria-label="다른 맵"><a href="/map.html">서면 광장</a>${places.filter(other => other !== place).map(other => `<a href="/${other.id}.html">${other.name}</a>`).join('')}</nav>
  </section>`;
}

export const artistContent = `<section class="mock-page mock-artists" aria-labelledby="artist-title">
  <header class="mock-board-header">
    <h1 id="artist-title">예술가 소개</h1>
    <p>직업 예술가도 취미 창작자도 이미지, YouTube 영상, SNS 링크로 작품을 소개할 수 있어요.</p>
  </header>
  <section class="mock-board" id="feed" aria-label="작품 게시판">
    <div class="mock-board-toolbar"><div class="mock-filters" role="group" aria-label="콘텐츠 형식">
      <button type="button" data-feed-filter="all" aria-pressed="true">전체</button><button type="button" data-feed-filter="image" aria-pressed="false">이미지</button><button type="button" data-feed-filter="video" aria-pressed="false">동영상</button><button type="button" data-feed-filter="link" aria-pressed="false">SNS 링크</button>
    </div><button class="mock-button" type="button" data-compose>글쓰기</button></div>
    <p role="status" id="mock-feed-status"></p>
    <div class="mock-post-columns" aria-hidden="true"><span>제목</span><span>작성자</span><span>형식</span></div>
    <div class="mock-posts"></div>
    <p class="mock-board-empty" id="mock-board-empty">아직 게시물이 없어요.</p>
    <p class="mock-board-note">목업에서 작성한 글은 이 탭에서만 보이고, 새로고침하면 지워집니다.</p>
  </section>
  <dialog class="mock-composer" id="mock-composer" aria-labelledby="mock-compose-title">
    <form id="mock-post-form">
      <div class="mock-composer-head"><h2 id="mock-compose-title">내 작품 소개하기</h2><button type="button" data-compose-close aria-label="글쓰기 닫기">×</button></div>
      <p>미리보기용 글입니다. 이 페이지에서만 보이며 새로고침하면 지워집니다.</p>
      <label>게시물 형식<select name="kind"><option value="image">이미지 업로드</option><option value="video">YouTube 영상</option><option value="link">SNS·포트폴리오 링크</option></select></label>
      <label>활동명<input name="author" maxlength="40" required></label>
      <label>제목<input name="title" maxlength="80" required></label>
      <label data-post-input="image">작품 이미지<input type="file" name="image" accept="image/png,image/jpeg,image/webp,image/gif" required></label>
      <label data-post-input="video" hidden>YouTube 주소<input type="url" name="video" placeholder="https://www.youtube.com/watch?v=…" disabled></label>
      <label data-post-input="link" hidden>SNS·포트폴리오 주소<input type="url" name="link" placeholder="https://www.instagram.com/…" disabled></label>
      <label>작품 설명 <span>(선택)</span><textarea name="description" maxlength="500" rows="3"></textarea></label>
      <p id="mock-form-error" role="alert"></p>
      <button class="mock-button" type="submit">미리보기 등록</button>
    </form>
  </dialog>
</section>`;
