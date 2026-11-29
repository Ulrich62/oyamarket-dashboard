"use client";

import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { formatXOF, ORDER_STATUS_CONFIG } from "@/lib/constants";
import { OrderStatus } from "@prisma/client";

// ─── Revenue Area Chart ───────────────────────────────────────────────────────

interface RevenueChartProps {
  data: { date: string; revenue: number; orders: number }[];
}

export function RevenueChart({ data }: RevenueChartProps) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.2} />
            <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line-soft)" />
        <XAxis
          dataKey="date"
          tick={{ fill: "var(--color-ink-4)", fontSize: 11, fontFamily: "JetBrains Mono" }}
          tickFormatter={(v) =>
            new Date(v).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })
          }
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: "var(--color-ink-4)", fontSize: 11, fontFamily: "JetBrains Mono" }}
          tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
          axisLine={false}
          tickLine={false}
          width={36}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "var(--color-surface)",
            border: "1px solid var(--color-line)",
            borderRadius: "12px",
            fontSize: 12,
          }}
          labelStyle={{ color: "var(--color-ink-3)" }}
          itemStyle={{ color: "var(--color-accent)" }}
          formatter={(v) => [formatXOF(Number(v)), "CA encaissé"]}
          labelFormatter={(l) =>
            new Date(String(l)).toLocaleDateString("fr-FR", {
              weekday: "short",
              day: "2-digit",
              month: "short",
            })
          }
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke="var(--color-accent)"
          strokeWidth={2}
          fill="url(#revenueGrad)"
          dot={false}
          activeDot={{ r: 4, fill: "var(--color-accent)" }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── Funnel Bar Chart ─────────────────────────────────────────────────────────

interface FunnelChartProps {
  data: { name: string; value: number }[];
}

export function FunnelChart({ data }: FunnelChartProps) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line-soft)" />
        <XAxis
          dataKey="name"
          tick={{ fill: "var(--color-ink-4)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: "var(--color-ink-4)", fontSize: 11, fontFamily: "JetBrains Mono" }}
          axisLine={false}
          tickLine={false}
          width={30}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "var(--color-surface)",
            border: "1px solid var(--color-line)",
            borderRadius: "12px",
            fontSize: 12,
          }}
          itemStyle={{ color: "var(--color-ink)" }}
          cursor={{ fill: "var(--color-bg-elev-2)" }}
        />
        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
          {data.map((_, idx) => {
            const colors =
              data.length === 4
                ? ["#38bdf8", "#818cf8", "#22c55e", "var(--color-accent)"]
                : ["#818cf8", "#22c55e", "var(--color-accent)"];
            return <Cell key={idx} fill={colors[idx] || "var(--color-accent)"} />;
          })}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Status Pie Chart ─────────────────────────────────────────────────────────

const STATUS_COLORS: Partial<Record<OrderStatus, string>> = {
  NEW: "#3b82f6",
  PENDING_CONFIRMATION: "#eab308",
  CONFIRMED: "#22c55e",
  SHIPPED: "#a855f7",
  DELIVERED: "var(--color-accent)",
  FAILED_DELIVERY: "#ef4444",
  CANCELED: "#8f958f",
  UNREACHABLE: "#f97316",
};

interface StatusPieProps {
  data: { status: OrderStatus; count: number }[];
}

export function StatusPie({ data }: StatusPieProps) {
  const chartData = data.map((d) => ({
    name: ORDER_STATUS_CONFIG[d.status].label,
    value: d.count,
    color: STATUS_COLORS[d.status] ?? "#71717a",
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie
          data={chartData}
          cx="50%"
          cy="50%"
          innerRadius={55}
          outerRadius={85}
          paddingAngle={3}
          dataKey="value"
        >
          {chartData.map((entry, idx) => (
            <Cell key={idx} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{
            backgroundColor: "var(--color-surface)",
            border: "1px solid var(--color-line)",
            borderRadius: "12px",
            fontSize: 12,
          }}
          itemStyle={{ color: "var(--color-ink)" }}
          formatter={(v, n) => [Number(v), String(n)]}
        />
        <Legend
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: "11px", color: "var(--color-ink-4)" }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}
