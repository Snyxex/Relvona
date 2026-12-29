import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { TtlCache } from "../core/cache.js";
import { db } from "../db/index.js";
import { bookings, meetingTypes, ticketCaseMetadata } from "../db/extendedCustomerExperienceSchema.js";
import { analyticsEvents, conversations, customers, messageFeedback, tickets } from "../db/schema.js";

type Bucket = { day: string; total: number };
export type DashboardOverviewAccess = { canViewTickets: boolean; canViewScheduling: boolean };
function toNumber(value: unknown): number { return Number(value || 0); }
function dailySeries(days: number, now: Date, ticketBuckets: Bucket[], conversationBuckets: Bucket[]) {
  const ticketsMap = new Map(ticketBuckets.map(x => [x.day, toNumber(x.total)]));
  const conversationsMap = new Map(conversationBuckets.map(x => [x.day, toNumber(x.total)]));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(today - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10);
    return { day, tickets: ticketsMap.get(day) || 0, conversations: conversationsMap.get(day) || 0 };
  });
}

const overviewCache = new TtlCache<DashboardOverviewResult>(
  "dashboard-overview",
  15_000,
  1_000,
);

export function invalidateDashboardOverviewCache(organizationId?: string): void {
  overviewCache.invalidate(organizationId ? `${organizationId}:*` : undefined);
}

/** Tenant-scoped, bounded data for the employee dashboard. No mock values or unbounded raw lists. */
export class DashboardOverviewService {
  private static async compute(organizationId: string, days: number, access: DashboardOverviewAccess) {
      const now = new Date();
      const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      const from = new Date(today - (days - 1) * 86_400_000);
      const previousFrom = new Date(today - (days * 2 - 1) * 86_400_000);
      const ticketDay = sql`to_char(${tickets.createdAt}, 'YYYY-MM-DD')`;
      const conversationDay = sql`to_char(${conversations.createdAt}, 'YYYY-MM-DD')`;
      const categoryExpression = sql`case when jsonb_typeof(${tickets.tags}) = 'array'
        then coalesce(nullif(${tickets.tags}->>0, ''), 'Ohne Kategorie') else 'Ohne Kategorie' end`;

      const [
        [ticketWindowCounts], [conversationWindowCounts], [bookingWindowCounts],
        statusCounts, categoryCounts, ticketBuckets, conversationBuckets,
        recentTickets, upcoming, recentEvents, [feedback], [response],
      ] = await Promise.all([
        db.select({
          current: sql<number>`count(*) filter (where ${tickets.createdAt} >= ${from} and ${tickets.createdAt} <= ${now})::int`,
          previous: sql<number>`count(*) filter (where ${tickets.createdAt} >= ${previousFrom} and ${tickets.createdAt} < ${from})::int`,
        }).from(tickets).where(and(eq(tickets.organizationId, organizationId), gte(tickets.createdAt, previousFrom))),
        db.select({
          current: sql<number>`count(*) filter (where ${conversations.createdAt} >= ${from} and ${conversations.createdAt} <= ${now})::int`,
          previous: sql<number>`count(*) filter (where ${conversations.createdAt} >= ${previousFrom} and ${conversations.createdAt} < ${from})::int`,
        }).from(conversations).where(and(eq(conversations.organizationId, organizationId), gte(conversations.createdAt, previousFrom))),
        db.select({
          current: sql<number>`count(*) filter (where ${bookings.createdAt} >= ${from} and ${bookings.createdAt} <= ${now})::int`,
          previous: sql<number>`count(*) filter (where ${bookings.createdAt} >= ${previousFrom} and ${bookings.createdAt} < ${from})::int`,
          upcomingConfirmed: sql<number>`count(*) filter (where ${bookings.startsAt} >= ${now} and ${bookings.status} = 'confirmed')::int`,
        }).from(bookings).where(eq(bookings.organizationId, organizationId)),
        db.select({ status: tickets.status, total: sql<number>`count(*)::int` })
          .from(tickets).where(eq(tickets.organizationId, organizationId)).groupBy(tickets.status),
        db.select({ name: sql<string>`${categoryExpression}`, total: sql<number>`count(*)::int` })
          .from(tickets).where(and(eq(tickets.organizationId, organizationId), gte(tickets.createdAt, from), lte(tickets.createdAt, now)))
          .groupBy(categoryExpression).orderBy(desc(sql`count(*)`)).limit(5),
        db.select({ day: sql<string>`${ticketDay}`, total: sql<number>`count(*)::int` })
          .from(tickets).where(and(eq(tickets.organizationId, organizationId), gte(tickets.createdAt, from), lte(tickets.createdAt, now)))
          .groupBy(ticketDay),
        db.select({ day: sql<string>`${conversationDay}`, total: sql<number>`count(*)::int` })
          .from(conversations).where(and(eq(conversations.organizationId, organizationId), gte(conversations.createdAt, from), lte(conversations.createdAt, now)))
          .groupBy(conversationDay),
        access.canViewTickets ? db.select({
          id: tickets.id, number: tickets.ticketNumber, subject: tickets.subject,
          status: tickets.status, createdAt: tickets.createdAt, customerName: customers.name,
        }).from(tickets).innerJoin(customers,
          and(eq(customers.id, tickets.customerId), eq(customers.organizationId, organizationId)))
          .where(eq(tickets.organizationId, organizationId))
          .orderBy(desc(tickets.createdAt)).limit(5) : Promise.resolve([]),
        access.canViewScheduling ? db.select({
          id: bookings.id, startsAt: bookings.startsAt, endsAt: bookings.endsAt,
          guestName: bookings.guestName, status: bookings.status, meetingUrl: bookings.meetingUrl,
          title: meetingTypes.name,
        }).from(bookings).innerJoin(meetingTypes, and(eq(meetingTypes.id, bookings.meetingTypeId),
          eq(meetingTypes.organizationId, organizationId)))
          .where(and(eq(bookings.organizationId, organizationId), gte(bookings.startsAt, now),
            eq(bookings.status, "confirmed")))
          .orderBy(asc(bookings.startsAt)).limit(5) : Promise.resolve([]),
        db.select({ id: analyticsEvents.id, eventType: analyticsEvents.eventType, createdAt: analyticsEvents.createdAt })
          .from(analyticsEvents).where(eq(analyticsEvents.organizationId, organizationId))
          .orderBy(desc(analyticsEvents.createdAt)).limit(5),
        db.select({
          positive: sql<number>`count(*) filter (where ${messageFeedback.rating} = 1)::int`,
          negative: sql<number>`count(*) filter (where ${messageFeedback.rating} = -1)::int`,
        }).from(messageFeedback).where(and(eq(messageFeedback.organizationId, organizationId),
          gte(messageFeedback.createdAt, from), lte(messageFeedback.createdAt, now))),
        db.select({
          averageMinutes: sql<number | null>`round(avg(extract(epoch from
            (${ticketCaseMetadata.firstRespondedAt} - ${tickets.createdAt})) / 60)
            filter (where ${ticketCaseMetadata.firstRespondedAt} >= ${tickets.createdAt})::numeric, 1)::float`,
        }).from(ticketCaseMetadata).innerJoin(tickets, and(eq(tickets.id, ticketCaseMetadata.ticketId),
          eq(tickets.organizationId, organizationId))).where(and(
            eq(ticketCaseMetadata.organizationId, organizationId), gte(tickets.createdAt, from), lte(tickets.createdAt, now))),
      ]);

      const statusTotal = statusCounts.reduce((sum, x) => sum + toNumber(x.total), 0);
      const categoryTotal = toNumber(ticketWindowCounts?.current);
      const displayedCategoryCount = categoryCounts.reduce((sum, x) => sum + toNumber(x.total), 0);
      const positive = toNumber(feedback?.positive);
      const negative = toNumber(feedback?.negative);
      return {
        generatedAt: now.toISOString(),
        days,
        access: { tickets: access.canViewTickets, scheduling: access.canViewScheduling },
        kpis: {
          tickets: toNumber(ticketWindowCounts?.current),
          conversations: toNumber(conversationWindowCounts?.current),
          appointments: toNumber(bookingWindowCounts?.current),
          upcomingAppointments: toNumber(bookingWindowCounts?.upcomingConfirmed),
          averageFirstResponseMinutes: response?.averageMinutes == null ? null : Number(response.averageMinutes),
          satisfactionRate: positive + negative ? positive / (positive + negative) : null,
          feedbackCount: positive + negative,
          previous: {
            tickets: toNumber(ticketWindowCounts?.previous),
            conversations: toNumber(conversationWindowCounts?.previous),
            appointments: toNumber(bookingWindowCounts?.previous),
          },
        },
        volume: dailySeries(days, now, ticketBuckets, conversationBuckets),
        categories: [
          ...categoryCounts.map(x => ({ name: x.name, total: toNumber(x.total),
            share: categoryTotal ? toNumber(x.total) / categoryTotal : 0 })),
          ...(categoryTotal > displayedCategoryCount ? [{ name: "Weitere", total: categoryTotal - displayedCategoryCount,
            share: (categoryTotal - displayedCategoryCount) / categoryTotal }] : []),
        ],
        categoriesTotal: categoryTotal,
        status: statusCounts.map(x => ({ status: x.status, total: toNumber(x.total),
          share: statusTotal ? toNumber(x.total) / statusTotal : 0 })),
        statusTotal,
        recentTickets,
        upcomingAppointments: upcoming,
        activity: recentEvents,
      };
  }

  static async get(organizationId: string, days: number, access: DashboardOverviewAccess): Promise<DashboardOverviewResult> {
    if (![7, 30, 90].includes(days)) throw new Error("Invalid dashboard range");
    const cacheKey = `${organizationId}:${days}:${Number(access.canViewTickets)}:${Number(access.canViewScheduling)}`;
    return overviewCache.getOrLoad(cacheKey, () => this.compute(organizationId, days, access));
  }
}

export type DashboardOverviewResult = Awaited<ReturnType<typeof DashboardOverviewService["compute"]>>;
