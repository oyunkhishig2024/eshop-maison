// e2e: stylist-ийг mock горимд (OpenAI, Fingerprint-гүй) build хийж ажиллуулна. Горим build үед шийдэгддэг.
import { spawnSync } from "node:child_process";

process.env.STYLIST_MODE = "mock";
process.env.VERIFY_MN_MODE = "mock"; // .env-д live байсан ч e2e бодит Verify.MN руу яваагүй (бодит мөнгө)
process.env.SHOW_MOCK_AI = "true"; // зургаар хайх зэрэг жишээ контент (production-д хэзээ ч харагдахгүй)
for (const args of [["next", "build"], ["playwright", "test", ...process.argv.slice(2)]]) {
  const result = spawnSync("npx", args, { stdio: "inherit", shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
