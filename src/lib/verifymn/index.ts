import "server-only";
import { env } from "@/lib/env";
import { liveClient, type VerifyClient } from "./client";
import { mockClient } from "./mock";
import { MOCK_CALLBACK_SECRET } from "./signature";

export const isMockPayments = env.VERIFY_MN_MODE === "mock";

export const verifyClient = (): VerifyClient => (isMockPayments ? mockClient() : liveClient(env.VERIFY_MN_API_KEY!));

export function callbackSecrets() {
  const secrets = [env.VERIFY_MN_CALLBACK_SECRET, env.VERIFY_MN_CALLBACK_SECRET_PREVIOUS].filter((s): s is string => !!s);
  return secrets.length || !isMockPayments ? secrets : [MOCK_CALLBACK_SECRET];
}
