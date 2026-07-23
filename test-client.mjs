import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: "node",
  args: ["src/index.js"],
  env: { ...process.env },
});
const client = new Client({ name: "test", version: "1.0.0" }, { capabilities: {} });
await client.connect(transport);

const tools = await client.listTools();
console.log("TOOLS:", tools.tools.map((t) => t.name).join(", "));

async function call(name, args) {
  const r = await client.callTool({ name, arguments: args });
  const txt = r.content?.[0]?.text || "";
  console.log(`\n=== ${name}(${JSON.stringify(args)}) ===`);
  console.log(txt.slice(0, 600));
}

await call("area_code", { lang: "ko" });
await call("search_by_keyword", { keyword: "해운대", lang: "ko", numOfRows: 2 });
await call("gocamping_list", { mode: "based", numOfRows: 1 });
await call("call_tour_api", { service: "AreaTarDivService", operation: "areaTouDivList", params: { numOfRows: 1, pageNo: 1 } });

await client.close();
process.exit(0);
