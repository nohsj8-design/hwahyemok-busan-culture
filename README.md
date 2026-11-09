# 화혜목

현재 메뉴는 MAIN(main.html), 무형유산 예술가(heritage.html), 인디 예술가(indie.html), 프로그램 참여(programs.html), 화혜목 이야기(about.html)의 개별 HTML로 연결됩니다. 루트 index.html과 MAIN은 같은 홈 화면이며, 홈에는 신청·프로그램 카드를 두지 않습니다. 영상은 AI 가상영상 제작 전까지 공란으로 유지합니다. `node scripts/generate-pages.mjs`가 공통 HTML에서 각 파일과 개별 메타데이터를 생성합니다.

> 2026-11-09 현재: 기능 시연 전용 프로토타입입니다. 외부 영상·썸네일·실존 예술가 소개와 기존 사진 자산은 현재 배포 소스에서 제거했습니다. 영상·예술가 메뉴는 공란 안내를 표시합니다. 체험은 실제 제휴·행사가 없는 가상 예시이며, 별명 입력은 선택입니다. 아래 과거 제작 기록의 영상 설명은 현재 공개 콘텐츠 상태를 의미하지 않습니다.

현재 개인정보 안내는 브라우저 로컬 저장, 대화 메모리, Vercel 접속 처리 및 외부 글꼴 연결을 구분합니다. 확인되지 않은 운영자·연락처·보유기간·해외 처리 국가를 임의로 적지 않았으며 정식 법률 검토나 개인정보 처리방침 완성을 주장하지 않습니다. 콘텐츠를 다시 게시하기 전에 이용 권한과 소개 범위를 확인해야 합니다.

부산 무형유산 예술가와 인디 아티스트의 공개 영상을 큐레이션하고, 관련 오프라인 체험을 탐색·비교·시연 신청하는 반응형 컨셉 플랫폼입니다.

## 실행

Node.js 20 이상에서 `npm run dev` 실행 후 http://127.0.0.1:4173 을 엽니다. 외부 패키지 설치나 빌드가 필요하지 않습니다. 배포 파일은 `dist/`에 있습니다.

## 구현 범위

- 홈, 영상 아카이브, 예술가 소개, 체험 탐색, 브랜드 소개
- 출처를 검증한 YouTube 영상 4편의 임베드와 원본 링크
- 영상·프로그램 검색, 분류, 프로그램 정렬
- 영상 저장, 프로그램 최대 3개 비교
- 날짜·인원·별명·동의를 받는 시연 신청, 총액 계산, 신청 조회와 취소
- 키보드 접근 가능한 기본 dialog, 모바일 내비게이션, 반응형 레이아웃

체험명·일정·가격·장소·기업/공공 연계 유형은 서비스 기획 예시입니다. 실제 예약, 결제, 제휴 또는 예술가 출연은 연결되지 않았습니다. 시연 신청과 저장 영상은 브라우저 localStorage에만 저장합니다.

## 콘텐츠

영상과 썸네일 출처는 사이트 하단 ‘콘텐츠 출처’에서 확인할 수 있습니다. 메인 목조각 이미지는 내장 Imagegen 도구로 생성한 브랜드 콘셉트 이미지이며, 실존 예술가의 사진이 아닙니다.

생성 이미지: `dist/assets/woodcraft-hero.jpg` (웹용), `dist/assets/woodcraft-hero.png` (원본).

최종 이미지 프롬프트: A photorealistic editorial documentary photograph for a premium Korean cultural arts website hero. Wide 16:9, elderly Korean artisan's hands carving an unfinished wooden Buddhist sculpture at a weathered workbench. Hands and wood occupy the right 65%; dark left 35% for headline. Warm late-afternoon natural light, wood shavings, patina, film grain, intimate contemporary arts magazine aesthetic. No visible face, text, logos, borders or interface. Illustrative brand photography, not a specific real person.

실서비스 전환 시 확정된 운영기관·예술가·프로그램 정보, 신청 접수 서버, 잔여석 관리와 알림 연결이 필요합니다.

## JSON-LD 구조화 데이터

`dist/index.html`의 `<head>`에 `WebSite`와 `CollectionPage`를 하나의 `@graph`로 선언합니다. 한국어 사이트명, 실제 배포 URL, 언어, 웹사이트와 페이지의 관계를 설명하며, 두 설명 모두 컨셉·시연용이라는 사실을 명시합니다. JavaScript 실행 전에도 응답 HTML에 포함됩니다.

현재 메뉴는 해시 기반으로 전환하는 한 HTML 문서입니다. 해시별 화면을 별도로 색인되는 페이지라고 선언하지 않으며, 문서 전체를 설명하는 안정적인 그래프를 공유합니다. `Organization`, `LocalBusiness`, 검증되지 않은 `VideoObject` 상세정보, 화면에 없는 `BreadcrumbList`나 검색 URL도 추가하지 않습니다.

시연 프로그램에는 `Event` 및 하위 타입을 부여하지 않습니다. 프로그램 이름·날짜·가격·장소·주최자·출연자·잔여석·예약 액션·`Offer`를 JSON-LD에 내보내지 않습니다. 실제 행사 데이터가 없는 상태에서 `EventCancelled` 또는 `EventPostponed`로 표시하는 우회 방식도 사용하지 않습니다.

`npm run check:schema`는 JSON 파싱, 타입 허용 목록, HTTPS URL과 `@id` 참조, 필수 설명, 시연 프로그램 데이터 제외, 중복 마이크로데이터 및 런타임 JSON-LD 주입 부재를 검사합니다. `npm run check`는 앱 문법 검사도 실행합니다. 타입 허용 목록 확대는 실제 콘텐츠와 공식 지침을 확인한 뒤 별도로 검토해야 합니다.

외부 검증 시 [Schema.org Validator](https://validator.schema.org/)의 코드 스니펫 탭에 HTML을 붙여 넣을 수 있습니다. 사이트는 비공개 로그인 상태이므로 공개 URL 기반 Googlebot/Rich Results 검증은 사이트 본문에 접근하지 못할 수 있습니다. 이 기본 메타데이터만으로 Google 행사·영상 리치 결과가 활성화되는 것은 아닙니다.

참고: [Google 구조화 데이터 일반 지침](https://developers.google.com/search/docs/appearance/structured-data/sd-policies), [Google Event 지침](https://developers.google.com/search/docs/appearance/structured-data/event), [Schema.org CollectionPage](https://schema.org/CollectionPage).

2026-11-09 검증: 로컬 회귀 검사 통과, Schema.org Validator 코드 모드 오류 0개·경고 0개. 구체적인 범위와 한계는 [검증 기록](docs/structured-data-validation.md)에 정리했습니다. 이 환경에서는 npm 명령 없이 `node scripts/validate-structured-data.mjs`로도 재검증할 수 있습니다.

## 사이트 탐색 도우미

헤더의 ‘탐색 도우미’에서 메뉴 이동, 공개 영상·예술가 검색, 기획 체험의 예산·시간·지역 조건 탐색, 체험 비교, 저장 영상과 시연 신청 내역 안내를 사용할 수 있습니다. 버튼을 누르면 기존 사이트의 목록·영상 재생·체험 상세·비교·모음집 화면을 실제로 엽니다. ‘목조각 영상 → 이 영상 관련 체험’ 같은 후속 질문도 지원합니다. 신청·취소는 도우미가 대행하지 않고 해당 화면으로 안내합니다.

현재는 별도 시각 디자인을 적용하지 않은 기본 입력창·대화 기록·버튼입니다. 사이트에 등록된 콘텐츠와 한국어 키워드를 이용하는 규칙 기반 도우미이며, 범용 생성형 AI나 외부 API는 연결하지 않습니다. 임의 질문에 대해 사실을 만들어내지 않고 메뉴 선택 또는 사이트 검색으로 안내합니다. 대화는 페이지 메모리에만 유지하며 서버·브라우저 저장소에 기록하지 않고, 새로고침이나 ‘대화 초기화’로 지워집니다. 개인 연락처나 결제를 받지 않습니다.

- `dist/navigation-guide.mjs`: 실제 카탈로그를 입력받는 안내·조건 검색 로직
- `dist/chatbot.js`: 기본 대화창, 안전한 텍스트 출력과 사이트 동작 연결
- `dist/chatbot.css`: 대화창 스크롤·모바일 배치에 필요한 최소 레이아웃
- `node --test scripts/navigation-guide.test.mjs`: 실제 카탈로그를 사용하는 기능 검사

JSON-LD 구조와 시연 프로그램 제외 정책은 유지합니다.
