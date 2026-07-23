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

// Minimal .env loader (no dependency). Looks in cwd and the package root.
// Values already present in process.env take precedence (e.g. MCP client env config).
function loadDotEnv() {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [join(process.cwd(), ".env"), join(here, "..", ".env")];
  for (const file of candidates) {
    try {
      const body = readFileSync(file, "utf8");
      for (const line of body.split(/\r?\n/)) {
        const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
        if (!m || line.trim().startsWith("#")) continue;
        const key = m[1];
        let val = m[2];
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (process.env[key] === undefined) process.env[key] = val;
      }
    } catch { /* no .env here */ }
  }
}
loadDotEnv();

const SERVICE_KEY = process.env.TOUR_API_KEY;
if (!SERVICE_KEY) {
  console.error("[visitkorea-tour-mcp] Missing TOUR_API_KEY env var. Set it to your data.go.kr Decoding service key.");
  process.exit(1);
}

const DEFAULT_APP = process.env.TOUR_API_APP || "VisitKoreaMCP";

// --- core caller: builds URL, single-encodes params, retries transient 403 ---
async function callTour(servicePath, operation, params = {}) {
  const query = new URLSearchParams({
    serviceKey: SERVICE_KEY,
    MobileOS: params.MobileOS || "ETC",
    MobileApp: params.MobileApp || DEFAULT_APP,
    _type: params._type || "json",
  });
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (["MobileOS", "MobileApp", "_type"].includes(k)) continue;
    query.set(k, String(v));
  }
  const url = `${BASE_HOST}/${servicePath}/${operation}?${query.toString()}`;

  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      // apis.data.go.kr gateway intermittently 403s right after approval; retry.
      if (res.status === 403) {
        lastErr = new Error(`HTTP 403 (gateway). URL: ${redact(url)}`);
        await sleep(700 * (attempt + 1));
        continue;
      }
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); }
      catch { data = { raw: text }; } // XML or error page
      return { ok: res.status === 200, status: res.status, url: redact(url), data };
    } catch (e) {
      lastErr = e;
      await sleep(500 * (attempt + 1));
    }
  }
  return { ok: false, status: 0, url: redact(url), error: String(lastErr && lastErr.message || lastErr) };
}

function redact(url) {
  return url.replace(/serviceKey=[^&]+/, "serviceKey=***");
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function jsonResult(obj) {
  return { content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] };
}

const server = new McpServer({ name: "visitkorea-tour", version: "1.0.0" });

// ---------------------------------------------------------------------------
// 1) Discovery
// ---------------------------------------------------------------------------
server.tool(
  "list_tour_services",
  "한국관광공사(TourAPI)의 신청·승인된 26개 서비스 목록과 각 서비스의 오퍼레이션을 반환합니다. call_tour_api 사용 전 서비스/오퍼레이션 이름을 확인할 때 사용하세요.",
  {},
  async () => {
    const out = Object.entries(SERVICES).map(([key, s]) => ({
      service: key,
      title: s.title,
      description: s.desc,
      baseUrl: `${BASE_HOST}/${s.path}`,
      dataGoKr: `https://www.data.go.kr/data/${s.dataId}/openapi.do`,
      operations: s.ops,
    }));
    return jsonResult({ count: out.length, languages: LANGUAGES, services: out });
  }
);

// ---------------------------------------------------------------------------
// 2) Generic caller (covers every service + operation)
// ---------------------------------------------------------------------------
server.tool(
  "call_tour_api",
  "임의의 TourAPI 서비스/오퍼레이션을 직접 호출합니다. service 는 레지스트리 키(예: KorService2), 언어코드(ko/en/ja/zh-CN/zh-TW/de/fr/es/ru), 또는 원본 경로를 받습니다. operation 은 오퍼레이션 이름(예: areaBasedList2). params 에 나머지 쿼리 파라미터를 넣습니다. (serviceKey/_type=json 은 자동 처리)",
  {
    service: z.string().describe("레지스트리 키 / 언어코드 / 원본 서비스 경로"),
    operation: z.string().describe("오퍼레이션 이름 (예: searchKeyword2, basedList)"),
    params: z.record(z.any()).optional().describe("추가 쿼리 파라미터 객체"),
  },
  async ({ service, operation, params }) => {
    const path = resolveService(service);
    return jsonResult(await callTour(path, operation, params || {}));
  }
);

// ---------------------------------------------------------------------------
// 3) Typed convenience tools (다국어 관광정보 서비스)
// ---------------------------------------------------------------------------
const langEnum = z.enum(Object.keys(LANGUAGES)).default("ko").describe("언어 (기본 ko)");

server.tool(
  "search_by_keyword",
  "키워드로 관광정보를 검색합니다 (지역기반 통합 검색).",
  {
    keyword: z.string().describe("검색 키워드 (예: 경복궁)"),
    lang: langEnum,
    contentTypeId: z.string().optional().describe("관광타입 ID (12관광지,14문화시설,15축제공연행사,25여행코스,28레포츠,32숙박,38쇼핑,39음식점)"),
    areaCode: z.string().optional(),
    numOfRows: z.number().int().optional().default(10),
    pageNo: z.number().int().optional().default(1),
  },
  async ({ keyword, lang, contentTypeId, areaCode, numOfRows, pageNo }) => {
    return jsonResult(await callTour(LANGUAGES[lang], "searchKeyword2", { keyword, contentTypeId, areaCode, numOfRows, pageNo }));
  }
);

server.tool(
  "area_based_list",
  "지역/타입 기반 관광정보 목록을 조회합니다.",
  {
    lang: langEnum,
    areaCode: z.string().optional().describe("지역코드 (area_code 툴로 조회)"),
    sigunguCode: z.string().optional().describe("시군구코드"),
    contentTypeId: z.string().optional(),
    cat1: z.string().optional(),
    cat2: z.string().optional(),
    cat3: z.string().optional(),
    arrange: z.string().optional().describe("정렬 (A제목 C수정일 D생성일, 이미지포함 O/Q/R)"),
    numOfRows: z.number().int().optional().default(10),
    pageNo: z.number().int().optional().default(1),
  },
  async (a) => {
    const { lang, ...rest } = a;
    return jsonResult(await callTour(LANGUAGES[lang], "areaBasedList2", rest));
  }
);

server.tool(
  "location_based_list",
  "좌표(위경도) 반경 내 관광정보를 조회합니다.",
  {
    lang: langEnum,
    mapX: z.number().describe("경도 (예: 126.98)"),
    mapY: z.number().describe("위도 (예: 37.57)"),
    radius: z.number().int().default(1000).describe("반경(m), 최대 20000"),
    contentTypeId: z.string().optional(),
    arrange: z.string().optional(),
    numOfRows: z.number().int().optional().default(10),
    pageNo: z.number().int().optional().default(1),
  },
  async (a) => {
    const { lang, ...rest } = a;
    return jsonResult(await callTour(LANGUAGES[lang], "locationBasedList2", rest));
  }
);

server.tool(
  "search_festival",
  "행사/축제 정보를 기간 기준으로 조회합니다.",
  {
    lang: langEnum,
    eventStartDate: z.string().describe("행사 시작일 YYYYMMDD"),
    eventEndDate: z.string().optional().describe("행사 종료일 YYYYMMDD"),
    areaCode: z.string().optional(),
    numOfRows: z.number().int().optional().default(10),
    pageNo: z.number().int().optional().default(1),
  },
  async (a) => {
    const { lang, ...rest } = a;
    return jsonResult(await callTour(LANGUAGES[lang], "searchFestival2", rest));
  }
);

server.tool(
  "search_stay",
  "숙박정보를 조회합니다.",
  {
    lang: langEnum,
    areaCode: z.string().optional(),
    numOfRows: z.number().int().optional().default(10),
    pageNo: z.number().int().optional().default(1),
  },
  async (a) => {
    const { lang, ...rest } = a;
    return jsonResult(await callTour(LANGUAGES[lang], "searchStay2", rest));
  }
);

server.tool(
  "detail_common",
  "콘텐츠 ID의 공통 상세정보(개요·주소·좌표·이미지 등)를 조회합니다.",
  {
    lang: langEnum,
    contentId: z.string().describe("콘텐츠 ID"),
    contentTypeId: z.string().optional(),
  },
  async (a) => {
    const { lang, ...rest } = a;
    return jsonResult(await callTour(LANGUAGES[lang], "detailCommon2", rest));
  }
);

server.tool(
  "detail_intro",
  "콘텐츠 ID의 소개정보(이용시간·휴무일·주차 등, 타입별 상이)를 조회합니다.",
  {
    lang: langEnum,
    contentId: z.string(),
    contentTypeId: z.string().describe("관광타입 ID (필수)"),
  },
  async (a) => {
    const { lang, ...rest } = a;
    return jsonResult(await callTour(LANGUAGES[lang], "detailIntro2", rest));
  }
);

server.tool(
  "detail_images",
  "콘텐츠 ID의 추가 이미지 목록을 조회합니다.",
  {
    lang: langEnum,
    contentId: z.string(),
    imageYN: z.string().optional().default("Y"),
    numOfRows: z.number().int().optional().default(20),
    pageNo: z.number().int().optional().default(1),
  },
  async (a) => {
    const { lang, ...rest } = a;
    return jsonResult(await callTour(LANGUAGES[lang], "detailImage2", rest));
  }
);

server.tool(
  "area_code",
  "지역코드(시도) 또는 하위 시군구 코드를 조회합니다. areaCode 를 주면 해당 시도의 시군구 목록을 반환합니다.",
  {
    lang: langEnum,
    areaCode: z.string().optional().describe("시도 코드 (미입력 시 시도 목록)"),
    numOfRows: z.number().int().optional().default(50),
    pageNo: z.number().int().optional().default(1),
  },
  async (a) => {
    const { lang, ...rest } = a;
    return jsonResult(await callTour(LANGUAGES[lang], "areaCode2", rest));
  }
);

// ---------------------------------------------------------------------------
// 4) A few high-value specialized tools
// ---------------------------------------------------------------------------
server.tool(
  "gocamping_list",
  "고캠핑(전국 야영장) 정보를 조회합니다.",
  {
    mode: z.enum(["based", "location", "search", "image"]).default("based"),
    keyword: z.string().optional().describe("mode=search 일 때 검색어"),
    mapX: z.number().optional(),
    mapY: z.number().optional(),
    radius: z.number().int().optional(),
    contentId: z.string().optional().describe("mode=image 일 때 콘텐츠 ID"),
    numOfRows: z.number().int().optional().default(10),
    pageNo: z.number().int().optional().default(1),
  },
  async ({ mode, keyword, mapX, mapY, radius, contentId, numOfRows, pageNo }) => {
    const opMap = { based: "basedList", location: "locationBasedList", search: "searchList", image: "imageList" };
    const params = { numOfRows, pageNo };
    if (mode === "search") params.keyword = keyword;
    if (mode === "location") Object.assign(params, { mapX, mapY, radius });
    if (mode === "image") params.contentId = contentId;
    return jsonResult(await callTour("GoCamping", opMap[mode], params));
  }
);

server.tool(
  "pet_tour_list",
  "반려동물 동반여행 가능 관광정보를 조회합니다.",
  {
    mode: z.enum(["area", "location", "keyword", "detail"]).default("area"),
    keyword: z.string().optional(),
    areaCode: z.string().optional(),
    contentTypeId: z.string().optional(),
    mapX: z.number().optional(),
    mapY: z.number().optional(),
    radius: z.number().int().optional(),
    contentId: z.string().optional().describe("mode=detail 일 때"),
    numOfRows: z.number().int().optional().default(10),
    pageNo: z.number().int().optional().default(1),
  },
  async ({ mode, keyword, areaCode, contentTypeId, mapX, mapY, radius, contentId, numOfRows, pageNo }) => {
    const opMap = { area: "areaBasedList2", location: "locationBasedList2", keyword: "searchKeyword2", detail: "detailPetTour2" };
    const params = { numOfRows, pageNo, areaCode, contentTypeId };
    if (mode === "keyword") params.keyword = keyword;
    if (mode === "location") Object.assign(params, { mapX, mapY, radius });
    if (mode === "detail") params.contentId = contentId;
    return jsonResult(await callTour("KorPetTourService2", opMap[mode], params));
  }
);

server.tool(
  "datalab_visitors",
  "한국관광 데이터랩: 지역별 방문자수(일 단위)를 조회합니다.",
  {
    level: z.enum(["metco", "locgo"]).default("metco").describe("metco=광역, locgo=기초지자체"),
    startYmd: z.string().describe("시작일 YYYYMMDD"),
    endYmd: z.string().describe("종료일 YYYYMMDD"),
    areaCd: z.string().optional().describe("광역시도 코드"),
    signguCd: z.string().optional().describe("기초 시군구 코드 (locgo)"),
    numOfRows: z.number().int().optional().default(50),
    pageNo: z.number().int().optional().default(1),
  },
  async ({ level, ...rest }) => {
    const op = level === "metco" ? "metcoRegnVisitrDDList" : "locgoRegnVisitrDDList";
    return jsonResult(await callTour("DataLabService", op, rest));
  }
);

// ---------------------------------------------------------------------------
const transport = new StdioServerTransport();
await server.connect(transport);
console.error("[visitkorea-tour-mcp] running on stdio. 26 services registered.");
