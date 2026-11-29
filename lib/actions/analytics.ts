"use server";

import { requireRole } from "@/lib/actions/store-context";

import { prisma } from "@/lib/prisma";
import { OrderStatus } from "@prisma/client";
import { subDays } from "date-fns";
import { startOfBeninDay, beninDayKey } from "@/lib/benin-time";

export type PeriodFilter = "today" | "7d" | "30d";

const PERIOD_DAYS: Record<PeriodFilter, number> = { today: 1, "7d": 7, "30d": 30 };

function getPeriodStart(period: PeriodFilter): Date {
  const days = PERIOD_DAYS[period] ?? 30;
  // Calendar days in Benin time (today included)
  return startOfBeninDay(subDays(new Date(), days - 1));
}

async function analyticsStoreId(): Promise<string> {
  return (await requireRole(["ADMIN", "STAFF"])).storeId;
}

const CONFIRMED_STATUSES: OrderStatus[] = ["CONFIRMED", "SHIPPED", "DELIVERED", "FAILED_DELIVERY"];

export async function getDashboardKPIs(period: PeriodFilter = "30d") {
  const storeId = await analyticsStoreId();
  const since = getPeriodStart(period);

  const [pendingAction, toShip, byStatus, deliveredSum, uniqueVisitorsGroup, totalPageViews] =
    await Promise.all([
      prisma.order.count({
        where: { storeId, status: { in: ["NEW", "PENDING_CONFIRMATION"] } },
      }),
      prisma.order.count({ where: { storeId, status: "CONFIRMED" } }),
      prisma.order.groupBy({
        by: ["status"],
        where: { storeId, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      prisma.order.aggregate({
        where: { storeId, createdAt: { gte: since }, status: "DELIVERED" },
        _sum: { totalAmount: true },
      }),
      prisma.pageView.groupBy({
        by: ["visitorId"],
        where: { storeId, createdAt: { gte: since } },
      }),
      prisma.pageView.count({
        where: { storeId, createdAt: { gte: since } },
      }),
    ]);

  const countOf = (statuses: OrderStatus[]) =>
    byStatus.filter((g) => statuses.includes(g.status)).reduce((s, g) => s + g._count._all, 0);

  const totalLeads = byStatus.reduce((s, g) => s + g._count._all, 0);
  const deliveredCount = countOf(["DELIVERED"]);
  const confirmed = countOf(CONFIRMED_STATUSES);
  const revenue = deliveredSum._sum.totalAmount ?? 0;

  const closingRate = totalLeads > 0 ? Math.round((deliveredCount / totalLeads) * 100) : 0;

  const visitorsCount = uniqueVisitorsGroup.length;
  const visitorConversionRate =
    visitorsCount > 0 ? Math.round((totalLeads / visitorsCount) * 1000) / 10 : 0;

  return {
    revenue,
    closingRate,
    pendingAction,
    toShip,
    totalOrders: totalLeads,
    deliveredCount,
    confirmedCount: confirmed,
    visitorsCount,
    totalPageViews,
    visitorConversionRate,
    funnel: {
      visitors: visitorsCount,
      leads: totalLeads,
      confirmed,
      delivered: deliveredCount,
    },
  };
}

export async function getOrdersOverTime(period: PeriodFilter = "30d") {
  const storeId = await analyticsStoreId();
  const since = getPeriodStart(period);

  const orders = await prisma.order.findMany({
    where: { storeId, createdAt: { gte: since } },
    select: { status: true, totalAmount: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  // One bucket per Benin calendar day, empty days included
  const byDay: Record<string, { date: string; revenue: number; orders: number; delivered: number }> = {};
  const days = PERIOD_DAYS[period] ?? 30;
  for (let i = days - 1; i >= 0; i--) {
    const key = beninDayKey(subDays(new Date(), i));
    byDay[key] = { date: key, revenue: 0, orders: 0, delivered: 0 };
  }

  for (const order of orders) {
    const day = beninDayKey(order.createdAt);
    if (!byDay[day]) byDay[day] = { date: day, revenue: 0, orders: 0, delivered: 0 };
    byDay[day].orders++;
    if (order.status === "DELIVERED") {
      byDay[day].revenue += order.totalAmount;
      byDay[day].delivered++;
    }
  }

  return Object.values(byDay);
}

export async function getStatusBreakdown(period: PeriodFilter = "30d") {
  const storeId = await analyticsStoreId();
  const since = getPeriodStart(period);

  const groups = await prisma.order.groupBy({
    by: ["status"],
    where: { storeId, createdAt: { gte: since } },
    _count: { _all: true },
  });

  return groups.map((g) => ({ status: g.status, count: g._count._all }));
}
