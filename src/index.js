#!/usr/bin/env node
// VisitKorea TourAPI MCP Server
// Wraps all 26 한국관광공사 (Korea Tourism Organization) public APIs approved on data.go.kr.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { BASE_HOST, SERVICES, LANGUAGES, resolveService } from "./services.js";

// --- Minimal .env loader (no dependency). process.env takes precedence. ---
function loadDotEnv() {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const file of [join(process.cwd(), ".env"), join(here, "..", ".env")]) {
    try {
      for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
        if (line.trim().startsWith("#")) continue;
        const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        let val = m[2];
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
        if (process.env[m[1]] === undefined) process.env[m[1]] = val;
      }
    } catch { /* no .env */ }
  }
}
loadDotEnv();

const SERVICE_KEY = process.env.TOUR_API_KEY;
if (!SERVICE_KEY) {
  console.error("[visitkorea-tour-mcp] Missing TOUR_API_KEY. Set it in .env or the MCP client's env config (data.go.kr Decoding key).");
  process.exit(1);
}
const DEFAULT_APP = process.env.TOUR_API_APP || "VisitKoreaMCP";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const redact = (u) => u.replace(/serviceKey=[^&]+/, "serviceKey=***");

// ---------------------------------------------------------------------------
// Core HTTP caller: builds URL, single-encodes params, retries transient 403.
// ---------------------------------------------------------------------------
async function httpCall(servicePath, operation, params = {}) {
  const query = new URLSearchParams({
    serviceKey: SERVICE_KEY,
    MobileOS: params.MobileOS || "ETC",
    MobileApp: params.MobileApp || DEFAULT_APP,
    _type: "json",
  });
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (["MobileOS", "MobileApp", "_type", "serviceKey"].includes(k)) continue;
    query.set(k, String(v));
  }
  const url = `${BASE_HOST}/${servicePath}/${operation}?${query.toString()}`;
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (res.status === 403) { lastErr = new Error("HTTP 403 (gateway propagation)"); await sleep(700 * (attempt + 1)); continue; }
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch { data = { __raw: text }; }
      return { httpStatus: res.status, url, data };
    } catch (e) { lastErr = e; await sleep(500 * (attempt + 1)); }
  }
  return { httpStatus: 0, url, error: String(lastErr?.message || lastErr) };
}

// ---------------------------------------------------------------------------
// Normalizer: flattens every TourAPI response shape into { ok, items[], meta }.
// Handles standard {response:{header,body}}, flat {resultCode}, error envelopes,
// items as ""/single-object/array, and non-JSON gateway pages.
// ---------------------------------------------------------------------------
function normalize(r) {
  const base = { url: redact(r.url || "") };
  if (r.error) return { ok: false, error: r.error, ...base };
  const raw = r.data || {};
  if (raw.OpenAPI_ServiceResponse) {
    const h = raw.OpenAPI_ServiceResponse.cmmMsgHeader || {};
    return { ok: false, resultCode: String(h.returnReasonCode ?? ""), resultMsg: h.returnAuthMsg || h.errMsg || "gateway error", ...base };
  }
  if (raw.__raw !== undefined) {
    return { ok: false, error: "non-JSON response", httpStatus: r.httpStatus, preview: String(raw.__raw).slice(0, 200), ...base };
  }
  const resp = raw.response ?? raw;
  const header = resp.header ?? {};
  const body = resp.body ?? resp;
  const resultCode = header.resultCode ?? raw.resultCode;
  const resultMsg = header.resultMsg ?? raw.resultMsg;
  if (resultCode !== undefined && !["0000", "00", "0"].includes(String(resultCode))) {
    return { ok: false, resultCode: String(resultCode), resultMsg: resultMsg || "", ...base };
  }
  let items = body?.items?.item ?? body?.items ?? body?.item;
  if (items === "" || items === undefined || items === null) items = [];
  if (!Array.isArray(items)) items = [items];
  const out = { ok: true, count: items.length, items, ...base };
  if (body?.totalCount !== undefined) out.totalCount = Number(body.totalCount);
  if (body?.pageNo !== undefined) out.pageNo = Number(body.pageNo);
  if (body?.numOfRows !== undefined) out.numOfRows = Number(body.numOfRows);
  return out;
}

function result(obj) { return { content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] }; }
async function run(servicePath, operation, params) { return result(normalize(await httpCall(servicePath, operation, params))); }

const server = new McpServer({ name: "visitkorea-tour", version: "1.1.0" });

const CONTENT_TYPES = "12=관광지, 14=문화시설, 15=축제공연행사, 25=여행코스, 28=레포츠, 32=숙박, 38=쇼핑, 39=음식점";
const langEnum = z.enum(Object.keys(LANGUAGES)).default("ko").describe("응답 언어. ko/en/ja/zh-CN/zh-TW/de/fr/es/ru (기본 ko)");
const ctid = z.string().optional().describe(`관광타입 ID. ${CONTENT_TYPES}`);
const rows = z.number().int().min(1).max(100).optional().default(10).describe("페이지당 개수 (1-100)");
const page = z.number().int().min(1).optional().default(1).describe("페이지 번호");

// ===========================================================================
// 0) Discovery — 어떤 서비스/오퍼레이션이 있는지 모를 때 먼저 호출
// ===========================================================================
server.tool(
  "list_tour_services",
  "먼저 호출하세요. 신청·승인된 26개 TourAPI 서비스의 키·설명·오퍼레이션·data.go.kr 링크를 반환합니다. call_tour_api 로 직접 호출하기 전 올바른 service/operation 이름을 찾을 때 사용합니다.",
  {},
  async () => result({
    count: Object.keys(SERVICES).length,
    languages: LANGUAGES,
    contentTypes: CONTENT_TYPES,
    services: Object.entries(SERVICES).map(([key, s]) => ({
      service: key, title: s.title, description: s.desc,
      baseUrl: `${BASE_HOST}/${s.path}`, operations: s.ops,
      dataGoKr: `https://www.data.go.kr/data/${s.dataId}/openapi.do`,
    })),
  })
);

// ===========================================================================
// 1) Generic caller — 전용 툴이 없는 서비스/오퍼레이션을 직접 호출
// ===========================================================================
server.tool(
  "call_tour_api",
  "전용 툴로 커버되지 않는 서비스/오퍼레이션을 직접 호출합니다 (26개 전 서비스의 모든 오퍼레이션 접근 가능). 데이터랩 관광 수요/강도/다양성 지수, 연관·중심 관광지, 집중률 예측 등 특수 데이터가 필요할 때 사용하세요. 먼저 list_tour_services 로 정확한 이름을 확인하세요.",
  {
    service: z.string().describe("레지스트리 키(예: AreaTarDivService) / 언어코드(ko,en,...) / 원본 경로"),
    operation: z.string().describe("오퍼레이션 이름(예: areaTouDivList, areaBasedList1)"),
    params: z.record(z.any()).optional().describe("추가 쿼리 파라미터 객체(예: {areaCd:'11', baseYm:'202401'})"),
    raw: z.boolean().optional().default(false).describe("true면 정규화 없이 원본 JSON 반환"),
  },
  async ({ service, operation, params, raw }) => {
    const r = await httpCall(resolveService(service), operation, params || {});
    return raw ? result({ url: redact(r.url || ""), httpStatus: r.httpStatus, data: r.data ?? r.error }) : result(normalize(r));
  }
);

// ===========================================================================
// 2) 다국어 관광정보 (9개 언어 공통) — 가장 자주 쓰는 조회
// ===========================================================================
server.tool(
  "search_by_keyword",
  "키워드로 관광지·맛집·숙소·행사 등을 검색합니다. '경복궁', '부산 해운대 맛집' 같은 자연어 키워드 조회에 가장 먼저 쓰세요.",
  { keyword: z.string().describe("검색어"), lang: langEnum, contentTypeId: ctid, areaCode: z.string().optional(), numOfRows: rows, pageNo: page },
  async ({ keyword, lang, contentTypeId, areaCode, numOfRows, pageNo }) =>
    run(LANGUAGES[lang], "searchKeyword2", { keyword, contentTypeId, areaCode, numOfRows, pageNo })
);

server.tool(
  "area_based_list",
  "지역코드·타입으로 관광정보 목록을 조회합니다. '서울의 축제 목록', '강원도 숙박' 처럼 특정 지역/카테고리를 훑을 때 사용합니다. 지역코드는 area_code 툴로 조회하세요.",
  { lang: langEnum, areaCode: z.string().optional().describe("시도 코드"), sigunguCode: z.string().optional().describe("시군구 코드"), contentTypeId: ctid, cat1: z.string().optional(), cat2: z.string().optional(), cat3: z.string().optional(), arrange: z.string().optional().describe("정렬: A제목 C수정일 D생성일 (이미지우선 O/Q/R)"), numOfRows: rows, pageNo: page },
  async ({ lang, ...p }) => run(LANGUAGES[lang], "areaBasedList2", p)
);

server.tool(
  "location_based_list",
  "위경도 좌표 반경 내 관광정보를 조회합니다. '내 주변', '이 좌표 근처 관광지/맛집' 같은 위치 기반 질의에 사용합니다.",
  { lang: langEnum, mapX: z.number().describe("경도 longitude"), mapY: z.number().describe("위도 latitude"), radius: z.number().int().max(20000).default(1000).describe("반경(m), 최대 20000"), contentTypeId: ctid, arrange: z.string().optional(), numOfRows: rows, pageNo: page },
  async ({ lang, ...p }) => run(LANGUAGES[lang], "locationBasedList2", p)
);

server.tool(
  "search_festival",
  "기간으로 축제·행사·공연을 조회합니다. '이번 달 축제', '2026년 5월 서울 행사' 같은 이벤트 질의에 사용합니다.",
  { lang: langEnum, eventStartDate: z.string().describe("행사 시작일 YYYYMMDD"), eventEndDate: z.string().optional().describe("종료일 YYYYMMDD"), areaCode: z.string().optional(), numOfRows: rows, pageNo: page },
  async ({ lang, ...p }) => run(LANGUAGES[lang], "searchFestival2", p)
);

server.tool(
  "search_stay",
  "숙박(호텔·펜션·게스트하우스 등)을 조회합니다.",
  { lang: langEnum, areaCode: z.string().optional(), numOfRows: rows, pageNo: page },
  async ({ lang, ...p }) => run(LANGUAGES[lang], "searchStay2", p)
);

server.tool(
  "detail_common",
  "콘텐츠 ID의 공통 상세(개요·주소·좌표·홈페이지·대표이미지)를 조회합니다. 목록 조회로 얻은 contentId 로 상세를 채울 때 사용합니다.",
  { lang: langEnum, contentId: z.string(), contentTypeId: ctid },
  async ({ lang, ...p }) => run(LANGUAGES[lang], "detailCommon2", p)
);

server.tool(
  "detail_intro",
  "콘텐츠 ID의 소개정보(이용시간·휴무일·주차·문의 등, 타입별 상이)를 조회합니다. contentTypeId 가 필요합니다.",
  { lang: langEnum, contentId: z.string(), contentTypeId: z.string().describe(`관광타입 ID(필수). ${CONTENT_TYPES}`) },
  async ({ lang, ...p }) => run(LANGUAGES[lang], "detailIntro2", p)
);

server.tool(
  "detail_images",
  "콘텐츠 ID의 추가 이미지 목록을 조회합니다.",
  { lang: langEnum, contentId: z.string(), imageYN: z.string().optional().default("Y"), numOfRows: rows, pageNo: page },
  async ({ lang, ...p }) => run(LANGUAGES[lang], "detailImage2", p)
);

server.tool(
  "area_code",
  "지역코드 조회. areaCode 없이 호출하면 시도 목록, areaCode 를 주면 해당 시도의 시군구 목록을 반환합니다. 다른 목록 툴에 넣을 코드를 얻는 용도입니다.",
  { lang: langEnum, areaCode: z.string().optional().describe("시도 코드(미입력 시 시도 목록)"), numOfRows: z.number().int().optional().default(50), pageNo: page },
  async ({ lang, ...p }) => run(LANGUAGES[lang], "areaCode2", p)
);

// ===========================================================================
// 3) 특화 도메인 전용 툴 — 의도가 명확한 질의를 정확한 서비스로 라우팅
// ===========================================================================
// 공통 area/location/keyword 모드 헬퍼 (오퍼레이션 접미사 지정)
function modeParams(mode, a, suffix) {
  const p = { numOfRows: a.numOfRows, pageNo: a.pageNo, areaCode: a.areaCode, contentTypeId: a.contentTypeId };
  if (mode === "keyword") p.keyword = a.keyword;
  if (mode === "location") Object.assign(p, { mapX: a.mapX, mapY: a.mapY, radius: a.radius });
  return p;
}

server.tool(
  "gocamping_list",
  "고캠핑: 전국 야영장/캠핑장 정보. 캠핑장 검색·주변 캠핑장·캠핑장 이미지에 사용합니다.",
  { mode: z.enum(["based", "location", "search", "image"]).default("based").describe("based=전체, location=좌표주변, search=키워드, image=이미지"), keyword: z.string().optional(), mapX: z.number().optional(), mapY: z.number().optional(), radius: z.number().int().optional().default(3000), contentId: z.string().optional().describe("image 모드용"), numOfRows: rows, pageNo: page },
  async ({ mode, keyword, mapX, mapY, radius, contentId, numOfRows, pageNo }) => {
    const op = { based: "basedList", location: "locationBasedList", search: "searchList", image: "imageList" }[mode];
    const p = { numOfRows, pageNo };
    if (mode === "search") p.keyword = keyword;
    if (mode === "location") Object.assign(p, { mapX, mapY, radius });
    if (mode === "image") p.contentId = contentId;
    return run("GoCamping", op, p);
  }
);

server.tool(
  "pet_tour_list",
  "반려동물 동반여행 가능 장소(관광지·숙박·음식점 등). '반려견 동반 여행/카페/숙소' 질의에 사용합니다.",
  { mode: z.enum(["area", "location", "keyword", "detail"]).default("area"), keyword: z.string().optional(), areaCode: z.string().optional(), contentTypeId: ctid, mapX: z.number().optional(), mapY: z.number().optional(), radius: z.number().int().optional().default(3000), contentId: z.string().optional().describe("detail 모드용"), numOfRows: rows, pageNo: page },
  async (a) => {
    const op = { area: "areaBasedList2", location: "locationBasedList2", keyword: "searchKeyword2", detail: "detailPetTour2" }[a.mode];
    const p = modeParams(a.mode, a);
    if (a.mode === "detail") return run("KorPetTourService2", op, { contentId: a.contentId });
    return run("KorPetTourService2", op, p);
  }
);

server.tool(
  "barrier_free_list",
  "무장애(배리어프리) 여행 정보. 장애인·어르신·유아 동반 여행의 접근성 정보 질의에 사용합니다.",
  { mode: z.enum(["area", "location", "keyword"]).default("area"), keyword: z.string().optional(), areaCode: z.string().optional(), contentTypeId: ctid, mapX: z.number().optional(), mapY: z.number().optional(), radius: z.number().int().optional().default(3000), numOfRows: rows, pageNo: page },
  async (a) => run("KorWithService2", { area: "areaBasedList2", location: "locationBasedList2", keyword: "searchKeyword2" }[a.mode], modeParams(a.mode, a))
);

server.tool(
  "walking_trails",
  "두루누비: 코리아둘레길·걷기여행길 코스/노선 정보. '둘레길', '걷기 코스', '트레킹 경로' 질의에 사용합니다.",
  { kind: z.enum(["course", "route"]).default("course").describe("course=코스 상세, route=길(노선) 목록"), numOfRows: rows, pageNo: page },
  async ({ kind, numOfRows, pageNo }) => run("Durunubi", kind === "course" ? "courseList" : "routeList", { numOfRows, pageNo })
);

server.tool(
  "audio_guides",
  "관광지 오디오 가이드(오디, odii): 음성 해설·스토리·테마 정보. 지역/좌표/키워드로 조회합니다.",
  { kind: z.enum(["story", "theme"]).default("story").describe("story=스토리, theme=테마"), mode: z.enum(["based", "location", "search"]).default("based"), langCode: z.enum(["ko", "en", "zh", "ja"]).default("ko").describe("해설 언어(기본 ko)"), keyword: z.string().optional(), mapX: z.number().optional(), mapY: z.number().optional(), radius: z.number().int().optional().default(3000), numOfRows: rows, pageNo: page },
  async ({ kind, mode, langCode, keyword, mapX, mapY, radius, numOfRows, pageNo }) => {
    const prefix = kind === "story" ? "story" : "theme";
    const op = { based: `${prefix}BasedList`, location: `${prefix}LocationBasedList`, search: `${prefix}SearchList` }[mode];
    const p = { numOfRows, pageNo, langCode };
    if (mode === "search") p.keyword = keyword;
    if (mode === "location") Object.assign(p, { mapX, mapY, radius });
    return run("Odii", op, p);
  }
);

server.tool(
  "wellness_list",
  "웰니스 관광(힐링·명상·스파·자연치유) 정보. 지역/좌표/키워드로 조회합니다.",
  { mode: z.enum(["area", "location", "keyword"]).default("area"), langDivCd: z.string().default("ko").describe("언어구분(기본 ko)"), keyword: z.string().optional(), mapX: z.number().optional(), mapY: z.number().optional(), radius: z.number().int().optional().default(3000), numOfRows: rows, pageNo: page },
  async (a) => {
    const p = { numOfRows: a.numOfRows, pageNo: a.pageNo, langDivCd: a.langDivCd };
    if (a.mode === "keyword") p.keyword = a.keyword;
    if (a.mode === "location") Object.assign(p, { mapX: a.mapX, mapY: a.mapY, radius: a.radius });
    return run("WellnessTursmService", { area: "areaBasedList", location: "locationBasedList", keyword: "searchKeyword" }[a.mode], p);
  }
);

server.tool(
  "medical_tour_list",
  "의료관광 정보(K-의료, 외국인 의료 방문 등). 지역/좌표/키워드로 조회합니다.",
  { mode: z.enum(["area", "location", "keyword"]).default("area"), langDivCd: z.string().default("ko").describe("언어구분(기본 ko)"), keyword: z.string().optional(), mapX: z.number().optional(), mapY: z.number().optional(), radius: z.number().int().optional().default(3000), numOfRows: rows, pageNo: page },
  async (a) => {
    const p = { numOfRows: a.numOfRows, pageNo: a.pageNo, langDivCd: a.langDivCd };
    if (a.mode === "keyword") p.keyword = a.keyword;
    if (a.mode === "location") Object.assign(p, { mapX: a.mapX, mapY: a.mapY, radius: a.radius });
    return run("MdclTursmService", { area: "areaBasedList", location: "locationBasedList", keyword: "searchKeyword" }[a.mode], p);
  }
);

server.tool(
  "photo_gallery",
  "한국관광공사 관광사진 갤러리. 키워드로 관광 사진(제목·촬영지·이미지 URL)을 조회합니다.",
  { mode: z.enum(["list", "search", "detail"]).default("list"), keyword: z.string().optional().describe("search 모드용"), title: z.string().optional(), galContentId: z.string().optional().describe("detail 모드용"), numOfRows: rows, pageNo: page },
  async ({ mode, keyword, title, galContentId, numOfRows, pageNo }) => {
    const op = { list: "galleryList1", search: "gallerySearchList1", detail: "galleryDetailList1" }[mode];
    const p = { numOfRows, pageNo };
    if (mode === "search") { p.keyword = keyword; p.title = title; }
    if (mode === "detail") p.galContentId = galContentId;
    return run("PhotoGalleryService1", op, p);
  }
);

server.tool(
  "job_postings",
  "관광인(관광전문인력포털) 채용정보. '관광 분야 채용/일자리' 질의에 사용합니다.",
  { mode: z.enum(["list", "detail"]).default("list"), contentId: z.string().optional().describe("detail 모드용"), numOfRows: rows, pageNo: page },
  async ({ mode, contentId, numOfRows, pageNo }) =>
    run("tursmService", mode === "detail" ? "empmnInfoDetail" : "empmnInfoList", mode === "detail" ? { contentId } : { numOfRows, pageNo })
);

server.tool(
  "datalab_visitors",
  "한국관광 데이터랩: 지역별 방문자수(일 단위). 관광 통계/방문객 추이 분석에 사용합니다.",
  { level: z.enum(["metco", "locgo"]).default("metco").describe("metco=광역시도, locgo=기초시군구"), startYmd: z.string().describe("시작일 YYYYMMDD"), endYmd: z.string().describe("종료일 YYYYMMDD"), areaCd: z.string().optional().describe("광역 시도코드"), signguCd: z.string().optional().describe("기초 시군구코드(locgo)"), numOfRows: z.number().int().optional().default(50), pageNo: page },
  async ({ level, ...p }) => run("DataLabService", level === "metco" ? "metcoRegnVisitrDDList" : "locgoRegnVisitrDDList", p)
);

// ---------------------------------------------------------------------------
const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[visitkorea-tour-mcp] v1.1.0 running on stdio. 26 services, ${Object.keys(SERVICES).length} registered.`);
