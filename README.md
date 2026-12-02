# 화혜목 · 누구나 예술가가 되는 부산

화혜목은 부산의 창작자와 작품을 발견하고, 부산의 거리로 들어가 직접 창작을 체험하는 교육용 웹 프로젝트입니다. 서면광장, 광안리, 해운대, 부산역을 모티브로 한 네 개의 1인용 3D 맵을 구현했습니다.

**[배포 사이트 열기](https://hwahyemok-busan-culture.vercel.app/)**

맵 바로 입장 · [서면광장](https://hwahyemok-busan-culture.vercel.app/worlds/busan/index.html?map=seomyeon) · [광안리](https://hwahyemok-busan-culture.vercel.app/worlds/busan/index.html?map=gwangalli) · [해운대 구남로](https://hwahyemok-busan-culture.vercel.app/worlds/busan/index.html?map=gunamro) · [부산역](https://hwahyemok-busan-culture.vercel.app/worlds/busan/index.html?map=busanstation)

## 처음 방문한다면

1. **게시판에서 작품 보기** — 홈에서 ‘새 글’과 ‘인기글’을 전환한 뒤 작품 제목을 눌러 상세 화면을 엽니다. 활동 등급과 인기 순위는 시연용입니다. [게시판](https://hwahyemok-busan-culture.vercel.app/?view=board)
2. **부산의 네 장소 둘러보기** — 홈에서 ‘다음 맵’으로 장소를 고른 뒤 ‘입장하기’를 누릅니다. 서면광장은 ‘서면’ 카드에서, 해운대는 ‘구남로’ 카드에서 입장할 수 있습니다. [부산메타버스](https://hwahyemok-busan-culture.vercel.app/?view=plaza)
3. **서면에서 3D 체험하기** — 서면 카드를 열고 로딩이 끝나면 광장에 입장합니다. 부산탑 주변을 걸으며 연주와 그림 남기기를 체험할 수 있습니다. 광장에 남긴 작품은 사용한 브라우저에 저장됩니다.
4. **부산 문화소식 확인하기** — 홈 하단 ‘문화가 있는 날’에서 부산광역시 공공데이터 API로 조회한 일정을 최대 4건까지 표시합니다. 조회된 일정이 없으면 ‘다음 문화소식을 기다리고 있어요’가 표시됩니다. [공공데이터 출처](https://www.data.go.kr/data/15063759/openapi.do)

상단 메뉴의 ‘이번 주 픽’과 ‘이달의 공연’은 서비스 이용 흐름을 보여 주는 가상 콘텐츠입니다.

## 로컬에서 배포 화면 실행하기

Node.js 20 이상과 Python 3을 사용합니다. 저장소 루트에서 다음 명령을 실행합니다.

```sh
npm run build
python -m http.server 4173 --bind 127.0.0.1 --directory release-dist
```

브라우저에서 [로컬 홈페이지](http://127.0.0.1:4173/)를 엽니다. Windows에서 Python 실행기가 설치되어 있다면 두 번째 명령의 `python` 대신 `py -3`을 사용할 수 있습니다. 정적 서버에서는 Vercel의 서버 측 API가 필요한 기능이 제한될 수 있습니다.

## 구현 위치와 검사

| 경로 또는 명령 | 확인할 내용 |
|---|---|
| `dist/worlds/busan/` | 부산 월드의 3D 장면, 동작, 에셋 |
| `scripts/menu-mockup/` | 배포용 메뉴와 화면 소스 |
| `scripts/build-menu-mockup.mjs` | 배포 파일을 구성하는 빌드 스크립트 |
| `release-dist/` | 빌드 후 생성되는 Vercel 배포 디렉터리 |
| `npm run check` | 페이지 생성, JavaScript 문법, 구조화 데이터, 회귀 테스트 |

## 출처

서면 광장은 부산탑(원작 박칠성, 1963)을 모티프로 재창작한 가상 공간이며, 주변 건물과 등장인물은 창작입니다.

| 자료 | 제공 | 라이선스 |
|---|---|---|
| 악기 소리 FluidR3_GM (MIDI.js Soundfonts 변환본) | Benjamin Gleitzman | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) · [원본](https://github.com/gleitz/midi-js-soundfonts) |
| 가로수 3D 모델 Jacaranda Tree | Rico Cilliers, [Poly Haven](https://polyhaven.com/a/jacaranda_tree) | CC0 |
| three.js r160 | three.js authors | MIT |
| 글꼴 Pretendard · Jua · Noto Sans KR | 길형진 · Woowahan Brothers · Google | SIL OFL 1.1 |
| 역사 설명 | 부산역사문화대전 「서면 로터리 부산탑」 | 요약 |

그 밖의 3D 모델과 이미지는 생성형 AI 도구로 만든 뒤 다듬은 것입니다.
