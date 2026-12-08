import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireSession } from "@/lib/authz";
import { roleDashboardTitle } from "@/lib/permissions";
import { computeDashboardStats, getLibraryData, listBooks, getRecentNotifications } from "@/lib/store";
import type { DashboardStats } from "@/lib/types";
import { notificationAudienceFor } from "@/lib/notification-policy";
import { enrichLoans, sortNotifications } from "@/lib/utils";

export async function GET() {
  const { user, response } = await requireSession();
  if (!user) return response;

  try {
    const audience = notificationAudienceFor(user.role);
    if (!audience) {
      return NextResponse.json({ error: "You don’t have access to this." }, { status: 403 });
    }
    if (audience === "member") {
      // Students see their own-facing snapshot only: catalog stats and the
      // alert feed. The member registry and circulation history are withheld
      // (member PII must not reach student accounts).
      // Students see only their own notifications (audience='member' AND
      // recipient_member_id = their id), filtered in SQL.
      const me = await (await import("@/lib/store")).getMemberByUser(user);
      const myMemberId = (me as { id: string } | null)?.id ?? "";
      const [books, studentNotifications] = await Promise.all([
        listBooks(),
        myMemberId
          ? getRecentNotifications({ kind: "member", memberId: myMemberId })
          : Promise.resolve([]),
      ]);
      const stats: DashboardStats = {
        totalBooks: books.reduce((sum, b) => sum + b.totalCopies, 0),
        availableBooks: books.reduce((sum, b) => sum + b.availableCopies, 0),
        totalMembers: 0,
        activeLoans: 0,
        overdueLoans: 0,
        unreadNotifications: studentNotifications.filter((n) => !n.read).length,
        outstandingFines: 0,
        overdueFinesCount: 0,
      };
      return NextResponse.json({
        user,
        roleTitle: roleDashboardTitle(user.role),
        stats: {
          ...stats,
          unreadNotifications: studentNotifications.filter((n) => !n.read).length,
        },
        recentLoans: [],
        notifications: sortNotifications(studentNotifications).slice(0, 8),
        books,
        members: [],
      });
    }

    const data = await getLibraryData();
    // Staff see all notifications but filtered by audience
    const staffNotifications = (data.notifications ?? []).filter(
      (n) => n.audience === "staff" || !n.recipient_member_id
    );
    return NextResponse.json({
      user,
      roleTitle: roleDashboardTitle(user.role),
      stats: computeDashboardStats(data),
      recentLoans: enrichLoans(data.loans, data.books, data.members).slice(0, 6),
      notifications: sortNotifications(staffNotifications).slice(0, 8),
      books: data.books,
      members: data.members,
    });
  } catch (error) {
    return serverError("GET /api/dashboard", error, { error: error instanceof Error ? error.message : "Couldn’t load dashboard. Try again." }, 500);
  }
}
