// Site navigation only. Answers and destinations come from the existing catalog.
export const DEMO_NOTICE = '체험은 시연용 기획 예시입니다. 실제 운영·예약·결제 또는 예술가 출연이 확정된 행사가 아닙니다.';
export const ROUTES = {
  home: 'MAIN', films: '무형유산 예술가', artists: '인디 예술가',
  experiences: '프로그램 참여', about: '화혜목 이야기'
};
const routeAction = (route, label = ROUTES[route], extra = {}) => ({kind:'route', route, label, ...extra});
const compact = text => text.toLowerCase().replace(/\s/g, '');
const matches = (text, pattern) => pattern.test(text);

export function createNavigationGuide({films, programs}) {
  const menuActions = () => [
    routeAction('films'), routeAction('artists'), routeAction('experiences'), routeAction('about'),
    {kind:'collection', tab:'saved', label:'저장한 영상'},
    {kind:'collection', tab:'bookings', label:'시연 신청 내역'}
  ];
  const filmAction = f => ({kind:'film', id:f.id, label:`영상 보기: ${f.title}`});
  const programAction = p => ({kind:'program', id:p.id, label:`시연 체험 상세: ${p.title}`});
  const result = (text, actions, state = {}) => ({text, actions, state});
  const start = (context = {}) => result(
    `현재 메뉴는 ‘${ROUTES[context.route] || '홈'}’입니다. 메뉴 이름이나 관심 있는 예술가·영상·체험을 알려주세요. 예: “목조각 영상”, “2만원 이하 체험”, “신청 방법”.`,
    menuActions()
  );

  function reply(input, context = {}, previous = {}) {
    const raw = String(input).trim().slice(0,300);
    const q = compact(raw);
    if (/영상|유튜브|asmr|다큐|예술가|아티스트|미등록 예술가|미등록 예술가|보수동|미등록 예술가/.test(q)) return result('영상과 실존 예술가 소개는 현재 모두 공란입니다. 권리 확인 후 등록 예정이며, 실제 예술가의 제휴·출연은 없습니다.', [routeAction('films','영상 등록 상태'),routeAction('artists','예술가 등록 상태')],{});
    if (!q || matches(q,/^(안녕|안녕하세요|시작|도움말|메뉴|사이트맵|처음부터)[.!?~]*$/)) return start(context);
    if (matches(q,/현재|지금화면|여기서|이화면|사용법|어떻게둘러/)) {
      const route = ROUTES[context.route] ? context.route : 'home';
      const help = {
        home:'영상에서 관심 있는 이야기를 발견하고 관련 체험으로 이어갈 수 있어요.',
        films:'분류로 영상을 고르고, 재생 화면에서 관련 시연 체험을 열 수 있어요. 책갈피로 영상을 저장할 수 있어요.',
        artists:'소개된 예술가의 영상을 볼 수 있어요. 장인과 인디 밴드 중 관심 있는 쪽을 알려주세요.',
        experiences:'장르와 가격·소요 시간을 확인하고, ‘비교 담기’로 2~3개를 비교할 수 있어요. 신청은 시연입니다.',
        about:'화혜목 이름의 유래와 플랫폼이 제안하는 부산 예술 여행을 읽을 수 있어요.'
      };
      return result(`현재 ‘${ROUTES[route]}’ 화면입니다. ${help[route]}`, menuActions(), previous);
    }
    if (matches(q,/개인정보|대화저장|채팅저장|서버|외부전송/)) return result(
      '이 도우미는 사이트에 등록된 메뉴와 콘텐츠를 기준으로 안내합니다. 대화는 외부로 전송하거나 저장하지 않으며 새로고침하면 지워집니다. 개인정보를 입력할 필요가 없어요.',
      [{kind:'info', page:'privacy', label:'개인정보·저장 안내'}], previous);
    if (matches(q,/취소|신청내역|예약내역|신청확인|예약확인|신청조회|예약조회/)) return result(
      `‘나의 모음집 → 시연 신청’에서 저장된 내역을 확인하고 개별 취소할 수 있어요. 현재 이 브라우저에 저장된 시연 신청은 ${context.bookingCount || 0}건입니다. 도우미가 대신 취소하지는 않습니다. ${DEMO_NOTICE}`,
      [{kind:'collection', tab:'bookings', label:'시연 신청 내역 열기'}], previous);
    if (matches(q,/저장|모음집|책갈피|찜/)) return result(
      `영상 카드의 책갈피를 누르면 ‘나의 모음집’에 저장돼요. 현재 이 브라우저에 저장된 영상은 ${context.savedCount || 0}편입니다.`,
      [{kind:'collection', tab:'saved', label:'저장한 영상 열기'}, routeAction('films')], previous);
    if (matches(q,/실제|진짜|확정|제휴|결제|운영하|예약가능|참여가능/)) return result(
      `${DEMO_NOTICE} 실제 예약 가능한 행사나 잔여석 정보는 제공하지 않습니다. 사이트에서 탐색·비교·신청 흐름만 체험할 수 있어요.`,
      [routeAction('experiences','시연 프로그램 살펴보기'), {kind:'info',page:'notice',label:'이용 안내'}], previous);
    if (matches(q,/신청방법|예약방법|신청어떻게|예약어떻게|어떻게신청|어떻게예약/)) return result(
      `‘직접 경험하기’에서 프로그램 선택 → 날짜·인원 입력 (별명은 선택) → 시연 안내 확인 → ‘체험 신청해보기’ 순서로 진행하세요. 결과는 ‘나의 모음집 → 시연 신청’에서 확인합니다. ${DEMO_NOTICE}`,
      [routeAction('experiences','프로그램 선택하기'),{kind:'collection',tab:'bookings',label:'시연 신청 내역'}], previous);
    if (matches(q,/이름|뜻|유래|화혜목이|화혜목소개|브랜드|이야기|소개페이지/)) return result(
      '화혜목은 전통 가죽신 ‘화혜신’의 화혜와 목조각의 목을 이어 만든 이름입니다. ‘화혜목 이야기’에서 이름과 플랫폼의 취지를 읽어보세요.',
      [routeAction('about')], {topic:'about'});
    if (matches(q,/^(홈|메인|처음화면|돌아가기)(으로|로|가줘|가기|이동|보여줘)*$/)) return result('홈에서 영상 큐레이션과 시연 체험을 함께 둘러보세요.',[routeAction('home')],{});

    const asksFilms = matches(q,/영상|동영상|유튜브|asmr|다큐|뮤직비디오|작업과정|브이로그|vlog/);
    const asksPrograms = matches(q,/체험|경험|프로그램|신청|예약|클래스|워크숍|비교|예산|저렴|싼/);
    const relates = matches(q,/관련|이영상|그영상|이체험|그체험|이거|그거/);
    const craft = matches(q,/전통|공예|무형|장인|목조각|나무|조각|가죽|화혜장|미등록 예술가|미등록 예술가|asmr/);
    const music = matches(q,/인디|음악|밴드|보수동|미등록 예술가|saysueme|리스닝|공연/);
    const budgetMatch = raw.replaceAll(',','').match(/(\d+(?:\.\d+)?)\s*(만|천)?\s*원/);
    const hours = raw.match(/(\d+(?:\.\d+)?)\s*시간/);
    const minutes = raw.match(/(\d+)\s*분/);
    const area = q.match(/금정구|사하구|수영구|해운대구|영도구|부산진구|남구|동구|서구|연제구|기장군|사상구|북구|중구|동래구|강서구/)?.[0];
    const hasConstraints = Boolean(budgetMatch || hours || minutes || area);
    const priorFilmIds = previous.filmIds?.length ? previous.filmIds : context.lastViewed?.kind === 'film' ? [context.lastViewed.id] : [];
    const priorProgramIds = previous.programIds?.length ? previous.programIds : context.lastViewed?.kind === 'program' ? [context.lastViewed.id] : [];
    const namedFilms = films.filter(f => {
      const aliases = [f.title, f.original, f.artist, f.artist.replace(/^(목조각장|화혜장) /,''), f.artist.split(' ')[0]];
      if (f.id === 'wood') aliases.push('미등록 예술가','목조각');
      if (f.id === 'shoes') aliases.push('미등록 예술가','화혜장','화혜신');
      if (f.id === 'live') aliases.push('미등록 예술가');
      if (f.id === 'oldtown') aliases.push('미등록 예술가','say sue me','old town');
      return aliases.some(alias => compact(alias).length >= 2 && q.includes(compact(alias)));
    });

    const relatedProgramRequest = relates && matches(q,/관련체험|관련프로그램|영상.*(?:체험|프로그램)/);
    const relatedFilmRequest = relates && matches(q,/관련영상|체험.*영상/);
    const programMode = !relatedFilmRequest && (asksPrograms && !asksFilms || relatedProgramRequest || hasConstraints || previous.topic === 'program' && !asksFilms && matches(q,/얼마|가격|소요|시간|장소|어디|인원|날짜|일정|언제|더|다른|추천|전통|인디/));
    if (programMode) {
      const constraints = relates || !asksPrograms && previous.topic === 'program' && !craft && !music ? {...previous.constraints} : {};
      if (craft) constraints.category = '전통 공예';
      if (music) constraints.category = '인디 음악';
      if (area) constraints.area = area;
      if (budgetMatch) {
        const value = Number(budgetMatch[1]) * (budgetMatch[2] === '만' ? 10000 : budgetMatch[2] === '천' ? 1000 : 1);
        const suffix = raw.replaceAll(',','').slice(budgetMatch.index + budgetMatch[0].length).trim();
        delete constraints.minPrice;delete constraints.maxPrice;
        constraints[/^(이상|초과)/.test(suffix)?'minPrice':'maxPrice']=value;
        constraints.priceExclusive=/^(미만|초과)/.test(suffix);
      }
      if (hours || minutes) {
        const value=Number(hours?.[1] || 0)*60+Number(minutes?.[1] || 0);
        const last=minutes || hours;
        const suffix=raw.slice(last.index+last[0].length).trim();
        delete constraints.minDuration;delete constraints.maxDuration;
        constraints[/^(이상|초과)/.test(suffix)?'minDuration':'maxDuration']=value;
        constraints.durationExclusive=/^(미만|초과)/.test(suffix);
      }
      let selected = programs.filter(p => (!constraints.category || p.category === constraints.category) && (!constraints.area || p.area === constraints.area)
        && (constraints.maxPrice == null || (constraints.priceExclusive?p.price<constraints.maxPrice:p.price<=constraints.maxPrice))
        && (constraints.minPrice == null || (constraints.priceExclusive?p.price>constraints.minPrice:p.price>=constraints.minPrice))
        && (constraints.maxDuration == null || (constraints.durationExclusive?p.duration<constraints.maxDuration:p.duration<=constraints.maxDuration))
        && (constraints.minDuration == null || (constraints.durationExclusive?p.duration>constraints.minDuration:p.duration>=constraints.minDuration)));
      const linkedFilms = namedFilms.length ? namedFilms.map(f=>f.id) : relates ? priorFilmIds : [];
      if (linkedFilms.length) selected = selected.filter(p=>linkedFilms.includes(p.film) || linkedFilms.some(id=>films.find(f=>f.id===id)?.program===p.id));
      if (matches(q,/나무|목조각|조각/)) selected = selected.filter(p=>p.id==='carving');
      if (matches(q,/가죽|화혜|미등록 예술가/)) selected = selected.filter(p=>p.id==='leather');
      if (relates && !linkedFilms.length && priorProgramIds.length) selected = selected.filter(p=>priorProgramIds.includes(p.id));
      const cheapest = matches(q,/저렴|싼|가격낮|최저/);
      if (cheapest) selected.sort((a,b)=>a.price-b.price);
      const state = {topic:'program', programIds:selected.map(p=>p.id), constraints};
      if (!selected.length) return result(`이 사이트의 기획 프로그램 중 해당 조건에 맞는 항목이 없어요. 조건을 바꾸거나 전체 목록을 확인해보세요. ${DEMO_NOTICE}`, [routeAction('experiences','전체 시연 체험 보기'),{kind:'prompt',query:'전체 체험',label:'조건 초기화'}],state);
      const descriptions = selected.map(p=>`• ${p.title}: ${p.area}, ${p.duration}분, 1인 ${p.price.toLocaleString('ko-KR')}원 (기획 기준)`).join('\n');
      const actions = selected.map(programAction);
      if (selected.length>=2) actions.push({kind:'compare',ids:selected.map(p=>p.id),label:`이 ${selected.length}개 체험 비교하기`});
      actions.push(routeAction('experiences','체험 목록에서 보기',{programFilter:constraints.category || '전체',sort:cheapest?'price':'recommended'}));
      return result(`${matches(q,/비교/)?'다음 체험을 시간·장소·비용별로 비교할 수 있어요.':'조건에 맞는 기획 체험을 찾았어요.'}\n${descriptions}\n${DEMO_NOTICE}`,actions,state);
    }

    if (matches(q,/예술가|아티스트|누구|작가|장인소개/) && !namedFilms.length && !asksFilms) return result(
      '‘예술가의 세계’에서 미등록 예술가·미등록 예술가과 미등록 예술가·미등록 예술가의 공개 영상을 만나볼 수 있어요.',
      [routeAction('artists'),...films.map(f=>({...filmAction(f),label:`${f.artist} 영상`}))],{topic:'artist'});
    if (asksFilms || namedFilms.length || music || craft || matches(q,/추천/)) {
      let selected = films.filter(f=>(!craft || f.category==='손끝의 기록') && (!music || f.category==='부산의 소리'));
      if (namedFilms.length) selected = selected.filter(f=>namedFilms.some(n=>n.id===f.id));
      if (matches(q,/asmr/)) selected = selected.filter(f=>f.type.includes('ASMR'));
      if (matches(q,/다큐/)) selected = selected.filter(f=>f.type==='DOCUMENTARY');
      if (relates && priorProgramIds.length && !namedFilms.length) selected = selected.filter(f=>priorProgramIds.some(id=>programs.find(p=>p.id===id)?.film===f.id));
      if (matches(q,/vlog|브이로그/)) selected = [];
      if (!selected.length) return result('현재 등록된 영상 중 해당 조건에 맞는 영상이 없어요. 다른 분류를 선택하거나 전체 영상을 확인해주세요.',[routeAction('films','전체 영상 보기')],{topic:'film',filmIds:[]});
      const actions = selected.map(filmAction);
      actions.push(routeAction('films','영상 목록에서 보기',{filmFilter:craft?'손끝의 기록':music?'부산의 소리':'전체'}));
      if (selected.length===1) actions.push({kind:'prompt',query:'이 영상 관련 체험',label:'이 영상과 관련된 시연 체험',context:{topic:'film',filmIds:[selected[0].id]}});
      return result(`${selected.length}편의 공개 영상을 찾았어요.\n${selected.map(f=>`• ${f.title} — ${f.artist} (${f.duration})`).join('\n')}\n버튼을 누르면 사이트 안의 영상 재생 화면으로 이동합니다.`,actions,{topic:'film',filmIds:selected.map(f=>f.id)});
    }
    return result('이 요청에 대한 안내를 찾지 못했어요. 영상·예술가·체험·저장한 영상·시연 신청 중 원하는 항목을 선택하거나, “목조각 영상”처럼 구체적으로 입력해주세요.',
      [...menuActions(),{kind:'search',query:raw,label:'사이트 검색에서 찾아보기'}],previous);
  }
  return {start,reply};
}
