"use client";

/*
 * Borrow & return: the two desk jobs, Check out and Check in. Everything
 * else (borrowed books, overdue books, extending, adding books) has its own
 * menu item, so it isn't repeated here.
 */

import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { canAccess } from "@/lib/permissions";
import { ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

export default function CirculationHomePage() {
  const { session: me } = useDeskSession();
  const canManage = me?.user ? canAccess(me.user, "loans.manage") : false;

  if (!canManage) {
    return (
      <div>
        <PageHeader title="Borrow & return" />
        <Card>
          <EmptyState title="Librarians and admins only" body="This page is only available to library staff." />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Borrow & return" subtitle="Check books out to borrowers, and check them in when they come back." />

      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <ButtonLink href="/circulation/checkout" variant="primary" className="justify-start">
            <ArrowUpFromLine size={18} aria-hidden /> Check out
          </ButtonLink>
          <ButtonLink href="/circulation/checkin" variant="primary" className="justify-start">
            <ArrowDownToLine size={18} aria-hidden /> Check in
          </ButtonLink>
        </div>
      </Card>
    </div>
  );
}
