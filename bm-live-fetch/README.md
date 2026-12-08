# 배민 실시간 운영 현황 30분 자동 수집 (오라클 서버)

배민커넥트비즈 `실시간 운영 현황`(수락률·완료·진행중·취소·거절·시간 외·슬롯별 달성률)을
오라클 서버가 30분마다 읽어 DONWAY 배민 정산 > 실시간 현황(기사 앱 '실시간 현황' 탭)에 넣습니다.

- 배민 **비밀번호는 저장하지 않습니다.** PC에서 한 번 로그인(인증번호 포함)한 상태만 서버로 옮겨 씁니다.
- 배민이 로그인을 풀면 DONWAY 실시간 현황 카드에 빨간 "다시 로그인" 표시가 뜹니다 → `npm run login` 다시 실행.
- 같은 날 캡처로 직접 올리고 고친 값은 다음 자동 수집(30분 내)에 덮어써집니다.

## 처음 한 번 (대표님 PC, 윈도우)

1. DONWAY → 배민 정산 → 실시간 현황 → **자동 수집 연결 키 만들기** → 복사
2. PowerShell에서 저장소의 이 폴더로 이동 후:
   ```
   npm install
   npm run login
   ```
3. 연결 키 붙여넣기 → 오라클 서버 주소(`opc@서버IP`) 입력
4. 뜨는 크롬 창에서 배민 로그인(인증번호 포함). `실시간 운영 현황`이 보이면 자동으로 서버에 설치·30분 등록·시험 실행까지 끝납니다.

필요한 것: Node.js, 크롬, 오라클 서버 SSH 키(이미 네이버 블로그 자동화에 쓰는 PC 기본 키), 윈도우 OpenSSH 클라이언트.

## 서버에서 확인
```
ssh opc@서버IP
tail -20 ~/bm-live-fetch/fetch.log      # 30분마다 한 줄씩: 수락률·완료·거절·취소
cat ~/bm-live-fetch/last-page.txt       # 숫자를 못 읽을 때 배민 화면 글자 확인용
crontab -l | grep bm-live-fetch          # 30분 등록 확인
```
멈추려면 `crontab -e`에서 `bm-live-fetch` 줄 삭제.

## 파일
- `parse.js` 화면 글자 → 값 (tests/donway-bm-live-fetch.test.js)
- `fetch.js` 서버에서 30분마다 실행 → `POST https://donway.ai.kr/api/bm-live-push` (헤더 `X-Bm-Key` = 연결 키)
- `login.js` PC에서 로그인 상태 저장 → 서버로 복사 → `setup-oracle.sh` 실행
- `bm-state.json`·`config.json` 은 로그인 상태·연결 키라 저장소에 올리지 않음(.gitignore)

## 거점 여러 개 (2026-12-07)
`npm run login`(배민로그인.bat) 때 "서원A,상당A"처럼 거점 이름을 쉼표로 넣으면, 서버가 30분마다 오른쪽 위 `협력사 변경`으로 거점을 바꿔 가며 각각 읽어 보냅니다.
DONWAY 실시간 현황 카드와 기사 앱에 거점 버튼이 생겨 따로 봅니다. 거점 이름을 바꾸려면 서버의 `~/bm-live-fetch/config.json`의 `sites` 수정(또는 PC의 config.json에서 sites 줄을 지우고 배민로그인.bat 다시 실행).

## 한국 프록시 (2026-12-07 필수)
오라클(도쿄)에서는 배민 데이터 서버(api-deliverycenter.baemin.com)가 해외 IP라 403으로 막습니다(같은 프로그램이 한국 PC에서는 정상 — `배민수집시험.bat`으로 확인).
그래서 한국 고정 프록시(Static Residential/ISP, HTTP 방식)를 거쳐 접속합니다.
- `배민로그인.bat` 실행 시 "한국 프록시 정보"에 `주소:포트:아이디:비밀번호`(또는 `http://아이디:비밀번호@주소:포트`) 붙여넣기 → `config.json`의 `proxy`로 저장, 서버에 같이 복사.
- 사용량을 줄이려고 프록시를 쓸 때는 사진·글꼴·영상은 받지 않습니다.
- 서버 기록에 `한국 프록시 사용: http://주소:포트`가 찍힙니다(비밀번호는 안 찍음).
