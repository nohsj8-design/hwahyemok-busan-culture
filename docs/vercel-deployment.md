# Vercel 배포

운영 주소: https://hwahyemok-busan-culture.vercel.app
저장소: nohsj8-design/hwahyemok-busan-culture

정적 HTML/JavaScript 사이트입니다. vercel.json의 빌드 명령은 npm run check, 출력 디렉터리는 dist입니다. 의존성 설치와 환경변수는 필요하지 않습니다. server.mjs는 로컬 확인용입니다.

페이지별 HTML에 본문과 메타데이터를 미리 생성합니다. SPA rewrite는 사용하지 않습니다. 이전 주소의 영구 리다이렉트는 vercel.json에서 관리합니다.

## 이번 브랜치

deploy/seomyeon-3d에서 새 광장과 사이트 문구를 준비합니다. Preview 배포와 실제 응답 검증은 아직 진행하지 않았습니다. main 병합은 사용자 확인 후 별도로 진행합니다.

## 캐시

- /worlds/seomyeon/assets/(.*): Cache-Control: public, max-age=604800
- 나머지 경로: Cache-Control: public, max-age=0, must-revalidate

공통 보안 헤더와 캐시 규칙을 분리하고, 일반 캐시 규칙에서 광장 assets 경로를 제외해 중복 적용을 피합니다. JS·CSS는 기존 콘텐츠 해시를 유지합니다. 고정 주소의 자산을 교체하면 이전 파일이 최대 7일 남을 수 있으므로 변경 시 파일명도 바꾸거나 캐시를 무효화해야 합니다.

설정 기준: https://vercel.com/docs/project-configuration/vercel-json
Preview에서 자산 Content-Type, Cache-Control, 콘솔 오류와 404를 확인합니다. 운영 배포 상태와 이번 브랜치 배포 여부를 구분합니다.
