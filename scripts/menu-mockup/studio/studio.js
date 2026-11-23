const workbench = document.querySelector('#studio-workbench');
const form = document.querySelector('#studio-form');
const fields = form.elements;
const submit = form.querySelector('[type="submit"]');
const error = document.querySelector('#studio-error');
const live = document.querySelector('.studio-live');
const visitor = document.querySelector('#studio-visitor');
const profile = visitor.querySelector('.studio-profile');
const venueInputs = [...form.querySelectorAll('[name="venue"]')];
const imageFormats = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const credits = {
  seomyeon: '화혜목 서면 광장 플레이 화면',
  gwangalli: 'lumoplank · CC0 1.0',
  haeundae: '부산광역시 · 공공누리 제1유형',
  'busan-station': 'bryan... · CC BY-SA 2.0',
};
let imageUrl = '';
let imageRevision = 0;

function text(root, selector, value) {
  root.querySelector(selector).textContent = value;
}

function secureUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function videoSource(url) {
  const youtubeHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'];
  const youtubeId = url.hostname === 'youtu.be' ? url.pathname.slice(1)
    : youtubeHosts.includes(url.hostname) ? url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)\/?$/)?.[1]
    : null;
  if (youtubeId && /^[\w-]{11}$/.test(youtubeId)) {
    return { embed: `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1` };
  }
  if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(url.hostname)) {
    const id = url.pathname.match(/^\/(?:video\/)?(\d+)\/?$/)?.[1];
    if (id) return { embed: `https://player.vimeo.com/video/${id}?autoplay=1` };
  }
  return { external: url.href };
}

function setScene(container, input, { title, artist, format }) {
  const stage = container.querySelector('.studio-scene');
  const backdrop = stage.querySelector('.studio-backdrop');
  stage.dataset.venue = input.value;
  stage.dataset.format = format;
  if (backdrop.getAttribute('src') !== input.dataset.photo) backdrop.src = input.dataset.photo;
  backdrop.alt = input.dataset.alt;
  text(stage, '[data-scene-venue]', input.dataset.name);
  text(stage, '[data-scene-type]', input.dataset.type);
  text(stage, '[data-scene-title]', title);
  text(stage, '[data-scene-author]', artist);
  return stage.querySelector('.studio-media');
}

function drawExample(container, venueId) {
  const performing = venueId === 'gwangalli';
  const media = setScene(container, venueInputs.find(input => input.value === venueId), {
    title: performing ? '바다가 들려준 리듬' : '노을이 머무는 자리',
    artist: performing ? '공연 예시 · 음악' : '전시 예시 · 그림',
    format: performing ? 'video' : 'image',
  });
  const art = document.createElement('div');
  art.className = `studio-demo-art studio-demo-art--${performing ? 'music' : 'art'}`;
  art.setAttribute('role', 'img');
  art.setAttribute('aria-label', performing ? '음악 파형을 표현한 공연 화면' : '노란 해와 바다를 그린 예시 작품');
  if (performing) {
    for (const height of [24, 46, 68, 36, 78, 54, 30, 60, 39]) {
      const bar = document.createElement('i');
      bar.style.setProperty('--bar', height + '%');
      art.append(bar);
    }
  }
  media.replaceChildren(art);
}

const exampleSection = document.querySelector('#studio-examples');
const exampleButtons = [...exampleSection.querySelectorAll('[data-example]')];
drawExample(document.querySelector('.studio-hero-visual'), 'seomyeon');
drawExample(exampleSection, 'seomyeon');
for (const button of exampleButtons) {
  button.addEventListener('click', () => {
    for (const item of exampleButtons) item.setAttribute('aria-pressed', String(item === button));
    drawExample(exampleSection, button.dataset.example);
    text(exampleSection, '#studio-example-note', button.dataset.example === 'gwangalli'
      ? '광안대교가 보이는 무대에서 관람객이 공연 영상을 만나는 장면입니다.'
      : '광장에 세운 액자에서 작품을 발견하고, 작품 옆에 놓인 활동명을 읽는 장면입니다.');
  });
}

function drawWork(container, interactive = false) {
  const venue = venueInputs.find(input => input.checked);
  const format = fields.format.value;
  const title = fields.title.value.trim() || '작품 제목';
  const artist = fields.artist.value.trim() || '활동명';
  const media = setScene(container, venue, { title, artist, format });
  const source = format === 'video' ? secureUrl(fields.video.value) : null;
  const image = format === 'image' ? imageUrl : '';
  const key = source?.href || image || format;
  text(container, '[data-photo-credit]', '배경 · ' + credits[venue.value]);
  if (!interactive && media.dataset.key === key) {
    const existingImage = media.querySelector('img');
    if (existingImage) existingImage.alt = title;
    return;
  }
  media.dataset.key = key;
  if (image) {
    const artwork = document.createElement('img');
    artwork.src = image;
    artwork.alt = title;
    media.replaceChildren(artwork);
    return;
  }
  if (source && interactive) {
    const video = videoSource(source);
    if (video.embed) {
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'studio-video-play';
      play.textContent = '영상 재생';
      play.addEventListener('click', () => {
        const frame = document.createElement('iframe');
        frame.src = video.embed;
        frame.title = title;
        frame.allow = 'autoplay; encrypted-media; picture-in-picture';
        frame.allowFullscreen = true;
        media.replaceChildren(frame);
        frame.focus();
      });
      media.replaceChildren(play);
    } else {
      const link = document.createElement('a');
      link.className = 'studio-video-play';
      link.href = video.external;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '영상 페이지 열기';
      media.replaceChildren(link);
    }
    return;
  }
  const placeholder = document.createElement('span');
  placeholder.className = 'studio-media-empty';
  placeholder.textContent = source ? '영상이 놓일 자리 · 관람객 화면에서 보기'
    : format === 'video' ? '영상 링크를 입력해 주세요' : '작품 이미지가 놓일 자리';
  media.replaceChildren(placeholder);
}

function syncFormat() {
  for (const label of form.querySelectorAll('[data-media-field]')) {
    const active = label.dataset.mediaField === fields.format.value;
    const input = label.querySelector('input');
    label.hidden = !active;
    input.disabled = !active;
    input.required = active;
  }
}

form.addEventListener('input', event => {
  if (event.target === fields.image) return;
  if (event.target === fields.format) syncFormat();
  error.textContent = '';
  drawWork(live);
});
fields.image.addEventListener('change', async () => {
  const revision = ++imageRevision;
  const file = fields.image.files[0];
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = '';
  error.textContent = '';
  drawWork(live);
  if (!file) {
    submit.disabled = false;
    return;
  }
  if (!imageFormats.includes(file.type) || file.size > 10 * 1024 * 1024) {
    fields.image.value = '';
    submit.disabled = false;
    error.textContent = '10MB 이하의 PNG, JPEG, WebP, GIF 파일을 선택해 주세요.';
    return;
  }
  const candidate = URL.createObjectURL(file);
  const image = new Image();
  image.src = candidate;
  submit.disabled = true;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(candidate);
    if (revision === imageRevision) {
      fields.image.value = '';
      submit.disabled = false;
      error.textContent = '이미지를 열 수 없습니다. 다른 파일을 선택해 주세요.';
    }
    return;
  }
  if (revision !== imageRevision) {
    URL.revokeObjectURL(candidate);
    return;
  }
  imageUrl = candidate;
  submit.disabled = false;
  drawWork(live);
});

form.addEventListener('submit', event => {
  event.preventDefault();
  error.textContent = '';
  const artist = fields.artist.value.trim();
  const title = fields.title.value.trim();
  const bio = fields.bio.value.trim();
  const socialValue = fields.social.value.trim();
  const social = secureUrl(socialValue);
  if (!artist || !title) {
    error.textContent = '활동명과 작품 제목을 입력해 주세요.';
    (artist ? fields.title : fields.artist).focus();
    return;
  }
  if (fields.format.value === 'video' && !secureUrl(fields.video.value)) {
    error.textContent = 'https://로 시작하는 영상 주소를 입력해 주세요.';
    fields.video.focus();
    return;
  }
  if (fields.format.value === 'image' && !imageUrl) {
    error.textContent = '작품 이미지를 선택해 주세요.';
    fields.image.focus();
    return;
  }
  if (socialValue && !social) {
    error.textContent = 'https://로 시작하는 SNS·포트폴리오 주소를 입력해 주세요.';
    fields.social.focus();
    return;
  }
  drawWork(visitor, true);
  text(profile, '[data-profile-name]', artist);
  text(profile, '[data-profile-discipline]', fields.discipline.value);
  const bioField = profile.querySelector('[data-profile-bio]');
  bioField.textContent = bio;
  bioField.hidden = !bio;
  const link = profile.querySelector('[data-profile-link]');
  if (social) link.href = social.href;
  else link.removeAttribute('href');
  link.hidden = !social;
  profile.querySelector('[data-profile-empty]').hidden = Boolean(social);
  profile.open = false;
  visitor.showModal();
});

visitor.querySelector('.studio-close').addEventListener('click', () => visitor.close());
visitor.addEventListener('close', () => {
  visitor.querySelector('.studio-media').replaceChildren();
  submit.focus();
});

syncFormat();
drawWork(live);
submit.disabled = false;
document.title = '화혜목 아티스트 스튜디오';
if (location.hash === '#write') workbench.scrollIntoView();
