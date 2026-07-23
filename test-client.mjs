import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({ command: "node", args: ["src/index.js"], env: { ...process.env } });
const client = new Client({ name: "test", version: "1.0.0" }, { capabilities: {} });
await client.connect(transport);

const tools = await client.listTools();
console.log(`TOOLS (${tools.tools.length}):`, tools.tools.map((t) => t.name).join(", "));

async function call(name, args) {
  const r = await client.callTool({ name, arguments: args });
  const o = JSON.parse(r.content[0].text);
  const summary = o.ok
    ? `ok count=${o.count} total=${o.totalCount ?? "-"} first=${JSON.stringify(Object.fromEntries(Object.entries(o.items[0] || {}).slice(0, 3)))}`
    : `ERR ${o.resultCode ?? o.error ?? ""} ${o.resultMsg ?? ""}`;
  console.log(`\n• ${name}(${JSON.stringify(args)})\n  → ${summary}`);
}

await call("search_by_keyword", { keyword: "해운대", numOfRows: 2 });
await call("area_based_list", { areaCode: "1", contentTypeId: "15", numOfRows: 2 });
await call("location_based_list", { mapX: 126.978, mapY: 37.566, radius: 1000, numOfRows: 2 });
await call("gocamping_list", { mode: "search", keyword: "설악", numOfRows: 2 });
await call("walking_trails", { kind: "course", numOfRows: 2 });
await call("audio_guides", { kind: "story", mode: "based", numOfRows: 2 });
await call("wellness_list", { mode: "keyword", keyword: "스파", numOfRows: 2 });
await call("photo_gallery", { mode: "search", keyword: "가을", numOfRows: 2 });
await call("job_postings", { mode: "list", numOfRows: 2 });
await call("call_tour_api", { service: "AreaTarDivService", operation: "areaTouDivList", params: { areaCd: "11", signguCd: "11110", baseYm: "202401", numOfRows: 2 } });
await call("search_by_keyword", { keyword: "존재하지않는키워드zzzq", numOfRows: 1 });

await client.close();
process.exit(0);
