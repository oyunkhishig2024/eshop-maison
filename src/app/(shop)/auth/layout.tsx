import { ShoppingBagIcon } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { Logo } from "@/components/shop/logo";

export const metadata: Metadata = { robots: { index: false } };

export default function AuthLayout({ children }: LayoutProps<"/auth">) {
  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-10 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-16">
      <div className="bg-muted relative hidden min-h-[40rem] overflow-hidden rounded-2xl lg:block">
        <Image
          src="/images/l-cove-boucle-lounge-chair.jpg"
          alt="Маалинган хөшигний дэргэдэх букле сандал"
          fill
          sizes="(min-width: 1280px) 600px, 50vw"
          className="object-cover"
          loading="eager"
        />
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 to-transparent p-10 pt-32 text-white">
          <p className="font-heading max-w-sm text-3xl leading-tight italic">Цөөн, гэхдээ амьдралд чинь үнэхээр хэрэгтэй эдлэл.</p>
        </div>
      </div>
      <div className="flex flex-col justify-center lg:py-10">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="mb-10" />
          {children}
          <p className="bg-secondary text-muted-foreground mt-8 flex gap-3 rounded-xl p-4 text-xs leading-5">
            <ShoppingBagIcon className="text-caramel mt-0.5 size-4 shrink-0" />
            Төлбөр төлөхөд бүртгэл хэрэгтэй. Сагсанд хийсэн бараа нэвтрэхэд хэвээр үлдэнэ.
          </p>
        </div>
      </div>
    </div>
  );
}
