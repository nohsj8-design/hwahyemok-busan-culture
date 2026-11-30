import { homeContent, placeContent, places, worldUrl } from './pages.mjs';
import { studioContent } from './studio/studio.mjs';

export const redirects = new Map([
  ['/artists.html', '/heritage.html'], ['/indie.html', '/heritage.html'],
  ['/loading-mokgong.html', '/gwangalli.html'], ['/loading-hwahye.html', '/haeundae.html'],
  ['/spaces.html', '/main.html#worlds'],
]);

export async function renderMenuMockup(readSource, { preview = true } = {}) {
  const [home, heritage, appSource, guideSource] = await Promise.all([
    readSource('main.html'), readSource('heritage.html'), readSource('app.js'), readSource('navigation-guide.mjs'),
  ]);
  const mainPattern = /(<main\b[^>]*id="main"[^>]*>)([\s\S]*?)(<\/main>)/;

  function shell(html) {
    let result = html.replace('</head>', '  <link rel="stylesheet" href="/mockup.css"><script src="/mockup.js" defer></script>\n</head>')
      .replace('>부산 로컬 디지털 체험</strong>', '>부산 로컬 디지털 체험 · 메뉴 목업</strong>')
      .replaceAll(/>예술가(?:<span class="nav-pill is-soon">준비 중<\/span>)?(?=<\/a>)/g, '>예술가 소개')
      .replace('<title>화혜목 — 예술가</title>', '<title>화혜목 — 예술가 소개</title>')
      .replace('placeholder="예: 화혜 공방은 언제 열리나요?"', 'placeholder="예: 부산역 맵을 보고 싶어요"')
      .replace('href="/map.html" data-nav="space"', 'href="/main.html#worlds" data-nav="space"')
      .replace(/(<div class="nav-group"[^>]*>[\s\S]*?<\/span>공간<\/span>)[\s\S]*?<\/div>/, (_, heading) => {
        const links = [['서면 광장', worldUrl(), 'plaza', 'seomyeon'], ...places.map(p => [p.name, worldUrl(p.map), p.route, 'space'])];
        return heading + links.map(([name, url, route, icon]) =>
          `<a href="${url}" data-nav="${route}"><span class="nav-icon" data-icon="${icon}" aria-hidden="true"></span>${name}<span class="nav-pill is-open">입장 가능</span></a>`
        ).join('') + '</div>';
      });
    if (preview) result = result.replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex">');
    return result;
  }

  function replaceMain(html, render) {
    return html.replace(mainPattern, (_, start, content, end) => start + render(content) + end);
  }

  const pages = new Map([
    ['/main.html', shell(replaceMain(home, homeContent))
      .replaceAll('부산의 무형유산 장인과 인디 작가를 세 개의 공간에서 만나는 화혜목 디지털 체험. 첫 공간 서면 광장을 공개했습니다.', '부산의 네 공간과 작품을 가상 공간에 배치하는 화혜목 아티스트 스튜디오를 둘러보세요.')
      .replace('누구나 작품을 소개하는 게시판', '부산 월드에 내 작품을 배치하는 스튜디오')
      .replace('게시판 보기</a>', '스튜디오 보기</a>')],
    ['/heritage.html', shell(replaceMain(heritage, () => studioContent))
      .replaceAll(/화혜목 — 예술가(?: 소개)?/g, '화혜목 아티스트 스튜디오')
      .replaceAll('부산의 무형유산 장인과 인디 작가를 세 개의 공간에서 만나는 화혜목 디지털 체험. 첫 공간 서면 광장을 공개했습니다.', '부산의 가상 공간에 작품을 배치하고, 관람객이 보는 전시와 예술가 프로필을 미리 확인하세요.')],
  ]);
  for (const place of places) {
    const template = place.route === 'station' ? 'loading-mokgong.html' : `loading-${place.route}.html`;
    const page = replaceMain(await readSource(template), () => placeContent(place))
      .replace(/data-view="(?:mokgong|hwahye)"/, `data-view="${place.route}"`)
      .replaceAll(/목공방 \(가제\)|화혜 공방 \(가제\)/g, place.name);
    const description = `${place.name}의 주요 지점을 표시한 화혜목 맵 목업입니다.`;
    pages.set(`/${place.id}.html`, shell(page)
      .replaceAll(`https://hwahyemok-busan-culture.vercel.app/${template}`, `https://hwahyemok-busan-culture.vercel.app/${place.id}.html`)
      .replaceAll('부산의 무형유산 장인과 인디 작가를 세 개의 공간에서 만나는 화혜목 디지털 체험. 첫 공간 서면 광장을 공개했습니다.', description));
  }

  const mobileLinks = [
    ['MAIN', '/main.html', 'main'],
    ['서면 광장', worldUrl(), 'seomyeon'],
    ...places.map(place => [place.name, worldUrl(place.map), place.route === 'station' ? 'space' : place.route]),
    ['예술가 소개', '/heritage.html', 'artists'],
    ['화혜목 이야기', '/about.html', 'story'],
    ['나의 모음집', '/collection.html', 'collection'],
  ].map(([name, href, icon]) => `<a href="${href}"><span aria-hidden="true" class="nav-icon" data-icon="${icon}"></span>${name}</a>`).join('');

  const navigationApp = appSource
    .replace("mokgong:'/loading-mokgong.html',hwahye:'/loading-hwahye.html'", "mokgong:'/gwangalli.html',hwahye:'/haeundae.html',station:'/busan-station.html'")
    .replaceAll("heritage:'예술가'", "heritage:'아티스트 스튜디오'")
    .replace("['heritage','예술가','무형유산 장인 인디 작가 공예 목조각 화혜 음악 창작'],['mokgong','목공방 (가제)','나무 목조각 공방'],['hwahye','화혜 공방 (가제)','꽃신 화혜 가죽 비단 공방']", "['heritage','예술가 소개','공개 창작 피드 작품 이미지 동영상 유튜브 SNS 인스타그램 연주'],['mokgong','광안리','광안대교 해변'],['hwahye','해운대','해안 해변'],['station','부산역','부산역 광장 기차']")
    .replace("['mokgong','hwahye'].includes(route)", "['mokgong','hwahye','station'].includes(route)")
    .replace("mokgong:'목공방 (가제)',hwahye:'화혜 공방 (가제)'", "mokgong:'광안리',hwahye:'해운대',station:'부산역'")
    .replace("currentRoute==='hwahye'?'hwm-soon is-hwahye':", '')
    .replace("currentRoute==='mokgong'?'hwm-soon is-mokgong':", '')
    .replace("['plaza','loading','mokgong','hwahye']", "['plaza','loading','mokgong','hwahye','station']")
    .replace('목공방과 화혜 공방은 준비 중입니다.', '광안리 해변·해운대 구남로·부산역 광장에도 입장할 수 있습니다.')
    .replace(/case 'menu':openModal\([\s\S]*?;break;/, () => `case 'menu':openModal(${JSON.stringify(`<div class="modal-inner"><h2 id="modal-title">화혜목</h2><nav class="hwm-mobile-menu" aria-label="모바일 메뉴">${mobileLinks}</nav></div>`)},'menu');break;`);

  const guide = guideSource
    .replace("mokgong:'목공방 (가제)',hwahye:'화혜 공방 (가제)',heritage:'예술가'", "mokgong:'광안리',hwahye:'해운대',station:'부산역',heritage:'예술가 소개'")
    .replace('서면 광장, 목공방, 화혜 공방 세 공간과 예술가 자리를 안내해요.', '부산의 네 공간과 아티스트 스튜디오를 안내해요.')
    .replace(/  if\(\/목공방[^\n]+/, `  if(/부산역/.test(q))return answer('부산역 맵에 입장할 수 있어요.',[route('station')]);
    if(/광안리|광안대교|목공방/.test(q))return answer('광안리 맵에 입장할 수 있어요.',[route('mokgong')]);
    if(/해운대|화혜공방/.test(q))return answer('해운대 맵에 입장할 수 있어요.',[route('hwahye')]);
    if(/예술가|스튜디오|창작피드|작품소개|인스타|유튜브/.test(q))return answer('아티스트 스튜디오에서 부산 공간에 내 작품을 배치하고 관람객이 볼 화면을 미리 확인할 수 있어요.',[route('heritage')]);`)
    .replace('예술가 페이지에서 무형유산 장인과 인디 작가 자리를 볼 수 있어요. 아직 소개는 준비 중입니다.', '아티스트 스튜디오에서 가상 전시·공연을 미리 볼 수 있어요.');
  return { pages, navigationApp, guide, shell };
}
