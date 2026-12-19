import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-4 px-4 py-8" aria-busy="true">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-8 w-full max-w-md rounded-full" />
      <Skeleton className="h-96 rounded-2xl" />
    </main>
  );
}
