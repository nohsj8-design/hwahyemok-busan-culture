const plaza = '/assets/redesign/backdrops/entry-plaza-desktop.webp';

const venues = [
  { id: 'seomyeon', name: '서면 광장', type: '야외 갤러리', photo: plaza, alt: '서면 로터리 부산탑과 광장이 보이는 화혜목 플레이 화면' },
  { id: 'gwangalli', name: '광안리', type: '바다 앞 공연 무대', photo: '/studio/gwangalli.webp', alt: '광안리 해변에서 본 밤의 광안대교' },
  { id: 'haeundae', name: '해운대', type: '해변 산책 전시', photo: '/studio/haeundae.webp', alt: '해운대 모래사장과 해안 건물' },
  { id: 'busan-station', name: '부산역', type: '도착 광장 미디어월', photo: '/studio/busan-station.webp', alt: '부산역 앞 광장과 역사' },
];

function scene(extra = '') {
  return `<div class="studio-scene ${extra}" data-venue="seomyeon">
    <img class="studio-backdrop" src="${plaza}" alt="${venues[0].alt}" width="1200" height="675">
    <div class="studio-venue-tag"><span data-scene-venue>서면 광장</span><small data-scene-type>야외 갤러리</small></div>
    <div class="studio-installation">
      <div class="studio-frame"><div class="studio-media"><span class="studio-media-empty">작품이 놓일 자리</span></div></div>
      <div class="studio-plaque"><strong data-scene-title>작품 제목</strong><span data-scene-author>활동명</span></div>
    </div>
  </div>`;
}

function venueOptions() {
  return venues.map((venue, index) => `<label class="studio-venue-option">
    <input type="radio" name="venue" value="${venue.id}" data-photo="${venue.photo}" data-alt="${venue.alt}" data-name="${venue.name}" data-type="${venue.type}" ${index === 0 ? 'checked' : ''}>
    <span class="studio-venue-body"><img src="${venue.photo}" alt="" width="200" height="100" loading="lazy"><strong>${venue.name}</strong><small>${venue.type}</small></span>
  </label>`).join('');
}

export const studioContent = `<link rel="stylesheet" href="/studio/studio.css">
<script src="/studio/studio.js" type="module"></script>
<div class="studio">
  <section class="studio-hero" aria-labelledby="studio-title">
    <div class="studio-intro">
      <p class="studio-kicker">화혜목 아티스트 스튜디오</p>
      <h1 id="studio-title">부산에<br>내 작품을 걸다</h1>
      <p class="studio-lead">서면 광장에 그림을 걸고, 광안리 바다 앞에서 음악을 들려주세요. 부산의 가상 공간에서 작품을 만난 관람객을 내 프로필과 SNS로 이어주는 홍보 스튜디오입니다.</p>
      <a class="studio-button" href="#studio-workbench">내 작품 배치하기</a>
      <a class="studio-text-link" href="#studio-examples">전시·공연 예시 보기</a>
    </div>
    <div class="studio-hero-visual" aria-label="서면 광장에 설치한 전시 예시">
      ${scene('studio-scene--demo')}
      <p class="studio-caption">전시 예시 · 화혜목 서면 광장</p>
    </div>
  </section>
  <section class="studio-examples" id="studio-examples" aria-labelledby="studio-example-title">
    <div><h2 id="studio-example-title">장소가 바뀌면, 작품을 만나는 방식도 달라져요</h2><p>광장의 액자와 바닷가 무대를 비교해 보세요.</p></div>
    <div class="studio-example-controls" role="group" aria-label="전시·공연 예시">
      <button type="button" data-example="seomyeon" aria-pressed="true">서면 광장 전시</button>
      <button type="button" data-example="gwangalli" aria-pressed="false">광안리 공연</button>
    </div>
    <div class="studio-example-visual">${scene('studio-scene--demo')}</div>
    <p class="studio-example-note" id="studio-example-note">광장에 세운 액자에서 작품을 발견하고, 작품 옆에 놓인 활동명을 읽는 장면입니다.</p>
  </section>
  <section class="studio-workbench" id="studio-workbench" aria-labelledby="studio-workbench-title">
    <header class="studio-section-heading"><h2 id="studio-workbench-title">내 작품 배치하기</h2><p>입력하는 동안 장면이 바뀝니다. 장소를 바꿔 작품이 어떻게 보이는지 비교해 보세요.</p></header>
    <div class="studio-workbench-grid">
      <form class="studio-form" id="studio-form" autocomplete="off">
        <fieldset>
          <legend>작품과 예술가 정보</legend>
          <label>활동 분야<select name="discipline"><option>그림</option><option>음악</option><option>공예</option><option>사진·영상</option><option>기타</option></select></label>
          <div class="studio-form-pair"><label>활동명<input name="artist" maxlength="40" required placeholder="예술가 또는 팀 이름"></label><label>작품 제목<input name="title" maxlength="70" required placeholder="작품의 이름"></label></div>
          <label>작품 형식<select name="format"><option value="image">작품 이미지</option><option value="video">영상 링크</option></select></label>
          <label data-media-field="image">작품 이미지<input type="file" name="image" accept="image/png,image/jpeg,image/webp,image/gif" required><small>PNG·JPEG·WebP·GIF, 10MB 이하</small></label>
          <label data-media-field="video" hidden>영상 링크<input type="url" name="video" placeholder="https://…" disabled><small>YouTube·Vimeo 또는 영상 페이지 주소</small></label>
          <label>예술가 소개 <small>(선택)</small><textarea name="bio" maxlength="240" rows="2" placeholder="관람객에게 들려주고 싶은 이야기"></textarea></label>
          <label>SNS·포트폴리오 <small>(선택)</small><input type="url" name="social" placeholder="https://…"></label>
        </fieldset>
        <fieldset><legend>부산 공간 고르기</legend><div class="studio-venue-options">${venueOptions()}</div></fieldset>
        <a class="studio-text-link studio-mobile-preview" href="#studio-placement">배치 미리보기로 이동</a>
        <p class="studio-error" id="studio-error" role="alert"></p>
        <button class="studio-button" type="submit" disabled>관람객 화면 보기</button>
        <p class="studio-notice">이 탭에서 미리 보는 시안입니다. 페이지를 새로 열면 입력이 초기화됩니다.</p>
      </form>
      <div class="studio-live" id="studio-placement" aria-labelledby="studio-live-title">
        <header><h3 id="studio-live-title">배치 미리보기</h3><span>입력 내용 반영</span></header>
        ${scene()}
        <p class="studio-live-credit" data-photo-credit>배경 · 화혜목 서면 광장 플레이 화면</p>
      </div>
    </div>
  </section>
  <dialog class="studio-dialog" id="studio-visitor" aria-labelledby="studio-visitor-title">
    <div class="studio-dialog-inner">
      <header><div><p class="studio-kicker">화혜목 아티스트 스튜디오</p><h2 id="studio-visitor-title">관람객 미리보기</h2></div><button type="button" class="studio-close" aria-label="미리보기 닫기">×</button></header>
      ${scene()}
      <p class="studio-live-credit" data-photo-credit></p>
      <details class="studio-profile">
        <summary><span>예술가 프로필</span><strong data-profile-name></strong><span data-profile-discipline></span></summary>
        <div class="studio-profile-body"><p data-profile-bio hidden></p><a class="studio-button" data-profile-link target="_blank" rel="noopener noreferrer" hidden>기존 SNS·포트폴리오 열기</a><p data-profile-empty hidden>작업대에서 SNS·포트폴리오 주소를 추가할 수 있어요.</p></div>
      </details>
      <p class="studio-notice">내 작업대에서만 확인할 수 있는 미리보기입니다.</p>
    </div>
  </dialog>
  <details class="studio-credits"><summary>공간 배경 출처</summary><ul>
    <li>서면 광장 · 화혜목 플레이 화면</li>
    <li>광안리 · lumoplank, <a href="https://commons.wikimedia.org/wiki/File:Gwangan_Bridge_and_Gwangalli_Beach_-_Gwangalli2721.jpg">CC0 1.0 원본</a></li>
    <li>해운대 · 부산광역시, <a href="https://commons.wikimedia.org/wiki/File:Busan_City_Haeundae_Beach.jpg">공공누리 제1유형 원본</a></li>
    <li>부산역 · bryan..., <a href="https://commons.wikimedia.org/wiki/File:Busan_Station_Busan_(31885854218).jpg">CC BY-SA 2.0 원본</a></li>
  </ul></details>
</div>`;
