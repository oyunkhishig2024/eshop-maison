# Maison

Verify.MN (QPay + eBarimt) төлбөртэй, нэг брэндийн онлайн дэлгүүр.

```bash
cp .env.example .env   # утгаа өөрөө бөглөнө
npm install
npm run db:migrate
npm run db:seed      # дахин ачаалах: npm run db:seed -- --reset
npm run dev
```

Шалгах: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Тест

- `npm test`: unit тест. `DATABASE_URL_TEST` байхгүй бол `tests/db/*` алгасагдана.
- DB тест (төлбөр, буцаалт, нөөцийн race, и-мэйл): Neon-ий `test` branch эсвэл түр локал Postgres дээр. Түр Postgres дээр:
  ```bash
  psql "$U" -f .github/ci/db-setup.sql && for f in drizzle/0*.sql; do psql "$U" -f "$f"; done && psql "$U" -f .github/ci/db-seed.sql
  node scripts/ci/ws-proxy.mjs &      # Neon driver WebSocket-аар ярьдаг: энгийн Postgres руу гүүр (default 5433 -> localhost:5432)
  DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/postgres" npm test
  ```
  CI яг үүнийг хийдэг (`.github/workflows/ci.yml`). `DATABASE_URL_TEST` хөгжүүлэлтийн DB-тэй ижил хост бол тест ажиллахаас татгалзана.
- `npm run test:e2e`: Playwright, хөгжүүлэлтийн DB дээр (CI-д ажилладаггүй).
- `npm run preflight`: production env-ийн шалгалт (нэр л хэвлэнэ). Гаргахын өмнөх жагсаалт: [docs/production-checklist.md](docs/production-checklist.md).
