import { Body, Container, Head, Hr, Html, Link, Preview, Section, Text } from "@react-email/components";
import { STORE_NAME, STORE_TAGLINE } from "@/lib/constants";

// Бүх и-мэйлийн нэг загвар. Өнгө нь дэлгүүрийн сэдэвтэй ойролцоо (cream, espresso, caramel), inline style.
export const color = { bg: "#faf6f0", card: "#fffdfa", text: "#2b211b", muted: "#7a6b5f", line: "#e8dfd3", caramel: "#b0814f", dark: "#2b211b" };
export const font = { sans: "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif", serif: "Georgia, 'Times New Roman', serif" };

export function EmailLayout({ preview, children, appUrl }: { preview: string; children: React.ReactNode; appUrl: string }) {
  return (
    <Html lang="mn">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: color.bg, margin: 0, padding: "32px 12px", fontFamily: font.sans, color: color.text }}>
        <Container style={{ maxWidth: 560, margin: "0 auto" }}>
          <Section style={{ padding: "0 8px 20px" }}>
            <Link href={appUrl} style={{ fontFamily: font.serif, fontSize: 26, color: color.text, textDecoration: "none" }}>
              {STORE_NAME}
            </Link>
          </Section>
          <Section style={{ backgroundColor: color.card, border: `1px solid ${color.line}`, borderRadius: 16, padding: "32px 28px" }}>{children}</Section>
          <Section style={{ padding: "20px 8px" }}>
            <Text style={{ margin: 0, fontSize: 12, lineHeight: "18px", color: color.muted }}>
              {STORE_NAME} · {STORE_TAGLINE}
            </Text>
            <Hr style={{ borderColor: color.line, margin: "12px 0" }} />
            <Text style={{ margin: 0, fontSize: 12, lineHeight: "18px", color: color.muted }}>
              Энэ и-мэйлийг таны захиалгын талаар автоматаар илгээсэн. Асуух зүйл байвал{" "}
              <Link href={`${appUrl}/legal/shipping-returns`} style={{ color: color.muted }}>
                хүргэлт, буцаалтын нөхцөл
              </Link>{" "}
              хуудсыг үзнэ үү.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export const h1 = { margin: "0 0 12px", fontFamily: font.serif, fontSize: 26, lineHeight: "32px", fontWeight: 400, color: color.text } as const;
export const p = { margin: "0 0 16px", fontSize: 15, lineHeight: "24px", color: color.text } as const;
export const small = { margin: 0, fontSize: 13, lineHeight: "20px", color: color.muted } as const;
export const button = { display: "inline-block", backgroundColor: color.dark, color: color.bg, borderRadius: 999, padding: "12px 24px", fontSize: 14, textDecoration: "none" } as const;
