/**
 * The staff reservations queue (/holds): which group each row is in and the
 * order rows show in. Pure, so it is tested directly.
 *
 *   ready   – a copy is set aside; the borrower should come and get it
 *   approve – a borrow request waiting for a librarian
 *   waiting – a reservation waiting for a copy to come back
 */
import type { Tone } from "./status-tone";

export type QueueFilter = "all" | "ready" | "approve" | "waiting";

export type QueueRowInput = {
  id: string;
  isRequest: boolean;
  status: string;
  paused: boolean;
  title: string;
  author: string | null;
  borrower: string;
  borrowerId: string | null;
  placedAt: string;
  pickupBy: string | null;
  label: string;
  tone: Tone;
};

export type QueueRow = QueueRowInput & { group: Exclude<QueueFilter, "all"> };

const ORDER: Record<QueueRow["group"], number> = { ready: 0, approve: 1, waiting: 2 };

export function queueGroup(row: Pick<QueueRowInput, "isRequest" | "status">): QueueRow["group"] {
  if (row.status === "ready") return "ready";
  return row.isRequest ? "approve" : "waiting";
}

/**
 * Ready for pickup first (soonest pickup deadline first), then requests to
 * approve, then reservations waiting; oldest first within each group.
 */
export function queueRows(holds: QueueRowInput[], requests: QueueRowInput[]): QueueRow[] {
  return [...holds, ...requests]
    .filter((r) => r.status === "pending" || r.status === "ready")
    .map((r) => ({ ...r, group: queueGroup(r) }))
    .sort((a, b) => {
      if (a.group !== b.group) return ORDER[a.group] - ORDER[b.group];
      if (a.group === "ready") return (a.pickupBy ?? "￿").localeCompare(b.pickupBy ?? "￿");
      return a.placedAt.localeCompare(b.placedAt);
    });
}
