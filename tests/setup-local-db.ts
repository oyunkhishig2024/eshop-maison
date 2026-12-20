// DATABASE_URL_TEST нь энгийн (Neon биш) локал Postgres бол Neon-ий WebSocket driver-ыг scripts/ci/ws-proxy.mjs руу чиглүүлнэ.
// Neon branch-ийн URL-д юу ч өөрчлөхгүй.
import { neonConfig } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL_TEST;
if (url && ["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
  const proxyPort = process.env.WS_PROXY_PORT ?? "5433";
  neonConfig.wsProxy = (host, port) => `127.0.0.1:${proxyPort}/v1?address=${host}:${port}`;
  neonConfig.useSecureWebSocket = false;
  neonConfig.pipelineTLS = false;
  neonConfig.pipelineConnect = false;
}
