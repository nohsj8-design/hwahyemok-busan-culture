# 화혜목 구조화 데이터 검증

검증일: 2026-11-09 (Asia/Seoul)

## 구현과 범위

- `dist/index.html`의 초기 `<head>`에 JSON-LD 한 블록을 포함합니다.
- `WebSite`와 `CollectionPage`를 `@graph`로 연결하며, 실제 사이트명·배포 URL·언어와 시연용이라는 설명을 제공합니다.
- `#home`, `#films`, `#artists`, `#experiences`, `#about`은 한 HTML 문서의 화면 전환입니다. 별도 검색 페이지로 선언하거나 해시 전환 시 JSON-LD를 중복 삽입하지 않습니다.
- 행사·거래·예약 엔터티를 만들지 않습니다. 시연 프로그램의 이름·날짜·장소·가격·주최자·출연자·참가 가능 여부도 구조화 데이터에서 제외했습니다.

## 확인한 결과

1. `node --check dist/app.js`: 통과.
2. `node scripts/validate-structured-data.mjs`: 통과. JSON 구문, 중복 ID, HTTPS URL, 그래프 참조, 한국어 및 시연 설명, 타입 허용 목록과 금지 속성, 프로그램 이름·날짜 제외를 검사했습니다. 별도 마이크로데이터와 클라이언트 JSON-LD 주입도 없음을 검사했습니다.
3. [Schema.org Validator](https://validator.schema.org/): 배포 대상과 동일한 JSON-LD 데이터를 코드 스니펫 모드에 입력했습니다. `CollectionPage`와 그 `isPartOf`로 연결된 `WebSite`가 인식되었고, 결과는 **오류 0개, 경고 0개**였습니다.

## 검증의 한계

현재 사이트는 비공개 로그인 접근을 유지합니다. 공개 URL로 Googlebot이 사이트 본문을 가져오는 검증이나 Search Console 색인 확인은 수행하지 않았습니다. Schema.org 어휘 검증 통과가 Google 리치 결과 표시를 보장하지는 않습니다. 행사 리치 결과를 위한 마크업은 의도적으로 제공하지 않습니다.

시연 프로그램을 실제 행사로 전환할 때는 확정된 주최자·일정·장소와 공개 행사 상세 페이지를 먼저 준비하고, 현재 타입 허용 목록 및 회귀 검사를 별도 검토해야 합니다. 시연 프로그램에 `EventCancelled`를 붙이는 방식으로 실제 행사인 것처럼 표현하면 안 됩니다.

## 기준 문서

- [Schema.org WebSite](https://schema.org/WebSite)
- [Schema.org CollectionPage](https://schema.org/CollectionPage)
- [Google 구조화 데이터 일반 지침](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)
- [Google 행사 구조화 데이터 지침](https://developers.google.com/search/docs/appearance/structured-data/event)
