import "server-only";
import { parseEnv } from "./env-schema";

// Анх import хийхэд шалгана: дутуу утга эхний API дуудлага дээр биш, шууд унана.
// NETLIFY_CONTEXT-ийг нэрээр нь бичих ёстой: Next зөвхөн ийм бичлэгийг build үед утгаар нь орлуулдаг.
export const env = parseEnv({ ...process.env, NETLIFY_CONTEXT: process.env.NETLIFY_CONTEXT });
