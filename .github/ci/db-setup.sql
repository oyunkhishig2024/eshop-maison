-- CI-ийн түр Postgres-д л ажиллуулна. Жинхэнэ Neon-д ХЭЗЭЭ Ч ажиллуулахгүй: neon_auth нь Neon Auth-ийнх.
-- Тестэд хэрэгтэй хамгийн бага хэлбэр: хэрэглэгчийн хүснэгт (FK), нэг ангилал.
CREATE SCHEMA IF NOT EXISTS neon_auth;
CREATE TABLE IF NOT EXISTS neon_auth."user" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  "emailVerified" boolean NOT NULL DEFAULT false,
  role text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
