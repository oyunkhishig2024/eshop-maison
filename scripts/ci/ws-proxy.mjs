// Тест зориулалттай WebSocket → TCP гүүр. @neondatabase/serverless-ийн Pool зөвхөн WebSocket-аар ярьдаг тул
// энгийн Postgres (CI, локал) руу холбохад хэрэгтэй. Neon-ий wsproxy-тэй ижил протокол: /v1?address=host:port.
// Зөвхөн 127.0.0.1-д сонсож, зөвхөн PG_ALLOW (default localhost:5432) хаяг руу холбоно.
import net from "node:net";
import { WebSocketServer } from "ws";

const listen = Number(process.env.WS_PROXY_PORT ?? 5433);
const allow = process.env.PG_ALLOW ?? "localhost:5432";

const wss = new WebSocketServer({ host: "127.0.0.1", port: listen, path: "/v1" });

wss.on("connection", (ws, req) => {
  const address = new URL(req.url ?? "", "http://x").searchParams.get("address");
  if (address !== allow) return ws.close(1008, "address not allowed");
  const [host, port] = address.split(":");
  const tcp = net.connect(Number(port), host);
  tcp.on("data", (d) => ws.send(d));
  tcp.on("close", () => ws.close());
  tcp.on("error", () => ws.close(1011, "upstream error"));
  ws.on("message", (d) => tcp.write(d));
  ws.on("close", () => tcp.destroy());
  ws.on("error", () => tcp.destroy());
});

console.log(`ws-proxy: 127.0.0.1:${listen}/v1 -> ${allow}`);
