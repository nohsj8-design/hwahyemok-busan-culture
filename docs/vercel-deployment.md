# Vercel 배포 준비

GitHub 저장소를 Vercel에서 Import하고 Root Directory는 저장소 루트로 둡니다. Framework Preset은 Other, Output Directory는 dist입니다. vercel.json이 검사 명령과 출력 디렉터리를 지정합니다. 외부 npm 의존성이나 환경변수는 필요하지 않습니다.

현재는 정적 HTML/JS 사이트로, 해시 메뉴를 사용하므로 SPA rewrite가 필요하지 않습니다. server.mjs는 로컬 미리보기용이며 Vercel에서 서버로 실행하지 않습니다.

배포 전 확인 사항:

- 새 운영 도메인이 확정되면 dist/index.html의 JSON-LD URL/@id, og:image와 scripts/validate-structured-data.mjs의 origin을 함께 변경합니다. 현재는 기존 Sites 주소가 유지되어 있습니다.
- Vercel 접근 보호는 별도로 설정해야 합니다. 기존 Sites의 ChatGPT 로그인 제한은 Vercel로 이전되지 않습니다.
- 체험 프로그램은 시연이며, 신청·저장 데이터는 브라우저 로컬 저장소에만 기록됩니다.
- .openai/hosting.json은 기존 Sites용 설정으로 Vercel 설정과 별개입니다.

검사: npm run check 또는 Node로 각 scripts 검사를 직접 실행합니다.

이 문서는 배포 준비 안내이며 Vercel 프로젝트 생성이나 실제 배포는 아직 수행하지 않았습니다.
