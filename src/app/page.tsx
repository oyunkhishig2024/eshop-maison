import { Logo } from "@/components/shop/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FREE_SHIPPING_MNT, STORE_TAGLINE } from "@/lib/constants";
import { formatMnt } from "@/lib/utils";

// 0-р үеийн түр хуудас: theme, фонт шалгах. 3-р үед жинхэнэ нүүр хуудсаар солино.
export default function Home() {
  return (
    <>
      <header className="mx-auto w-full max-w-7xl px-4 py-5">
        <Logo />
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-16">
        <p className="text-caramel text-sm font-medium tracking-widest uppercase">{STORE_TAGLINE}</p>
        <h1 className="font-heading mt-4 max-w-2xl text-5xl leading-tight tracking-tight">
          Өрөө бүрт <em>өөрийн</em> өнгө, үүр цайхаас үдэш хүртэл
        </h1>
        <p className="text-muted-foreground mt-4 max-w-xl">
          Гар урлалын ваар, ноолуур, ноосон хувцас. {formatMnt(FREE_SHIPPING_MNT)}-өөс дээш захиалгад хүргэлт үнэгүй.
        </p>
        <div className="mt-8 flex gap-3">
          <Button size="lg" className="rounded-full px-6">Бүх бараа үзэх</Button>
          <Button size="lg" variant="outline" className="rounded-full px-6">Бэлгийн санаа</Button>
        </div>
        <Card className="mt-12 max-w-sm rounded-2xl">
          <CardContent>
            <p className="font-heading text-xl">Үүлэн цагаан ваар</p>
            <p className="text-muted-foreground font-mono text-sm">ӨӨ ҮҮ өө үү · {formatMnt(240_000)}</p>
          </CardContent>
        </Card>
      </main>
      <footer className="dark bg-background text-foreground">
        <p className="text-muted-foreground mx-auto max-w-7xl px-4 py-10 text-sm">Төлбөрийг QPay (Verify.MN)-ээр аюулгүй төлнө</p>
      </footer>
    </>
  );
}
