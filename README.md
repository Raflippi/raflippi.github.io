# Raflippi

프로젝트·드로잉·작품과 날짜별 글을 한곳에 남기는 GitHub Pages 사이트입니다. Jekyll로 만들어졌으며, GitHub Actions 없이 GitHub Pages의 기본 빌드를 사용합니다.

사이트 이름은 `_config.yml`의 `title` 값입니다. 지금은 `Raflippi`입니다.

이 저장소와 사이트는 공개됩니다. 공개해도 되는 내용만 올려 주세요.

## 새 글 쓰기

1. `_posts` 폴더에 파일을 만듭니다.
2. 파일 이름은 반드시 아래 형식입니다.

   `YYYY-MM-DD-제목.md`

   예: `2026-11-28-첫-기록.md`

3. 파일 맨 위에 머리말(front matter)을 적습니다.

```yaml
---
title: 글 제목
date: 2026-11-28
tags:
  - 메모
---
```

4. 머리말 아래에 본문을 마크다운으로 적습니다.
5. `example: true`는 예시 글에만 씁니다. 실제 글에서는 이 줄을 빼 주세요.

## 작업 올리기

프로젝트, 드로잉, 작품은 `_works` 폴더에 둡니다. 파일 이름은 자유롭게 지어도 됩니다.

```yaml
---
title: 작업 제목
date: 2026-11-28
kind: 프로젝트
---
```

- `date`는 `YYYY-MM-DD` 형식입니다. 기록 페이지에서 최신 작업이 위에 오도록 이 날짜로 정렬합니다.
- `kind`는 `프로젝트`, `드로잉`, `작품` 중 하나입니다.
- 예시 자료에만 `example: true`를 넣습니다.

올리면 기록 페이지에 자동으로 나타나고, 종류별로도 모아 볼 수 있습니다.

### 스크롤로 쌓이는 스케치 순서

`_works/낙서가-건축이-되다.md`가 예입니다. 머리말에 `sequence`를 넣으면 그 기록은 스크롤 순서 화면이 됩니다.

```yaml
sequence:
  dir: /assets/img/sketch   # 01.webp, 02.webp ... 순서대로 번호를 붙인 이미지 폴더
  count: 19                 # 장 수
  alt: 이미지 전체를 설명하는 한 문장
```

이미지는 가로 1400px 정도의 webp를 권장합니다. 장 수는 같은 비율이면 자유입니다. `featured: true`를 넣은 가장 최근 기록은 홈 현관에도 한 줄로 나옵니다.

## 사이트 주소 설정

`_config.yml`에서 아래 두 값을 고칩니다.

- `url`: `https://<아이디>.github.io`
- `baseurl`: 사용자 사이트(`<아이디>.github.io` 저장소)라면 비워 둡니다. 프로젝트 사이트라면 `/저장소이름`을 적습니다.

## 게시하는 방법

공식 문서 기준입니다. [Quickstart](https://docs.github.com/en/pages/quickstart), [사이트 만들기](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site), [게시 원본 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

1. [GitHub](https://github.com) 계정을 만듭니다. 아직 없으시면 이 단계에서 회원가입만 하시면 됩니다.
2. 오른쪽 위 **New repository**로 저장소를 만듭니다. 이름은 반드시 `<아이디>.github.io`입니다. 아이디에 대문자가 있으면 소문자로 씁니다. 예: 아이디가 `Octocat`이면 `octocat.github.io`.
3. GitHub Free에서는 저장소를 **Public(공개)** 으로 두어야 Pages를 쓸 수 있습니다. Add a README를 켠 뒤 Create repository를 누릅니다.
4. Cursor에서 이 저장소를 연 다음, 이 폴더 안의 파일(사이트 소스)을 저장소 루트에 두고 해당 브랜치에 push합니다. `_config.yml`이 저장소 맨 위에 있어야 합니다. Pages는 푸시한 뒤 Jekyll로 빌드해 게시합니다. PHP·Ruby·Python 같은 서버 언어는 지원하지 않습니다.
5. 저장소 **Settings** → 사이드바 **Pages**(Code, planning, and automation 구간)로 갑니다.
6. Build and deployment의 Source에서 **Deploy from a branch**를 고르고, Branch에서 게시할 브랜치(보통 `main`)를 고릅니다. 폴더는 저장소 루트(`/`)를 고릅니다. **Save**를 누릅니다.
7. `https://<아이디>.github.io`에 접속해 확인합니다. 푸시 후 반영까지 **최대 10분** 걸릴 수 있습니다. Settings > Pages의 Visit site로도 열 수 있습니다. 한 시간이 지나도 안 보이면 빌드 오류를 확인합니다.
8. 계정마다 사용자(또는 조직) 사이트는 **하나**입니다. 이후 수정은 Cursor에서 고친 뒤 같은 브랜치에 다시 push하면 됩니다.

공개 저장소이므로 비밀번호 같은 개인 정보는 넣지 마세요.

## 로컬에서 미리 보기

컴퓨터에 Ruby가 있으면 이 폴더에서 아래를 실행합니다.

```bash
bundle install
bundle exec jekyll serve
```

브라우저에서 `http://127.0.0.1:4000`을 엽니다.

## 구성원

사무소 페이지의 구성원은 `_data/people.yml`에 적습니다. 맨 위 칸의 `name`은 필수이고, `role`과 `bio`는 없어도 됩니다. 소개를 비워 두면 자리만 남습니다. 아래 이름은 `members`에 적습니다.


## 코르크판

`/코르크판/`은 좌우로 긴 코르크판입니다. 커서를 화면 왼쪽이나 오른쪽 가장자리 쪽에 두면 그쪽으로 천천히 움직이고, 가장자리에 가까울수록 조금 빨라집니다. 휠, 트랙패드, 빈 곳 드래그, 손가락으로 밀기, 좌우 방향키로도 옮길 수 있습니다. 사진을 누르면 크게 보입니다.

판에 처음 걸린 사진과 선은 `_data/corkboard.json`에 적혀 있습니다. 판 길이는 이 파일의 `length` 값입니다.

### 편집하기

주소 끝에 `?edit`를 붙이면 편집 도구가 나옵니다. 예: `/코르크판/?edit`

- 사진 추가: 파일을 고르거나, 사진을 판 위로 끌어다 놓습니다. 여러 장을 한 번에 넣을 수 있습니다. 추가한 사진은 크기를 줄여 다시 저장하므로 사진에 들어 있던 위치 정보는 남지 않습니다.
- 사진 옮기기: 사진을 끌어서 옮깁니다. 가장자리로 끌면 판도 함께 움직입니다.
- 사진을 누르면 크기, 기울기, 짧은 글을 고치거나 사진을 지울 수 있습니다.
- 선 잇기: `선 잇기`를 누른 뒤 핀 두 개를 차례로 누릅니다. 멀리 있는 핀은 판을 옮겨서 찾습니다.
- 선 고치기: 선을 누른 뒤 선 색을 바꾸거나 `선 지우기`를 누릅니다.
- `판 길이 늘리기`, `되돌리기`, `다시 하기`도 있습니다.

편집한 내용은 그 브라우저에만 저장됩니다. 새로고침해도 남지만, 공개된 판은 바뀌지 않습니다.

### 편집한 판을 공개하기

1. 편집 화면에서 `파일로 저장`을 누릅니다. 사진까지 담긴 파일 하나가 내려받아집니다.
2. 저장소 맨 위 폴더에서 아래를 실행합니다.

```bash
python3 tools/corkboard_unpack.py 코르크판-20261225.json
```

파일 이름은 내려받은 이름으로 바꿉니다. 이 명령은 `_data/corkboard.json`을 새 내용으로 바꾸고, 파일 안에 담긴 사진을 `assets/img/corkboard/photos/`에 풉니다. 형식이 맞지 않거나 경로가 올바르지 않으면 아무것도 바꾸지 않습니다.

3. 쓰기 전에 확인만 하려면 `--check`를 붙입니다.

```bash
python3 tools/corkboard_unpack.py 코르크판-20261225.json --check
```

4. 로컬에서 확인한 뒤 바뀐 파일을 저장소에 올립니다.

저장해 둔 파일은 편집 화면의 `불러오기`로 다시 열 수 있습니다.
