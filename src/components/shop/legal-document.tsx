import Link from "next/link";
import { Eyebrow } from "@/components/shop/section-heading";
import { LEGAL_DOCS, LEGAL_DRAFT_NOTICE, LEGAL_SLUGS, type LegalSlug } from "@/lib/legal";
import { cn } from "@/lib/utils";

export function LegalDocument({ slug }: { slug: LegalSlug }) {
  const doc = LEGAL_DOCS[slug];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
      <Eyebrow>Тусламж, нөхцөл</Eyebrow>
      <h1 className="font-heading mt-3 text-4xl tracking-tight sm:text-5xl">{doc.title}</h1>
      <p className="text-muted-foreground mt-4">{doc.summary}</p>

      <p role="note" className="bg-secondary text-muted-foreground mt-8 rounded-xl p-4 text-sm leading-6">
        {LEGAL_DRAFT_NOTICE}
      </p>

      <nav aria-label="Нөхцөлийн хуудсууд" className="mt-8 flex flex-wrap gap-2 text-sm">
        {LEGAL_SLUGS.map((s) => (
          <Link
            key={s}
            href={`/legal/${s}`}
            aria-current={s === slug ? "page" : undefined}
            className={cn("rounded-full border px-4 py-1.5 transition-colors", s === slug ? "bg-foreground text-background border-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {LEGAL_DOCS[s].title}
          </Link>
        ))}
      </nav>

      <div className="mt-12 space-y-10">
        {doc.blocks.map((b) => (
          <section key={b.heading} className="space-y-3">
            <h2 className="font-heading text-2xl tracking-tight">{b.heading}</h2>
            {b.paragraphs?.map((p) => (
              <p key={p} className="text-muted-foreground leading-7">
                {p}
              </p>
            ))}
            {b.items && (
              <ul className="text-muted-foreground list-disc space-y-2 pl-5 leading-7">
                {b.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
