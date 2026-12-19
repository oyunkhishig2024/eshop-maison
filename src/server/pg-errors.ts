/** Postgres-ийн unique хязгаарлалт зөрчигдсөн эсэх (23505), drizzle-ийн `cause`-ийг даган. */
export const isUniqueViolation = (e: unknown): boolean => {
  const error = e as { code?: string; cause?: unknown } | undefined;
  return error?.code === "23505" || (!!error?.cause && isUniqueViolation(error.cause));
};
