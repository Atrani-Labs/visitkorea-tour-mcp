# VisitKorea TourAPI MCP Server

한국관광공사(Korea Tourism Organization)가 공공데이터포털(data.go.kr)로 제공하는 **관광정보 OpenAPI 26종 전체**를 하나의 MCP 서버로 감싼 것입니다. data.go.kr에서 발급받은 공용 인증키 하나로 26개 서비스를 모두 호출하며, 키는 `.env`의 `TOUR_API_KEY`에 설정합니다.

## 무엇을 할 수 있나

- 다국어(국/영/일/중간체/중번체/독/불/서/노) 관광정보 검색: 키워드/지역/좌표 기반, 축제·숙박·상세정보·이미지
- 특화 데이터: 고캠핑, 반려동물 동반여행, 무장애 여행, 오디오가이드(오디), 두루누비(둘레길), 관광사진/공모전 수상작, 의료·웰니스 관광, 관광인 채용
- 한국관광 데이터랩: 지역별 방문자수, 관광 수요/강도/다양성 지수, 중심·연관 관광지, 집중률 예측
- `call_tour_api` 범용 툴로 **26개 서비스의 모든 오퍼레이션**을 직접 호출 가능

## 요구사항

- Node.js 18 이상 (내장 `fetch` 사용)

## 설치

```bash
git clone https://github.com/Atrani-Labs/visitkorea-tour-mcp.git
cd visitkorea-tour-mcp
npm install
cp .env.example .env
```

`.env`는 저장소에 포함되지 않습니다(`.gitignore`). `.env.example`을 복사한 뒤 `TOUR_API_KEY`에
[data.go.kr에서 발급받은 **Decoding** 인증키](https://www.data.go.kr/)를 넣으세요. Encoding 키를
넣으면 서명이 어긋나 인증 오류가 납니다.

```env
TOUR_API_KEY=여기에_Decoding_인증키
```

## 동작 확인

```bash
node test-client.mjs
```

## MCP 클라이언트 등록

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "visitkorea-tour": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/visitkorea-tour-mcp/src/index.js"],
      "env": {
        "TOUR_API_KEY": "여기에_Decoding_인증키"
      }
    }
  }
}
```

> `env`로 키를 넘기면 `.env`보다 우선합니다. `.env`를 그대로 쓰려면 `env` 블록은 생략해도 됩니다.
> 폴더를 안정적인 위치(예: `~/mcp/visitkorea-tour-mcp`)로 옮긴 뒤 절대경로를 지정하는 것을 권장합니다.

## 제공 툴

| 툴 | 설명 |
|---|---|
| `list_tour_services` | 26개 서비스 목록·오퍼레이션·data.go.kr 링크 반환 |
| `call_tour_api` | 임의 서비스/오퍼레이션 범용 호출 (모든 26종 커버) |
| `search_by_keyword` | 키워드 관광정보 검색 (9개 언어) |
| `area_based_list` | 지역/타입 기반 목록 |
| `location_based_list` | 좌표 반경 기반 목록 |
| `search_festival` | 행사/축제 조회 |
| `search_stay` | 숙박 조회 |
| `detail_common` | 콘텐츠 공통 상세 |
| `detail_intro` | 콘텐츠 소개정보 |
| `detail_images` | 콘텐츠 이미지 목록 |
| `area_code` | 지역/시군구 코드 |
| `gocamping_list` | 고캠핑(야영장) 조회 |
| `pet_tour_list` | 반려동물 동반여행 조회 |
| `datalab_visitors` | 데이터랩 지역별 방문자수 |

`call_tour_api`의 `service`는 레지스트리 키(`KorService2` 등), 언어코드(`ko/en/ja/zh-CN/zh-TW/de/fr/es/ru`), 또는 원본 경로를 받습니다.

## contentTypeId (관광타입)

`12` 관광지 · `14` 문화시설 · `15` 축제공연행사 · `25` 여행코스 · `28` 레포츠 · `32` 숙박 · `38` 쇼핑 · `39` 음식점

## 26개 서비스 전체

| 서비스 키 | 이름 | Base URL | data.go.kr |
|---|---|---|---|
| KorService2 | 국문 관광정보 | .../B551011/KorService2 | 15101578 |
| EngService2 | 영문 관광정보 | .../B551011/EngService2 | 15101753 |
| JpnService2 | 일문 관광정보 | .../B551011/JpnService2 | 15101760 |
| ChsService2 | 중문 간체 | .../B551011/ChsService2 | 15101764 |
| ChtService2 | 중문 번체 | .../B551011/ChtService2 | 15101769 |
| GerService2 | 독어 관광정보 | .../B551011/GerService2 | 15101805 |
| FreService2 | 불어 관광정보 | .../B551011/FreService2 | 15101808 |
| SpnService2 | 서어 관광정보 | .../B551011/SpnService2 | 15101811 |
| RusService2 | 노어 관광정보 | .../B551011/RusService2 | 15101831 |
| KorWithService2 | 무장애 여행 | .../B551011/KorWithService2 | 15101897 |
| KorPetTourService2 | 반려동물 동반여행 | .../B551011/KorPetTourService2 | 15135102 |
| GoCamping | 고캠핑 | .../B551011/GoCamping | 15101933 |
| Odii | 관광지 오디오 가이드 | .../B551011/Odii | 15101971 |
| Durunubi | 두루누비(둘레길) | .../B551011/Durunubi | 15101974 |
| DataLabService | 빅데이터 지역별 방문자수 | .../B551011/DataLabService | 15101972 |
| tursmService | 관광인 채용정보 | .../B551011/tursmService | 15125070 |
| TatsCnctrRateService | 관광지 집중률 예측 | .../B551011/TatsCnctrRateService | 15128555 |
| LocgoHubTarService1 | 기초지자체 중심 관광지 | .../B551011/LocgoHubTarService1 | 15128559 |
| TarRlteTarService1 | 관광지별 연관 관광지 | .../B551011/TarRlteTarService1 | 15128560 |
| MdclTursmService | 의료관광 | .../B551011/MdclTursmService | 15143913 |
| WellnessTursmService | 웰니스관광 | .../B551011/WellnessTursmService | 15144030 |
| PhotoGalleryService1 | 관광사진 | .../B551011/PhotoGalleryService1 | 15101914 |
| PhokoAwrdService | 관광공모전 수상작 | .../B551011/PhokoAwrdService | 15145706 |
| AreaTarResDemService | 지역별 관광 자원 수요 | .../B551011/AreaTarResDemService | 15152138 |
| AreaTarDemDsService | 지역별 관광 수요 강도 | .../B551011/AreaTarDemDsService | 15151868 |
| AreaTarDivService | 지역별 관광 다양성 | .../B551011/AreaTarDivService | 15151365 |

## 데이터랩 계열 파라미터 주의

`DataLabService`와 지수 3종(`AreaTarResDemService`·`AreaTarDemDsService`·`AreaTarDivService`)은
일반 관광정보 서비스와 파라미터 규칙이 다릅니다. 실호출로 확인한 내용입니다(2026-08 기준).

**DataLabService — 지역 코드를 요청에 넣지 마세요.**

`areaCd`를 넣으면 어떤 형식이든 거부됩니다(`11`, `1`, `51`, `1100000000`, `11110` 등 전부
`INVALID_REQUEST_PARAMETER_ERROR(areaCd)`). **생략하면 전국이 응답**되고, 지역 구분은
응답의 `areaCode`/`signguCode` 필드로 합니다.

```bash
# 시도별 방문자수 — areaCd 없이, 기간만
.../DataLabService/metcoRegnVisitrDDList?...&startYmd=20260701&endYmd=20260707
#  → areaCode "11" / areaNm "서울특별시" / touDivNm "현지인(a)" / touNum "4834753.0"

# 시군구별 방문자수
.../DataLabService/locgoRegnVisitrDDList?...&startYmd=20260701&endYmd=20260707
#  → signguCode "11110" / signguNm "종로구"
```

필수 파라미터는 `startYmd`·`endYmd`입니다(빠지면 `NO_MANDATORY_REQUEST_PARAMETERS_ERROR1`).

**지수 3종 — `areaCd`와 `baseYm`이 모두 필수입니다.**

엔드포인트는 정상 동작하며(`resultCode 0000`), 두 파라미터가 없으면
`NO_MANDATORY_REQUEST_PARAMETERS_ERROR1(areaCd)` / `(baseYm)`을 돌려줍니다.

```bash
.../AreaTarDivService/areaTouDivList?...&areaCd=11&baseYm=202412
```

다만 개발계정 키로 시험한 범위(오퍼레이션 7종 × 기준월 202212~202601 × 지역코드 여러 형식)
에서는 `totalCount: 0`이 돌아왔습니다. 응답 자체는 정상이므로 **활용신청 승인 범위나 지역코드
체계를 data.go.kr 상세 페이지에서 확인**한 뒤 쓰는 것을 권합니다.

## 참고

- 활용신청 직후 apis.data.go.kr 게이트웨이 반영에 몇 분이 걸려 일시적으로 **HTTP 403**이 날 수 있습니다. 서버가 자동으로 최대 4회 재시도합니다.
- 개발계정 트래픽 한도: 서비스별 일 1,000건. 운영계정 전환 시 활용사례 등록으로 증량 가능.
- 각 서비스의 상세 파라미터는 data.go.kr 상세 페이지(`https://www.data.go.kr/data/{dataId}/openapi.do`)에서 확인하세요.
