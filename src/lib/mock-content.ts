import "server-only";
import { env } from "@/lib/env";

/** Зохиомол сэтгэгдэл, AI дүгнэлт зэргийг харуулах эсэх. Production-д тохиргооноос үл хамааран нуугдана. */
export const showMockContent = env.SHOW_MOCK_AI && env.VERCEL_ENV !== "production";
