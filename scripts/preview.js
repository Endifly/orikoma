import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1360, height: 940 } });
await p.goto("http://127.0.0.1:4173");
await p.screenshot({ path: "/tmp/ori.png" });
await b.close();
