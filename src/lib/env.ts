import "server-only";
import { parseEnv } from "./env-schema";

// Анх import хийхэд шалгана: дутуу утга эхний API дуудлага дээр биш, шууд унана.
// Эдгээрийг нэрээр нь бичих ёстой: Next зөвхөн ийм бичлэгийг build үед утгаар нь орлуулдаг.
export const env = parseEnv({ ...process.env, NETLIFY_CONTEXT: process.env.NETLIFY_CONTEXT, NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL, DEMO_MODE: process.env.DEMO_MODE });
