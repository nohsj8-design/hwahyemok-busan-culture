# 화혜목

부산의 무형유산 장인과 인디 작가를 세 개의 공간에서 만나는 디지털 체험 사이트입니다.
교육 프로젝트로 만든 비상업 사이트입니다.

- 사이트: https://hwahyemok-busan-culture.vercel.app
- **서면 광장**: 부산탑을 모티프로 재창작한 3D 광장입니다. 걷고, 연주하고, 그림을 남길 수 있습니다.
- **목공방 · 화혜 공방**: 준비 중

## 실행

Node.js 20 이상이 필요하며, 설치할 의존성은 없습니다.

```bash
node server.mjs
```

브라우저에서 http://127.0.0.1:4173/main.html 을 엽니다.

## 검사

```bash
npm run check
```

페이지 생성, JavaScript 문법, 구조화 데이터, 회귀 테스트를 실행합니다. Vercel 배포 때도 같은 명령이 실행됩니다.

## 구조

| 경로 | 내용 |
|---|---|
| `dist/` | 배포되는 정적 사이트 |
| `dist/worlds/seomyeon/` | 서면 광장 3D (three.js r160, 빌드 없음) |
| `scripts/` | 페이지 생성, 버전 해시, 테스트 |
| `server.mjs` | 로컬 서버 |

## 데이터

회원가입과 서버 저장이 없습니다. 광장 기록은 방문자의 브라우저에만 저장됩니다.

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
