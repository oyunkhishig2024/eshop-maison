import "server-only";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { env } from "@/lib/env";
import * as schema from "./schema";

// Аппын урсгал pooled URL-ээр; transaction ажиллахын тулд WebSocket Pool.
export const db = drizzle({ client: new Pool({ connectionString: env.DATABASE_URL }), schema });
