/** Бүтэцлэгдсэн өгөгдөл. `<`-г unicode болгож, өгөгдөл доторх `</script>` хуудсыг эвдэхээс сэргийлнэ. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
