// Checkout-ийн цэвэр дүрэм: client form, server action хоёрт ижил.
import { z } from "zod";
import { standardShippingMnt } from "@/lib/cart";
import { EXPRESS_SHIPPING_MNT } from "@/lib/constants";

export const HOLD_MINUTES = 30;
/** QPay нэхэмжлэхийн зөвшөөрөгдөх дүн. */
export const MIN_INVOICE_MNT = 100;
export const MAX_INVOICE_MNT = 100_000_000;

export const CITY = "Улаанбаатар";
export const DISTRICTS = ["Баянгол", "Баянзүрх", "Сонгинохайрхан", "Сүхбаатар", "Хан-Уул", "Чингэлтэй", "Налайх", "Багануур", "Багахангай"] as const;

const digits = (n: number, message: string) => z.string().trim().regex(new RegExp(`^\\d{${n}}$`), message);

export const checkoutSchema = z
  .object({
    name: z.string().trim().min(2, "Нэрээ оруулна уу").max(80),
    phone: digits(8, "8 оронтой утасны дугаар оруулна уу"),
    district: z.enum(DISTRICTS, "Дүүргээ сонгоно уу"),
    khoroo: z.string().trim().regex(/^\d{1,2}$/, "Хорооны дугаар оруулна уу"),
    detail: z.string().trim().min(5, "Хаягаа дэлгэрэнгүй бичнэ үү").max(300),
    shippingMethod: z.enum(["standard", "express"]),
    receipt: z.enum(["citizen", "organization"]),
    consumerNo: z.union([z.literal(""), digits(8, "eBarimt-ын 8 оронтой дугаар")]).default(""),
    customerRegNo: z.string().trim().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.receipt === "organization" && !/^\d{7}$/.test(v.customerRegNo)) ctx.addIssue({ code: "custom", path: ["customerRegNo"], message: "Байгууллагын 7 оронтой регистр" });
  });

export type CheckoutInput = z.infer<typeof checkoutSchema>;

/** Үнэд НӨАТ багтсан тул татвар нь нийт дүнгийн 1/11. */
export function orderTotals(subtotalMnt: number, method: "standard" | "express") {
  const shippingMnt = method === "express" ? EXPRESS_SHIPPING_MNT : standardShippingMnt(subtotalMnt);
  const totalMnt = subtotalMnt + shippingMnt;
  return { subtotalMnt, shippingMnt, totalMnt, taxMnt: Math.round(totalMnt / 11) };
}
