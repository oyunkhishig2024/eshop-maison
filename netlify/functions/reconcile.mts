// Netlify-ийн хуваарьт функц (vercel.json cron-ийн оронд): хугацаа дууссан hold, алдсан callback, үлдсэн и-мэйлийг гүйцээнэ.
// Зөвхөн published (production) deploy дээр хуваариар ажиллана; preview дээр ажиллахгүй.
import type { Config } from "@netlify/functions";

const reconcile = async () => {
  const { URL: site, CRON_SECRET: secret } = process.env;
  if (!site || !secret) {
    console.warn("[cron] URL эсвэл CRON_SECRET алга: алгаслаа");
    return;
  }
  const res = await fetch(`${site}/api/cron/reconcile`, { headers: { authorization: `Bearer ${secret}` } });
  console.log(`[cron] reconcile ${res.status}`);
};
export default reconcile;

export const config: Config = { schedule: "*/5 * * * *" };
