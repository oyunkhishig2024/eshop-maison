import "server-only";
import { parseEnv } from "./env-schema";

// Анх import хийхэд шалгана: дутуу утга эхний API дуудлага дээр биш, шууд унана.
export const env = parseEnv(process.env);
