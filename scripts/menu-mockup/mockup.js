const track = document.querySelector('.mock-world-track');
if (track) {
  const buttons = [...document.querySelectorAll('[data-world-step]')];
  const updateButtons = () => {
    buttons[0].disabled = track.scrollLeft <= 2;
    buttons[1].disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  };
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const step = track.children[1].offsetLeft - track.children[0].offsetLeft;
      track.scrollBy({
        left: Number(button.dataset.worldStep) * step,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    });
  }
  track.addEventListener('scroll', updateButtons, { passive: true });
  new ResizeObserver(updateButtons).observe(track);
  updateButtons();
}

const composer = document.querySelector('#mock-composer');
if (composer) {
  const form = document.querySelector('#mock-post-form');
  const fields = form.elements;
  const posts = document.querySelector('.mock-posts');
  const status = document.querySelector('#mock-feed-status');
  const empty = document.querySelector('#mock-board-empty');
  const error = document.querySelector('#mock-form-error');
  const filters = [...document.querySelectorAll('[data-feed-filter]')];
  let opener;

  function setFilter(kind) {
    for (const filter of filters) {
      filter.setAttribute('aria-pressed', String(filter.dataset.feedFilter === kind));
    }
    for (const post of posts.children) {
      post.hidden = kind !== 'all' && post.dataset.post !== kind;
    }
    empty.hidden = Boolean(posts.querySelector('[data-post]:not([hidden])'));
    empty.textContent = kind === 'all' ? '아직 게시물이 없어요.' : '이 형식의 게시물이 없어요.';
  }

  function updateFields() {
    for (const label of form.querySelectorAll('[data-post-input]')) {
      const selected = label.dataset.postInput === fields.kind.value;
      const input = label.querySelector('input');
      label.hidden = !selected;
      input.disabled = !selected;
      input.required = selected;
    }
    error.textContent = '';
  }

  function openComposer() {
    if (composer.open) return;
    opener = document.activeElement;
    composer.showModal();
    fields.kind.focus();
  }

  function checkHash() {
    if (location.hash === '#write') openComposer();
  }

  document.querySelector('[data-compose]').addEventListener('click', openComposer);
  document.querySelector('[data-compose-close]').addEventListener('click', () => composer.close());
  composer.addEventListener('close', () => {
    if (location.hash === '#write') history.replaceState(null, '', location.pathname + location.search);
    if (opener instanceof HTMLElement && opener !== document.body) opener.focus();
  });
  fields.kind.addEventListener('change', updateFields);
  window.addEventListener('hashchange', checkHash);
  updateFields();
  checkHash();

  for (const filter of filters) {
    filter.addEventListener('click', () => {
      setFilter(filter.dataset.feedFilter);
      status.textContent = '';
    });
  }

  posts.addEventListener('click', event => {
    const trigger = event.target.closest('[data-video]');
    if (!trigger) return;
    const frame = document.createElement('iframe');
    frame.className = 'mock-post-media';
    frame.title = trigger.getAttribute('aria-label');
    frame.src = `https://www.youtube-nocookie.com/embed/${trigger.dataset.video}?autoplay=1`;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.allowFullscreen = true;
    trigger.parentElement.replaceWith(frame);
    frame.focus();
  });

  function httpsUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) return url;
    } catch { /* Invalid URL. */ }
    return null;
  }

  function youtubeId(value) {
    const url = httpsUrl(value);
    if (!url) return null;
    let id;
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)\/?$/)?.[1];
    }
    return typeof id === 'string' && /^[\w-]{11}$/.test(id) ? id : null;
  }

  function element(tag, className, content) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = content;
    return node;
  }

  function link(url, label) {
    const anchor = element('a', '', label);
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const kind = fields.kind.value;
    const title = fields.title.value.trim();
    const author = fields.author.value.trim();
    const description = fields.description.value.trim();
    error.textContent = '';
    if (!title || !author) {
      error.textContent = '활동명과 제목을 입력해 주세요.';
      return;
    }

    let media;
    let externalLink;
    if (kind === 'image') {
      const file = fields.image.files[0];
      if (!file || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) {
        error.textContent = '10MB 이하의 PNG, JPEG, WebP 또는 GIF 이미지를 골라 주세요.';
        return;
      }
      const imageUrl = URL.createObjectURL(file);
      media = element('img', 'mock-post-media', '');
      media.alt = title;
      media.src = imageUrl;
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        await media.decode();
      } catch {
        URL.revokeObjectURL(imageUrl);
        error.textContent = '이미지를 열 수 없습니다. 다른 파일을 골라 주세요.';
        return;
      } finally {
        submit.disabled = false;
      }
      if (!composer.open) {
        URL.revokeObjectURL(imageUrl);
        return;
      }
    } else if (kind === 'video') {
      const id = youtubeId(fields.video.value);
      if (!id) {
        error.textContent = '올바른 YouTube 동영상 주소를 입력해 주세요.';
        return;
      }
      media = element('div', 'mock-post-media mock-video', '');
      const play = element('button', '', '▶');
      play.type = 'button';
      play.dataset.video = id;
      play.setAttribute('aria-label', `${title} 영상 재생`);
      media.append(play);
      externalLink = link(`https://www.youtube.com/watch?v=${id}`, 'YouTube에서 보기');
    } else {
      const url = httpsUrl(fields.link.value);
      if (!url) {
        error.textContent = 'https://로 시작하는 SNS 또는 포트폴리오 주소를 입력해 주세요.';
        return;
      }
      externalLink = link(url.href, `${url.hostname} 열기`);
    }

    const post = element('details', 'mock-post', '');
    post.dataset.post = kind;
    const summary = element('summary', 'mock-post-summary', '');
    const body = element('div', 'mock-post-body', '');
    const label = { image: '이미지', video: 'YouTube', link: 'SNS 링크' }[kind];
    summary.append(element('span', 'mock-post-title', title), element('span', 'mock-author', author), element('span', 'mock-post-kind', label));
    if (description) body.append(element('p', '', description));
    if (media) body.append(media);
    if (externalLink) body.append(externalLink);
    post.append(summary, body);
    posts.prepend(post);
    setFilter('all');
    status.textContent = '게시판에 미리보기 글을 추가했습니다.';
    form.reset();
    updateFields();
    composer.close();
    opener = summary;
    summary.focus();
  });
}
