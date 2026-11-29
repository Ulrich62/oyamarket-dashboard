import { getDashboardKPIs, getOrdersOverTime, getStatusBreakdown, type PeriodFilter } from "@/lib/actions/analytics";
import { getCurrentMemberContext } from "@/lib/actions/store-context";
import { redirect } from "next/navigation";
import { RevenueChart, FunnelChart, StatusPie } from "@/components/analytics/charts";
import { formatXOF } from "@/lib/constants";
import Link from "next/link";
import {
  TrendingUp,
  ShoppingCart,
  Percent,
  AlertCircle,
  Plus,
  Package,
  ChartColumn,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PERIODS: { value: PeriodFilter; label: string }[] = [
  { value: "today", label: "Aujourd'hui" },
  { value: "7d", label: "7 jours" },
  { value: "30d", label: "30 jours" },
];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  let context;
  try {
    context = await getCurrentMemberContext();
  } catch {
    context = null;
  }

  if (context?.role === "DELIVERY") {
    redirect("/orders");
  }

  const params = await searchParams;
  const period = (params?.period ?? "30d") as PeriodFilter;

  const [kpis, chartData, statusBreakdown] = await Promise.all([
    getDashboardKPIs(period),
    getOrdersOverTime(period),
    getStatusBreakdown(period),
  ]);

  const funnelData = [
    { name: "Visiteurs", value: kpis.funnel.visitors },
    { name: "Leads", value: kpis.funnel.leads },
    { name: "Confirmées", value: kpis.funnel.confirmed },
    { name: "Livrées", value: kpis.funnel.delivered },
  ];

  const KPI_CARDS = [
    { label: "CA encaissé", value: formatXOF(kpis.revenue), icon: TrendingUp, tone: "text-accent bg-accent/12" },
    { label: "Taux de closing", value: `${kpis.closingRate}%`, icon: Percent, tone: "text-green-400 bg-green-400/12" },
    { label: "Commandes", value: kpis.totalOrders.toLocaleString("fr-FR"), icon: ShoppingCart, tone: "text-blue-400 bg-blue-400/12" },
    { label: "Livrées", value: kpis.deliveredCount.toLocaleString("fr-FR"), icon: Package, tone: "text-purple-400 bg-purple-400/12" },
  ];

  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? "30 jours";

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* En-tête + période */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">Accueil</h1>
          <p className="mt-1 text-sm text-ink-3">Votre activité sur {periodLabel.toLowerCase()}</p>
        </div>
        <nav aria-label="Période" className="flex items-center gap-1 rounded-2xl border border-line bg-bg-elev p-1">
          {PERIODS.map((p) => (
            <Link
              key={p.value}
              href={`/?period=${p.value}`}
              aria-current={period === p.value ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center whitespace-nowrap rounded-xl px-3 text-[13px] font-medium",
                period === p.value ? "bg-ink text-bg shadow-card" : "text-ink-3 hover:bg-bg-elev-2 hover:text-ink"
              )}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* Action requise : la chose la plus utile de l'écran, donc en premier */}
      {kpis.pendingAction > 0 ? (
        <Link
          href="/orders"
          className="group flex items-center gap-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 sm:p-5"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-ink">
              {kpis.pendingAction} commande{kpis.pendingAction > 1 ? "s" : ""} à traiter
            </p>
            <p className="text-[13px] text-ink-3">Nouvelles, en attente de confirmation ou injoignables.</p>
          </div>
          <span className="hidden shrink-0 items-center gap-1 text-[13px] font-semibold text-amber-400 sm:inline-flex">
            Traiter
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-amber-400 sm:hidden" aria-hidden="true" />
        </Link>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-bg-elev p-4 text-[14px] text-ink-3">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          Aucune commande en attente. Tout est à jour.
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {KPI_CARDS.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="flex flex-col gap-3 rounded-2xl border border-line bg-bg-elev p-4 shadow-card sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-ink-3">{label}</span>
              <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", tone)}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="truncate font-mono text-xl font-bold tracking-tight text-ink sm:text-[28px]">{value}</p>
          </div>
        ))}
      </div>

      {/* Actions rapides */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/orders/new"
          className="group flex items-center gap-3 rounded-2xl border border-line bg-bg-elev p-3.5 shadow-card hover:border-accent/40 sm:p-4"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink">
            <Plus className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-ink">Nouvelle commande</span>
            <span className="hidden text-xs text-ink-4 sm:block">Appel entrant, commande manuelle</span>
          </span>
        </Link>
        <Link
          href="/products/new"
          className="group flex items-center gap-3 rounded-2xl border border-line bg-bg-elev p-3.5 shadow-card hover:border-accent/40 sm:p-4"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bg-elev-2 text-ink-2">
            <Package className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-ink">Nouveau produit</span>
            <span className="hidden text-xs text-ink-4 sm:block">Ajouter au catalogue</span>
          </span>
        </Link>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Revenue Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-line bg-bg-elev p-4 shadow-card sm:p-6">
          <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
            <div>
              <p className="text-[13px] font-medium text-ink-3">
                CA encaissé
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-ink sm:text-2xl">
                {formatXOF(kpis.revenue)}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-green-400">
              <span className="w-2 h-2 rounded-full bg-green-400" aria-hidden="true" />
              {kpis.deliveredCount} livraison{kpis.deliveredCount !== 1 ? "s" : ""}
            </div>
          </div>
          {chartData.length > 0 ? (
            <RevenueChart data={chartData} />
          ) : (
            <div className="h-[220px] flex items-center justify-center">
              <p className="text-ink-4 text-sm">Aucune donnée sur la période</p>
            </div>
          )}
        </div>

        {/* Status Breakdown */}
        <div className="rounded-2xl border border-line bg-bg-elev p-4 shadow-card sm:p-6">
          <p className="mb-6 text-[13px] font-medium text-ink-3">
            Répartition des statuts
          </p>
          {statusBreakdown.length > 0 ? (
            <StatusPie data={statusBreakdown} />
          ) : (
            <div className="h-[220px] flex items-center justify-center">
              <p className="text-ink-4 text-sm text-center">Aucune commande sur la période</p>
            </div>
          )}
        </div>
      </div>

      {/* Funnel */}
      <div className="rounded-2xl border border-line bg-bg-elev p-4 shadow-card sm:p-6">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
          <div>
            <p className="text-[13px] font-medium text-ink-3">
              Funnel de conversion
            </p>
            <p className="text-xs sm:text-sm text-ink-3 mt-1">
              Visiteurs → Leads → Confirmations → Livraisons
            </p>
          </div>
          <Link
            href="/analytics"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-ink-3 hover:bg-bg-elev-2 hover:text-ink"
          >
            <ChartColumn className="w-3.5 h-3.5" />
            Analytics complet
          </Link>
        </div>

        <div className="grid grid-cols-4 gap-2 sm:gap-4 mb-6">
          {funnelData.map((item, i) => (
            <div key={item.name} className="text-center">
              <p className="text-lg sm:text-3xl font-bold text-ink">{item.value.toLocaleString("fr-FR")}</p>
              <p className="text-[11px] sm:text-xs text-ink-4 mt-1 truncate">{item.name}</p>
              {i > 0 && funnelData[i - 1].value > 0 ? (
                <p className="text-[11px] text-green-400 font-mono mt-0.5">
                  {Math.round((item.value / funnelData[i - 1].value) * 100)}%
                </p>
              ) : (
                <p className="text-[11px] text-ink-4 font-mono mt-0.5">{i === 0 ? "100%" : "-"}</p>
              )}
            </div>
          ))}
        </div>

        <FunnelChart data={funnelData} />
      </div>
    </div>
  );
}
