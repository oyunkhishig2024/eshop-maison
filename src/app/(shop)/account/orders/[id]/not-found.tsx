import Link from "next/link";

export default function OrderNotFound() {
  return (
    <div className="py-10 text-center">
      <h1 className="font-heading text-3xl font-medium">Захиалга олдсонгүй</h1>
      <Link href="/account/orders" className="mt-4 inline-block underline underline-offset-4">
        Миний захиалга руу буцах
      </Link>
    </div>
  );
}
