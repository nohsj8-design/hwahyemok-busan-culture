# 화혜목

부산 로컬 디지털 문화 체험 프로토타입. 2026-11-16 개선안의 메뉴·공간 카드·재질·로고를 기존 정적 사이트에 반영했습니다. 첫 맵은 Claude Code 제작본을 통합한 1인용 3D 광장입니다.

## 화면과 동작

- MAIN: 동등한 세 월드 카드, 예술가 공란 및 분야 필터, 잠긴 배지 안내. 모바일은 월드 카드를 가로로 탐색합니다.
- 메뉴: MAIN / 공간(서면 광장·목공방·화혜 공방) / 예술가 / 화혜목 이야기. 모바일 독은 MAIN·공간·예술가·이야기입니다.
- 서면: `map.html` → 실제 렌더링 위의 입장 연출 → 캐릭터 설정 → 걷기·연주·그리기. 전체 화면 주소는 `/worlds/seomyeon/index.html`입니다. 역사적으로 정확한 복원이 아닌 1인용 창작 공간입니다.
- 목공방·화혜 공방은 가제이며 준비 중입니다. 각 카드의 미리보기에서 공간 콘셉트와 연결될 장인 자리를 확인합니다.
- 예술가 소개는 `/heritage.html`로 통합했습니다. `/indie.html` 또는 `#indie`로 열면 인디 필터가 선택됩니다. 실존 인물의 이름·얼굴을 추가하지 않습니다.
- 모음집: 사이트 배지는 아직 미획득입니다. 3D 광장 작품집은 별도로 운영하며 캐릭터·활동명(선택)·연주·그림·포스터·소원·설정을 localStorage에 저장합니다. 서버 저장·멀티플레이·채팅은 없습니다.
- 검색 및 규칙 기반 탐색 도우미, 이용·개인정보·콘텐츠 안내, 사용자 동작에 따른 광장 기록 삭제.
- 이름·연락처·예약·결제·기관 제휴·가짜 접속자 수를 추가하지 않았습니다.

## 로컬 실행·검증

Node.js 20 이상. 의존성 설치 없이 `node server.mjs`로 실행하고 http://127.0.0.1:4173/main.html 을 엽니다.

`npm run check`로 HTML 생성, JavaScript 구문, JSON-LD 및 회귀 검사를 실행합니다. npm 없이도 package.json에 나열된 Node 명령을 직접 실행할 수 있습니다.

공통 HTML은 `dist/index.html`, 각 화면의 신뢰된 정적 템플릿은 `dist/experience-views.js`, 메뉴·예술가 필터·검색 동작은 `dist/app.js`, 기타 화면 동작은 `dist/experience.js`입니다. 생성기 `scripts/generate-pages.mjs`가 MAIN과 개별 페이지의 URL·JSON-LD를 만듭니다. `dist/experience.css` 다음에 `dist/assets/redesign/css/hwm-tokens.css`와 `hwm-components.css`를 로드합니다. 기존 에셋 `dist/assets/design/`와 새 에셋 `dist/assets/redesign/`를 함께 사용합니다.

`/programs.html`, `/story.html`, `/artists.html`은 MAIN으로 이동합니다. Vercel의 영구 리다이렉트와 로컬 서버의 301을 설정했습니다. 이번 개선에서 `dist/worlds/seomyeon/` 및 맵 iframe 동작은 변경하지 않았습니다.

JSON-LD는 WebSite와 CollectionPage만 사용하며 Event·Offer·예약·가격·시연 일정을 게시하지 않습니다. 현재 검사는 로컬 회귀 검사이며 검색엔진의 리치 결과 인증은 아닙니다.

외부 글꼴(CDN)·Vercel 접속 처리는 브라우저 내 대화·기록과 구분하여 안내합니다. 확인되지 않은 운영자 정보는 기재하지 않았습니다. 향후 콘텐츠 공개·API·분석 도구 추가 시 권리와 개인정보 안내를 다시 확인해야 합니다.

사용자가 별도로 추가한 `dist/seomyeon.html`, `dist/seomyeon/`은 이번 구현에서 수정하거나 자동 연결하지 않았습니다.

## 첫 맵 배포

원본 폴더에서 index.html, css/, js/만 dist/worlds/seomyeon/에 통합했습니다. 실행용 BAT·PS1·작업 문서는 배포하지 않습니다. 공개본 디버그 전역을 제거했고 js/boot.js가 CDN·WebGL 실패 시 복귀 안내를 제공합니다. scripts/version-world.mjs는 모든 로컬 JS 모듈과 CSS 주소에 콘텐츠 해시를 붙입니다. Vercel은 재검증 캐시 헤더를 사용합니다. 기존 다른 서면 파일은 덮어쓰지 않았고 이번 커밋에도 포함하지 않습니다.

외부 리소스는 unpkg.com(Three.js r160), cdn.jsdelivr.net(FluidR3_GM 샘플·사이트 글꼴), fonts.googleapis.com·fonts.gstatic.com입니다. 비밀키·실제 행사 API·GA4는 연결하지 않았습니다. FluidR3_GM은 MIDI.js Soundfonts 저장소의 CC BY 3.0 안내를 확인했고 도움말과 사이트 출처 안내에 원본 및 라이선스 링크를 유지합니다. 부산탑 원작의 재현 권리 확보 여부는 확인하지 못했으며 정확한 복원·권리 확인 완료를 주장하지 않습니다.
