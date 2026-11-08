# 화혜목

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
