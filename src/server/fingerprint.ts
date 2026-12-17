import "server-only";
import { FingerprintServerApiClient, Region } from "@fingerprint/node-sdk";
import { env } from "@/lib/env";

const REGIONS = { us: Region.Global, eu: Region.EU, ap: Region.AP };

/** Secret key тохируулаагүй бол null. Browser талын agent-тай ижил region-ийг ашиглана. */
export function fingerprintServer() {
  const apiKey = env.FINGERPRINT_SECRET_API_KEY;
  if (!apiKey) return null;
  return new FingerprintServerApiClient({ apiKey, region: REGIONS[env.NEXT_PUBLIC_FINGERPRINT_REGION] });
}
