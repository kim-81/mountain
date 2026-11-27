전국 주변 시설 자료 — OpenStreetMap / ODbL-1.0

자료: OpenStreetMap contributors
저작권 및 이용 조건: https://www.openstreetmap.org/copyright
ODbL-1.0: https://opendatacommons.org/licenses/odbl/1-0/
수집용 읽기 전용 API: https://maps.mail.ru/osm/tools/overpass/api/interpreter
공용 API 안내: https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances

앱 이용 중 이 공용 API에 자동 요청하지 않습니다.
개발 시 산의 공개 원본 GPX 좌표로 수집한 시설 자료를 앱에 포함합니다.
사용자의 GPS 위치·산행 기록·계정 정보는 수집 요청에 포함하지 않습니다.
새 지도 SDK나 외부 라이브러리는 추가하지 않았습니다.

원본: batch-00.json ~ batch-09.json (분할 원본은 part 파일)
수집 명령: node scripts/fetch-national-facilities.mjs 0  (번호 0~9, 하나씩 실행)
이미 성공한 파일은 재사용합니다. 서버 시간 초과 시 해당 구간만 더 작게 나눕니다.
다시 생성: node scripts/import-national-facilities.mjs
앱 자료: web/js/national-facilities-data.js
범위 보고: docs/national-facility-coverage.json

대상은 자동 좌표 검사를 통과한 공개 GPX를 가진 99개 산입니다.
산별 원본 순서의 최대 4개 GPX 시작·끝 주변 1.5km 안의 식당·카페·주차장·화장실을 수집합니다.
비공개/접근 불가/폐쇄 표시 항목과 이름 없는 식당·카페는 제외합니다.
분류별·기준점별 가까운 자료를 선별하므로 모든 시설을 담은 목록이 아닙니다.
원본 지도 등록이 누락됐을 수 있으며 실제 영업·개방·요금·예약·접근성은 검증하지 않았습니다.
직선거리이며 실제 도보거리나 맛집 평가 순위가 아닙니다.
특정 시설의 갱신일·자료 기준일은 현장 확인일을 의미하지 않습니다.

이 시설 데이터베이스는 ODbL-1.0 적용 자료입니다.
앱 코드 전체의 라이선스와 혼동하지 말고, 데이터 재배포 시 원본 출처와 동일 이용 조건을 유지하세요.
