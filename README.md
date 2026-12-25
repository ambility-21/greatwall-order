# 만리장성 테이블 QR 주문

손님이 테이블 QR로 주문하고, 카운터에서 접수·조리·계산을 관리하는 Firebase 웹앱입니다.

- `https://greatwall-cb621.web.app/#table-3` : 3번 테이블 손님 화면 (입장번호 입력 후 메뉴판 공개)
- `https://greatwall-cb621.web.app/#counter` : 카운터 (등록된 구글 계정만)

## 파일
- `public/menu.js` : 메뉴판과 가격. 메뉴를 바꿀 때는 이 파일만 고칩니다
- `public/app.js` : 손님 화면과 카운터 화면
- `firestore.rules` : 보안 규칙. `staffEmails()`에 카운터 계정을 적습니다
- `.github/workflows/deploy.yml` : main에 올리면 자동으로 Firebase에 배포

## 자동 배포 준비 (한 번만)
1. Firebase 콘솔 → 프로젝트 설정 → 서비스 계정 → 새 비공개 키 생성 (JSON 파일)
2. GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret
   - 이름: `FIREBASE_SERVICE_ACCOUNT`, 값: JSON 파일 내용 전체

## 보안 규칙 시험
```
npm i -D firebase-tools@13 @firebase/rules-unit-testing@3
npx firebase emulators:exec --only firestore --project demo-gw "node tests/rules.test.mjs"
```
