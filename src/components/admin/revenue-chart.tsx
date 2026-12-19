"use client";

import { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMnt } from "@/lib/utils";

const config = { revenue: { label: "Орлого", color: "var(--caramel)" } } satisfies ChartConfig;

export function RevenueChart({ series }: { series: { day: string; revenue: number }[] }) {
  const [days, setDays] = useState<30 | 90>(30);
  const data = series.slice(-days);
  const total = data.reduce((sum, d) => sum + d.revenue, 0);
  return (
    <section className="bg-card rounded-2xl border p-5" aria-labelledby="revenue-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="revenue-title" className="font-heading text-xl">
            Орлого
          </h2>
          <p className="text-muted-foreground text-sm">
            Сүүлийн {days} хоногт {formatMnt(total)}
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Хугацаа">
          {([30, 90] as const).map((n) => (
            <Button key={n} size="sm" variant={days === n ? "default" : "outline"} className="rounded-full" aria-pressed={days === n} onClick={() => setDays(n)}>
              {n} хоног
            </Button>
          ))}
        </div>
      </div>
      <ChartContainer config={config} className="mt-4 h-64 w-full">
        <AreaChart data={data} margin={{ left: 4, right: 4, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={(day: string) => day.slice(5).replace("-", ".")} />
          <YAxis hide />
          <ChartTooltip
            content={<ChartTooltipContent labelFormatter={(day) => String(day).replaceAll("-", ".")} formatter={(value) => <span className="font-medium tabular-nums">{formatMnt(Number(value))}</span>} />}
          />
          <Area dataKey="revenue" type="monotone" stroke="var(--color-revenue)" fill="var(--color-revenue)" fillOpacity={0.15} strokeWidth={2} />
        </AreaChart>
      </ChartContainer>
    </section>
  );
}
