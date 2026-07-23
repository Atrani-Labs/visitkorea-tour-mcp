// TourAPI (한국관광공사 / VisitKorea) service registry.
// All 26 services approved on data.go.kr under one account share a single serviceKey.
// Base host: https://apis.data.go.kr/B551011

export const BASE_HOST = "https://apis.data.go.kr/B551011";

// Language services share the same operation set (…Service2).
const LANG_OPS = [
  "areaCode2",
  "ldongCode2",
  "categoryCode2",
  "lclsSystmCode2",
  "areaBasedList2",
  "locationBasedList2",
  "searchKeyword2",
  "searchFestival2",
  "searchStay2",
  "detailCommon2",
  "detailIntro2",
  "detailInfo2",
  "detailImage2",
  "areaBasedSyncList2",
];

export const LANGUAGES = {
  ko: "KorService2",
  en: "EngService2",
  ja: "JpnService2",
  "zh-CN": "ChsService2",
  "zh-TW": "ChtService2",
  de: "GerService2",
  fr: "FreService2",
  es: "SpnService2",
  ru: "RusService2",
};

// service key => { path, dataId, title, desc, ops }
export const SERVICES = {
  // ---- 다국어 관광정보 서비스 (동일 오퍼레이션) ----
  KorService2: { path: "KorService2", dataId: "15101578", title: "국문 관광정보 서비스", desc: "국내 관광지/행사/숙박 등 국문 통합 관광정보", ops: [...LANG_OPS, "detailPetTour2"] },
  EngService2: { path: "EngService2", dataId: "15101753", title: "영문 관광정보 서비스", desc: "국내 관광정보 (영문)", ops: LANG_OPS },
  JpnService2: { path: "JpnService2", dataId: "15101760", title: "일문 관광정보 서비스", desc: "국내 관광정보 (일본어)", ops: LANG_OPS },
  ChsService2: { path: "ChsService2", dataId: "15101764", title: "중문 간체 관광정보 서비스", desc: "국내 관광정보 (중국어 간체)", ops: LANG_OPS },
  ChtService2: { path: "ChtService2", dataId: "15101769", title: "중문 번체 관광정보 서비스", desc: "국내 관광정보 (중국어 번체)", ops: LANG_OPS },
  GerService2: { path: "GerService2", dataId: "15101805", title: "독어 관광정보 서비스", desc: "국내 관광정보 (독일어)", ops: LANG_OPS },
  FreService2: { path: "FreService2", dataId: "15101808", title: "불어 관광정보 서비스", desc: "국내 관광정보 (프랑스어)", ops: LANG_OPS },
  SpnService2: { path: "SpnService2", dataId: "15101811", title: "서어 관광정보 서비스", desc: "국내 관광정보 (스페인어)", ops: LANG_OPS },
  RusService2: { path: "RusService2", dataId: "15101831", title: "노어 관광정보 서비스", desc: "국내 관광정보 (러시아어)", ops: LANG_OPS },

  // ---- 특화 서비스 ----
  KorWithService2: {
    path: "KorWithService2", dataId: "15101897", title: "무장애 여행 정보",
    desc: "장애인·어르신·영유아 동반 여행을 위한 무장애 관광정보",
    ops: ["areaCode2", "categoryCode2", "areaBasedList2", "locationBasedList2", "searchKeyword2", "detailCommon2", "detailIntro2", "detailInfo2", "detailImage2", "detailWithTour2", "areaBasedSyncList2", "lclsSystmCode2", "ldongCode2"],
  },
  KorPetTourService2: {
    path: "KorPetTourService2", dataId: "15135102", title: "반려동물 동반여행 서비스",
    desc: "반려동물 동반 가능 관광지/숙박/음식점 등 정보",
    ops: ["areaCode2", "categoryCode2", "ldongCode2", "lclsSystmCode2", "areaBasedList2", "locationBasedList2", "searchKeyword2", "detailCommon2", "detailIntro2", "detailInfo2", "detailImage2", "detailPetTour2", "petTourSyncList2"],
  },
  GoCamping: {
    path: "GoCamping", dataId: "15101933", title: "고캠핑 정보 조회서비스",
    desc: "전국 캠핑장(야영장) 정보",
    ops: ["basedList", "locationBasedList", "searchList", "imageList", "basedSyncList"],
  },
  Odii: {
    path: "Odii", dataId: "15101971", title: "관광지 오디오 가이드 (오디)",
    desc: "전국 주요 관광지 오디오 가이드(음성·대본·사진) 정보",
    ops: ["themeBasedList", "themeLocationBasedList", "themeSearchList", "themeBasedSyncList", "storyBasedList", "storyLocationBasedList", "storySearchList", "storyBasedSyncList"],
  },
  Durunubi: {
    path: "Durunubi", dataId: "15101974", title: "두루누비 정보 서비스",
    desc: "코리아둘레길·걷기여행길 코스/길 정보",
    ops: ["courseList", "routeList"],
  },
  DataLabService: {
    path: "DataLabService", dataId: "15101972", title: "빅데이터 지역별 방문자수",
    desc: "한국관광 데이터랩 광역/기초지자체별 방문자수 (일 단위)",
    ops: ["metcoRegnVisitrDDList", "locgoRegnVisitrDDList"],
  },
  tursmService: {
    path: "tursmService", dataId: "15125070", title: "관광인 채용정보 서비스",
    desc: "관광전문인력포털 '관광인' 채용정보",
    ops: ["empmnInfoList", "empmnInfoDetail", "syncList", "code"],
  },
  TatsCnctrRateService: {
    path: "TatsCnctrRateService", dataId: "15128555", title: "관광지 집중률 방문자 추이 예측",
    desc: "지역별 관광지별 향후 30일 관광객 집중률·방문자 추이 예측",
    ops: ["tatsCnctrRatedList"],
  },
  LocgoHubTarService1: {
    path: "LocgoHubTarService1", dataId: "15128559", title: "기초지자체 중심 관광지 정보",
    desc: "기초지자체 중심 관광지(중심성 상위 100) 정보",
    ops: ["areaBasedList1"],
  },
  TarRlteTarService1: {
    path: "TarRlteTarService1", dataId: "15128560", title: "관광지별 연관 관광지 정보",
    desc: "중심관광지와 연결성이 높은 연관 관광지 정보",
    ops: ["areaBasedList1", "searchKeyword1"],
  },
  MdclTursmService: {
    path: "MdclTursmService", dataId: "15143913", title: "의료관광 정보",
    desc: "국내 의료관광 정보",
    ops: ["areaBasedList", "locationBasedList", "searchKeyword", "detailCommon", "detailIntro", "detailMdclTursm", "ldongCode", "mdclTursmSyncList"],
  },
  WellnessTursmService: {
    path: "WellnessTursmService", dataId: "15144030", title: "웰니스관광 정보",
    desc: "국내 웰니스(힐링·명상·스파·자연치유) 관광정보",
    ops: ["areaBasedList", "locationBasedList", "searchKeyword", "detailCommon", "detailIntro", "detailInfo", "detailImage", "ldongCode", "wellnessTursmSyncList"],
  },
  PhotoGalleryService1: {
    path: "PhotoGalleryService1", dataId: "15101914", title: "관광사진 정보",
    desc: "관광사진갤러리 콘텐츠(제목·촬영장소·촬영일 등)",
    ops: ["galleryList1", "galleryDetailList1", "gallerySearchList1", "gallerySyncDetailList1"],
  },
  PhokoAwrdService: {
    path: "PhokoAwrdService", dataId: "15145706", title: "관광공모전(사진) 수상작 정보",
    desc: "관광공모전 사진부문 수상작(제목·촬영일·촬영지·이미지)",
    ops: ["phokoAwrdList", "phokoAwrdSyncList", "ldongCode"],
  },
  AreaTarResDemService: {
    path: "AreaTarResDemService", dataId: "15152138", title: "지역별 관광 자원 수요",
    desc: "데이터랩 관광 자원 수요(관광 서비스 수요·문화 자원 수요) 지수",
    ops: ["areaTarSvcDemList", "areaCulResDemList"],
  },
  AreaTarDemDsService: {
    path: "AreaTarDemDsService", dataId: "15151868", title: "지역별 관광 수요 강도",
    desc: "데이터랩 관광 수요 강도(체류 강도·소비 강도) 지수",
    ops: ["areaTarSjrnDsList", "areaTarExpDsList"],
  },
  AreaTarDivService: {
    path: "AreaTarDivService", dataId: "15151365", title: "지역별 관광 다양성",
    desc: "데이터랩 관광 다양성(관광객·소비·국제적 다양성) 지수",
    ops: ["areaTouDivList", "areaExpDivList", "areaIntlDivList"],
  },
};

// resolve a user-supplied service identifier (registry key, language code, or raw path)
export function resolveService(service) {
  if (!service) return null;
  if (SERVICES[service]) return SERVICES[service].path;
  if (LANGUAGES[service]) return LANGUAGES[service];
  // allow raw path like "KorService2"
  return service;
}
