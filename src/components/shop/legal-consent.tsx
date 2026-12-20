import Link from "next/link";

const LINK = "text-foreground underline underline-offset-4";

/** Товч дарахын өмнөх зөвшөөрлийн мөр. Шинэ цонхонд нээнэ: бөглөсөн форм алдагдахгүй. */
export function LegalConsent({ action, className }: { action: string; className?: string }) {
  return (
    <p className={className ?? "text-muted-foreground text-center text-xs leading-5"}>
      «{action}» товчийг дарснаар та{" "}
      <Link href="/legal/terms" target="_blank" className={LINK}>
        Үйлчилгээний нөхцөл
      </Link>
      ,{" "}
      <Link href="/legal/privacy" target="_blank" className={LINK}>
        Нууцлалын бодлого
      </Link>
      {" болон "}
      <Link href="/legal/shipping-returns" target="_blank" className={LINK}>
        Хүргэлт ба буцаалтын нөхцөл
      </Link>
      -ийг хүлээн зөвшөөрнө.
    </p>
  );
}
