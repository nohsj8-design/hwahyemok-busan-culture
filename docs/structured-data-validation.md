# 구조화 데이터 검증

각 페이지의 초기 head에 JSON-LD 한 블록을 포함합니다. WebSite와 CollectionPage를 @graph로 연결하며 사이트명, 운영 URL, 언어와 디지털 체험 설명을 제공합니다.

운영 URL은 https://hwahyemok-busan-culture.vercel.app/ 입니다. scripts/generate-pages.mjs가 페이지별 URL·@id·제목을 생성합니다. 본문은 HTML에 미리 포함하고, 클라이언트가 JSON-LD를 추가하거나 교체하지 않습니다.

## 로컬 검사

node scripts/validate-structured-data.mjs

JSON 구문, 고유 ID, HTTPS URL, 그래프 참조, 한국어 설명, 허용 타입과 금지 속성, 메타데이터와 중복 마크업을 검사합니다. 페이지별 URL은 scripts/pages.test.mjs에서도 확인합니다.

현재 타입은 WebSite와 CollectionPage입니다. Event·Offer 등 행사나 거래 데이터는 게시하지 않습니다.

## 검증 범위

이 검사는 저장소 파일에 대한 로컬 검사입니다. 현재 변경본의 외부 Schema.org Validator, Googlebot 접근, Search Console 색인 및 리치 결과 검증을 완료했다는 뜻은 아닙니다.
