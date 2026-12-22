// Худалдагч НӨАТ-ын төлөгч эсэх. NEXT_PUBLIC_: client component-д ч (сагс, төлбөрийн хуудас) хэрэгтэй тул build үед шигтгэгдэнэ.
// Хувь хүн, НӨАТ төлөгч биш бол false (default): үнэд НӨАТ байхгүй, НӨАТ-ын мөр, тэмдэглэл гарахгүй.
// Литерал `process.env.NEXT_PUBLIC_VAT_PAYER` гэж бичих ёстой: Next зөвхөн ийм бичлэгийг утгаар нь орлуулдаг.
export const VAT_PAYER = process.env.NEXT_PUBLIC_VAT_PAYER === "true";

/** Үнэд багтсан НӨАТ: нийт дүнгийн 1/11. Төлөгч биш бол 0. */
export const vatIncluded = (totalMnt: number, vatPayer = VAT_PAYER) => (vatPayer ? Math.round(totalMnt / 11) : 0);

/** Үнийн доорх тэмдэглэл. Төлөгч биш бол хоосон. */
export const VAT_NOTE = VAT_PAYER ? "Үнэд НӨАТ багтсан." : "";
