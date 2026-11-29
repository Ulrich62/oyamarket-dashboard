import { getOrders } from "@/lib/actions/orders";
import { getDeliveryAgents, getCurrentUserRole } from "@/lib/actions/team";
import { formatXOF, formatDate, ORDER_STATUS_CONFIG } from "@/lib/constants";
import { OrderStatus } from "@prisma/client";
import Link from "next/link";
import { Plus, ShoppingCart, Phone, MapPin, MessageCircle, ChevronRight, Truck, Clock, StickyNote, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { cn, formatWhatsAppPhone } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Onglets = étapes du pipeline COD, dans l'ordre où l'équipe les traite.
 * Les statuts individuels restent accessibles via `?status=<STATUT>` (liens existants).
 */
const PIPELINE: { key: string; label: string; statuses: OrderStatus[] | null; tone?: "warn" }[] = [
  { key: "TO_PROCESS", label: "À traiter", statuses: ["NEW", "PENDING_CONFIRMATION", "UNREACHABLE"], tone: "warn" },
  { key: "TO_SHIP", label: "À expédier", statuses: ["CONFIRMED"] },
  { key: "IN_DELIVERY", label: "En livraison", statuses: ["SHIPPED"] },
  { key: "DELIVERED", label: "Livrées", statuses: ["DELIVERED"] },
  { key: "ISSUES", label: "Échecs & annulées", statuses: ["FAILED_DELIVERY", "CANCELED"] },
  { key: "ALL", label: "Toutes", statuses: null },
];

const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "");

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const params = await searchParams;
  const rawStatus = params?.status;
  const q = (params?.q || "").trim();

  // Toutes les commandes : compteurs complets et stables
  const [allOrders, deliveryAgents, userContext] = await Promise.all([
    getOrders(),
    getDeliveryAgents(),
    getCurrentUserRole(),
  ]);

  const isDeliveryUser = userContext?.role === "DELIVERY";
  const activeKey = rawStatus || (isDeliveryUser ? "ALL" : "TO_PROCESS");

  const agentMap = new Map(deliveryAgents.map((a) => [a.userId, a.user.name || a.user.email || "Livreur"]));

  const counts = allOrders.reduce((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const pipeline = isDeliveryUser
    ? PIPELINE.filter((p) => ["IN_DELIVERY", "DELIVERED", "ISSUES", "ALL"].includes(p.key))
    : PIPELINE;
  const countFor = (statuses: OrderStatus[] | null) =>
    statuses ? statuses.reduce((n, s) => n + (counts[s] || 0), 0) : allOrders.length;

  const activeTab = pipeline.find((p) => p.key === activeKey);
  const singleStatus = !activeTab && activeKey in ORDER_STATUS_CONFIG ? (activeKey as OrderStatus) : null;
  const toProcessCount = countFor(PIPELINE[0].statuses);

  // Filtre statut puis recherche (nom, téléphone, quartier, n° de commande)
  let orders = allOrders;
  if (activeTab?.statuses) orders = orders.filter((o) => activeTab.statuses!.includes(o.status));
  else if (singleStatus) orders = orders.filter((o) => o.status === singleStatus);

  if (q) {
    const nq = normalize(q);
    orders = orders.filter((o) =>
      [o.customerName, o.customerPhone, o.quartier || "", o.customerCity || "", o.id, o.id.slice(-6)]
        .some((field) => normalize(field).includes(nq))
    );
  }

  const tabHref = (key: string, keepQuery = true) => {
    const sp = new URLSearchParams();
    if (key !== (isDeliveryUser ? "ALL" : "TO_PROCESS")) sp.set("status", key);
    if (q && keepQuery) sp.set("q", q);
    const s = sp.toString();
    return s ? `/orders?${s}` : "/orders";
  };

  return (
    <div className="flex flex-col gap-5">
      {/* En-tête */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
            {isDeliveryUser ? "Mes livraisons" : "Commandes"}
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            {!isDeliveryUser && toProcessCount > 0 ? (
              <>
                <span className="font-semibold text-amber-400">{toProcessCount} à traiter</span>
                <span> · {allOrders.length} au total</span>
              </>
            ) : (
              <>
                {allOrders.length} {isDeliveryUser ? "course" : "commande"}
                {allOrders.length !== 1 ? "s" : ""}
                {isDeliveryUser && ` assignée${allOrders.length !== 1 ? "s" : ""}`}
              </>
            )}
          </p>
        </div>
        {!isDeliveryUser && (
          <Link href="/orders/new">
            <Button icon={<Plus className="h-4 w-4" />}>
              <span className="hidden sm:inline">Nouvelle commande</span>
              <span className="sm:hidden">Créer</span>
            </Button>
          </Link>
        )}
      </div>

      {/* Recherche active */}
      {q && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-bg-elev px-3.5 py-2.5 text-sm">
          <span className="flex min-w-0 items-center gap-2 text-ink-2">
            <Search className="h-4 w-4 shrink-0 text-ink-4" aria-hidden="true" />
            <span className="truncate">
              {orders.length} résultat{orders.length !== 1 ? "s" : ""} pour « <strong className="text-ink">{q}</strong> »
            </span>
          </span>
          <Link
            href={tabHref(activeKey, false)}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-ink-3 hover:bg-bg-elev-2 hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Effacer
          </Link>
        </div>
      )}

      {/* Onglets du pipeline */}
      <nav aria-label="Filtrer par étape" className="-mx-4 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:px-0">
        <ul className="flex min-w-max gap-1 rounded-2xl border border-line bg-bg-elev p-1 sm:min-w-0 sm:w-fit">
          {pipeline.map((tab) => {
            const active = activeTab?.key === tab.key;
            const n = countFor(tab.statuses);
            return (
              <li key={tab.key}>
                <Link
                  href={tabHref(tab.key)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-[13px] font-medium",
                    active ? "bg-ink text-bg shadow-card" : "text-ink-3 hover:bg-bg-elev-2 hover:text-ink"
                  )}
                >
                  {tab.tone === "warn" && <Clock className={cn("h-3.5 w-3.5", active ? "text-bg" : "text-amber-400")} aria-hidden="true" />}
                  {tab.label}
                  {n > 0 && (
                    <span
                      className={cn(
                        "min-w-5 rounded-full px-1.5 py-px text-center text-[11px] font-semibold tabular",
                        active ? "bg-bg/20 text-bg" : tab.tone === "warn" ? "bg-amber-400/15 text-amber-400" : "bg-bg-elev-2 text-ink-3"
                      )}
                    >
                      {n}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {singleStatus && (
        <p className="-mt-2 text-sm text-ink-3">
          Filtre : <StatusBadge status={singleStatus} />
        </p>
      )}

      {/* État vide */}
      {orders.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-line bg-bg-elev px-4 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-bg-elev-2">
            {q ? (
              <Search className="h-7 w-7 text-ink-4" />
            ) : activeKey === "TO_PROCESS" ? (
              <Clock className="h-7 w-7 text-amber-400" />
            ) : (
              <ShoppingCart className="h-7 w-7 text-ink-4" />
            )}
          </div>
          <div>
            <p className="font-semibold text-ink">
              {q
                ? "Aucune commande trouvée"
                : activeKey === "TO_PROCESS"
                ? "Tout est traité"
                : isDeliveryUser
                ? "Aucune livraison ici"
                : "Aucune commande ici"}
            </p>
            <p className="mt-1 text-sm text-ink-3">
              {q
                ? "Vérifiez l'orthographe, ou cherchez par numéro de téléphone."
                : activeKey === "TO_PROCESS"
                ? "Aucune commande n'attend de confirmation. Bravo !"
                : isDeliveryUser
                ? "Aucune course ne vous est assignée pour cette étape."
                : "Les commandes de cette étape apparaîtront ici."}
            </p>
          </div>
          <Link href="/orders?status=ALL">
            <Button size="sm" variant="secondary">
              Voir toutes les commandes
            </Button>
          </Link>
        </div>
      )}

      {orders.length > 0 && (
        <>
          {/* Mobile : cartes */}
          <ul className="flex flex-col gap-3 md:hidden">
            {orders.map((order) => {
              const totalUnits = order.items.reduce((sum, item) => sum + (item.unitsCount || item.quantity), 0);
              const waPhone = formatWhatsAppPhone(order.customerPhone);
              const firstItem = order.items[0];
              return (
                <li key={order.id} className="relative rounded-2xl border border-line bg-bg-elev shadow-card">
                  <Link
                    href={`/orders/${order.id}`}
                    className="block p-4 pb-3"
                    aria-label={`Commande de ${order.customerName}, ${formatXOF(order.totalAmount)}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[16px] font-semibold text-ink">{order.customerName}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-4">
                          <span className="font-mono">#{order.id.slice(-6).toUpperCase()}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(order.createdAt)}</span>
                        </p>
                      </div>
                      <StatusBadge status={order.status} />
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-3">
                      <div className="min-w-0 text-[13px] text-ink-3">
                        <p className="truncate">
                          <span className="font-medium text-ink-2">
                            {totalUnits} unité{totalUnits > 1 ? "s" : ""}
                          </span>
                          {firstItem && (
                            <>
                              {" · "}
                              {firstItem.packName || firstItem.product?.name}
                              {order.items.length > 1 && ` (+${order.items.length - 1})`}
                            </>
                          )}
                        </p>
                        {(order.quartier || order.customerCity) && (
                          <p className="mt-1 flex items-center gap-1 truncate">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-4" aria-hidden="true" />
                            <span className="truncate">{[order.quartier, order.customerCity].filter(Boolean).join(", ")}</span>
                          </p>
                        )}
                      </div>
                      <p className="shrink-0 font-mono text-[17px] font-bold text-ink">{formatXOF(order.totalAmount)}</p>
                    </div>

                    {order.notes && (
                      <p className="mt-3 flex items-start gap-2 rounded-xl bg-yellow-400/10 px-3 py-2 text-[13px] text-yellow-400">
                        <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="line-clamp-2">{order.notes}</span>
                      </p>
                    )}
                  </Link>

                  <div className="flex items-center gap-2 border-t border-line-soft px-3 py-2.5">
                    <a
                      href={`tel:${order.customerPhone}`}
                      className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-bg-elev-2 text-[14px] font-semibold text-ink active:scale-[0.98]"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      Appeler
                    </a>
                    {waPhone && (
                      <a
                        href={`https://wa.me/${waPhone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500/12 text-[14px] font-semibold text-emerald-400 active:scale-[0.98]"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        WhatsApp
                      </a>
                    )}
                    {!isDeliveryUser && (
                      <span
                        className={cn(
                          "inline-flex h-11 max-w-[38%] items-center gap-1.5 truncate rounded-xl px-2.5 text-xs font-medium",
                          order.assignedToId ? "text-emerald-400" : "text-ink-4"
                        )}
                        title={order.assignedToId ? agentMap.get(order.assignedToId) || "Livreur" : "Aucun livreur assigné"}
                      >
                        <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{order.assignedToId ? agentMap.get(order.assignedToId) || "Livreur" : "—"}</span>
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Tablette / desktop : tableau */}
          <div className="hidden overflow-hidden rounded-2xl border border-line bg-bg-elev shadow-card md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-bg-elev">
                  <tr className="border-b border-line">
                    {["Client", "Statut", "Montant", "Produits", "Livreur", "Date", ""].map((h, i) => (
                      <th
                        key={h || i}
                        scope="col"
                        className={cn(
                          "whitespace-nowrap px-4 py-3 text-xs font-medium text-ink-4",
                          i === 2 ? "text-right" : "text-left"
                        )}
                      >
                        {h || <span className="sr-only">Actions</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const waPhone = formatWhatsAppPhone(order.customerPhone);
                    const totalUnits = order.items.reduce((sum, item) => sum + (item.unitsCount || item.quantity), 0);
                    return (
                      <tr key={order.id} className="group border-b border-line-soft last:border-0 hover:bg-bg-elev-2/60">
                        <td className="min-w-[230px] px-4 py-3">
                          <Link href={`/orders/${order.id}`} className="font-semibold text-ink hover:text-accent">
                            {order.customerName}
                          </Link>
                          <div className="mt-1 flex items-center gap-2">
                            <a
                              href={`tel:${order.customerPhone}`}
                              className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[13px] text-ink-3 hover:text-ink"
                            >
                              <Phone className="h-3 w-3 shrink-0 text-ink-4" aria-hidden="true" />
                              {order.customerPhone}
                            </a>
                            {waPhone && (
                              <a
                                href={`https://wa.me/${waPhone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-6 items-center gap-1 rounded-md bg-emerald-500/12 px-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20"
                                aria-label={`WhatsApp ${order.customerName}`}
                              >
                                <MessageCircle className="h-3 w-3" aria-hidden="true" />
                                WhatsApp
                              </a>
                            )}
                          </div>
                          {(order.quartier || order.notes) && (
                            <p className="mt-1 max-w-[260px] truncate text-xs text-ink-4" title={order.notes || order.quartier || undefined}>
                              {order.notes ? (
                                <span className="text-yellow-400">
                                  <StickyNote className="mr-1 inline h-3 w-3 align-[-2px]" aria-hidden="true" />
                                  {order.notes}
                                </span>
                              ) : (
                                <>
                                  <MapPin className="mr-1 inline h-3 w-3 align-[-2px]" aria-hidden="true" />
                                  {order.quartier}
                                </>
                              )}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={order.status} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-ink">
                          {formatXOF(order.totalAmount)}
                        </td>
                        <td className="px-4 py-3 text-[13px] text-ink-3">
                          <span className="font-medium text-ink-2">
                            {totalUnits} unité{totalUnits > 1 ? "s" : ""}
                          </span>
                          {order.items[0] && (
                            <p className="max-w-[180px] truncate text-ink-4">
                              {order.items[0].packName || order.items[0].product?.name}
                              {order.items.length > 1 && ` +${order.items.length - 1}`}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[13px]">
                          {order.assignedToId ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="max-w-[140px] truncate">{agentMap.get(order.assignedToId) || "Livreur"}</span>
                            </span>
                          ) : (
                            <span className="text-ink-4">Non assigné</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[13px] text-ink-3">{formatDate(order.createdAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <Link
                            href={`/orders/${order.id}`}
                            className="inline-flex h-8 items-center gap-0.5 rounded-lg px-2 text-[13px] font-medium text-ink-3 hover:bg-bg-elev-2 hover:text-ink"
                            aria-label={`Ouvrir la commande de ${order.customerName}`}
                          >
                            Ouvrir
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
