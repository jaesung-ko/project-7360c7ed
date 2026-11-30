# 리서치

## 리서치 결과

### 1. 레퍼런스 분석 (기능만 참고, 코드와 리소스는 복사하지 않음)
**근거: 레퍼런스 페이지 직접 확인**
- 이름 입력란에 쉼표로 구분해 입력합니다. `이름*N` 표기로 같은 이름을 N개 만들 수 있습니다.
- 당첨 방식을 First(첫 번째), Last(마지막), Multiple(여러 명) 중에서 고릅니다. 이번 게임은 **Last(꼴찌=패자)** 에 해당합니다.
- Shuffle과 Start 버튼, 맵 선택, 해상도 선택(Default, High, Ultra), 녹화 기능이 있습니다.
- 속도와 시드 설정은 페이지에서 확인하지 못했습니다.

**근거: lazygyu/roulette 저장소 변경 이력 요약(2차 출처)**
- 물리 엔진은 Box2D 계열(Planck.js, Box2D-WASM)이고, 정적 사이트로 GitHub Pages에 배포합니다.
- 구슬이 끼었을 때 쓰는 장치가 두 가지 있습니다. 1초 넘게 멈춘 구슬은 무작위로 밀어 줍니다. 흔들기(shake) 기능도 있습니다.
- 그 밖에 배속 조절, 이름의 localStorage 자동 저장, 미니맵, 많은 구슬일 때의 성능 개선이 있습니다. 생존 구슬이 하나만 남으면 게임을 일찍 끝내는 처리도 있습니다.

### 2. 물리 구현 방식 제안 (추정 포함)
| 방식 | 장점 | 단점 |
|---|---|---|
| matter.js 등 CDN 라이브러리 | 구현이 빠르고 충돌이 안정적입니다. | 외부 의존성이 생기고, 같은 시드로 같은 결과를 보장하기 어렵습니다. |
| 직접 구현(원과 핀 충돌, 고정 타임스텝) | 의존성이 없고, 시드 기반 난수로 재현할 수 있습니다. | 구슬끼리 충돌과 벽 처리를 직접 짜야 합니다. |

권장은 **직접 구현**입니다. 핀과 벽이 고정이고 구슬은 원이라서 충돌 처리가 단순합니다. 내기용이라 결과를 재현하고 검증할 수 있는 것도 장점입니다. 이 권장은 제 추정입니다.

레퍼런스를 따라 넣을 만한 기능은 다음과 같습니다.
- 정지 구슬 자동 넛지: 1초 넘게 멈추면 무작위로 밀어 줍니다.
- `이름*N` 입력 표기
- localStorage 이름 저장
- 배속 조절

### 3. GitHub Pages 배포 조건
**출처: GitHub 공식 문서**
- 무료 플랜은 **public 저장소에서만** Pages를 쓸 수 있습니다.
- 게시 방식은 두 가지입니다. 브랜치(루트 또는 `/docs`)에서 게시하거나, GitHub Actions 워크플로로 게시합니다.
- 진입 파일 `index.html`은 게시 폴더의 최상위에 있어야 합니다.
- 브랜치 방식은 기본으로 Jekyll을 거칩니다. 루트에 `.nojekyll`을 두면 건너뜁니다.
- ES 모듈은 상대 경로로 쓰면 정적 호스팅에서 동작합니다. 사이트 크기 한도는 1GB입니다.

### 4. 프로젝트 폴더 확인
- 현재 폴더에는 `README.md`, `doc/00-plan.md`, `doc/error.log`만 있고 커밋은 아직 없습니다. 기본 브랜치는 현재 `master`인데, git 상태 정보에는 main이 주 브랜치로 적혀 있습니다. 브랜치명은 배포 전에 정리해야 합니다.
- 이번 조사는 파일을 수정하지 않았습니다. 이 도구 구성에는 파일 쓰기가 없어서입니다.

### 5. 다음 담당자에게 넘기는 사항
- 저장소가 public이 되므로 이름이나 키 같은 비밀 값은 커밋하지 말아야 합니다.
- 규칙 "마지막에 들어온 사람이 패자"는 마지막 도착 구슬이 패자라는 뜻으로 해석했습니다. 계획과 같은 해석입니다.
- 동시 도착은 y좌표나 도착 시각의 틱 단위로 판정하는 규칙이 필요합니다.

Sources:
- [레퍼런스 페이지](https://lazygyu.github.io/roulette/)
- [lazygyu/roulette](https://github.com/lazygyu/roulette/)
- [DeepWiki lazygyu/roulette](https://deepwiki.com/lazygyu/roulette)
- [GitHub Docs: Pages 게시 소스 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [GitHub Docs: Pages 사이트 만들기](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

[보고]
한 일: 레퍼런스 기능, 물리 구현 방식, GitHub Pages 배포 조건 조사
결과: 직접 구현 권장(시드 재현). 정지 구슬 넛지, 이름*N 입력 참고. Pages 무료는 public 저장소만 가능
문제: 승인 필요: public 저장소 생성과 push 시점. 브랜치명(master와 main) 정리 필요
참고: 파일 쓰기 도구가 없어 조사 문서는 저장하지 않았습니다.
