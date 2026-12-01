import { db } from '@/server/db';
import { tickets } from '@/server/db/schema';
import { asc, eq, min } from 'drizzle-orm';
import {
  COLUMN_ORDER,
  TICKET_STATUS,
  TICKET_PRIORITY,
  type BoardData,
  type BoardResponse,
  type CreateTicketInput,
  type ReorderResult,
  type ReorderTicketInput,
  type Ticket,
  type TicketStatus,
  type TicketWithMeta,
  type UpdateTicketInput,
} from '@/shared/types';
import { getTodayInSeoul } from '@/shared/utils/date';

const POSITION_GAP = 1024;
const DONE_VISIBLE_MS = 24 * 60 * 60 * 1000;

type DbTicket = typeof tickets.$inferSelect;

function toTicket(row: DbTicket): Ticket {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status as Ticket['status'],
    priority: row.priority as Ticket['priority'],
    position: row.position,
    plannedStartDate: row.plannedStartDate,
    dueDate: row.dueDate,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function withMeta(ticket: Ticket, today: string): TicketWithMeta {
  return {
    ...ticket,
    isOverdue:
      ticket.dueDate !== null &&
      ticket.status !== TICKET_STATUS.DONE &&
      ticket.dueDate < today,
  };
}

// Done 칼럼에는 완료한 지 24시간 이내인 티켓만 표시한다.
function isVisibleOnBoard(ticket: Ticket, now: number): boolean {
  if (ticket.status !== TICKET_STATUS.DONE) return true;
  if (!ticket.completedAt) return false;
  return now - ticket.completedAt.getTime() <= DONE_VISIBLE_MS;
}

type Queryable = Pick<typeof db, 'select'>;

// 칼럼 맨 위에 놓을 position. 칼럼이 비어 있으면 최솟값을 0으로 본다.
async function getTopPosition(
  client: Queryable,
  status: TicketStatus
): Promise<number> {
  const result = await client
    .select({ minPosition: min(tickets.position) })
    .from(tickets)
    .where(eq(tickets.status, status));

  return (result[0]?.minPosition ?? 0) - POSITION_GAP;
}

export async function create(input: CreateTicketInput): Promise<Ticket> {
  const newPosition = await getTopPosition(db, TICKET_STATUS.BACKLOG);

  const [row] = await db
    .insert(tickets)
    .values({
      title: input.title,
      description: input.description ?? null,
      priority: input.priority ?? TICKET_PRIORITY.MEDIUM,
      plannedStartDate: input.plannedStartDate ?? null,
      dueDate: input.dueDate ?? null,
      position: newPosition,
    })
    .returning();

  return toTicket(row);
}

export async function getBoard(): Promise<BoardResponse> {
  const rows = await db
    .select()
    .from(tickets)
    .orderBy(asc(tickets.position), asc(tickets.id));

  const now = Date.now();
  const today = getTodayInSeoul();
  const board: BoardData = { BACKLOG: [], TODO: [], IN_PROGRESS: [], DONE: [] };

  for (const ticket of rows.map(toTicket)) {
    if (isVisibleOnBoard(ticket, now)) {
      board[ticket.status].push(withMeta(ticket, today));
    }
  }

  const total = COLUMN_ORDER.reduce((sum, status) => sum + board[status].length, 0);

  return { board, total };
}

export async function getById(id: number): Promise<TicketWithMeta | null> {
  const [row] = await db.select().from(tickets).where(eq(tickets.id, id));

  return row ? withMeta(toTicket(row), getTodayInSeoul()) : null;
}

export async function update(
  id: number,
  input: UpdateTicketInput
): Promise<TicketWithMeta | null> {
  // 빈 객체 요청도 updatedAt은 갱신한다 (set에는 값이 하나 이상 필요하다).
  const [row] = await db
    .update(tickets)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(tickets.id, id))
    .returning();

  return row ? withMeta(toTicket(row), getTodayInSeoul()) : null;
}

export async function complete(id: number): Promise<Ticket | null> {
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(tickets).where(eq(tickets.id, id));
    if (!current) return null;

    const position = await getTopPosition(tx, TICKET_STATUS.DONE);
    const now = new Date();

    const [row] = await tx
      .update(tickets)
      .set({
        status: TICKET_STATUS.DONE,
        position,
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(tickets.id, id))
      .returning();

    return toTicket(row);
  });
}

/** 삭제한 티켓이 있으면 true를 반환한다. */
export async function remove(id: number): Promise<boolean> {
  const deleted = await db
    .delete(tickets)
    .where(eq(tickets.id, id))
    .returning({ id: tickets.id });

  return deleted.length > 0;
}

function nextStartedAt(
  current: DbTicket,
  status: ReorderTicketInput['status'],
  now: Date
): Date | null {
  if (current.status === status) return current.startedAt;
  if (status === TICKET_STATUS.TODO) return now;

  const resetsOnBacklog =
    current.status === TICKET_STATUS.TODO ||
    current.status === TICKET_STATUS.DONE;
  if (status === TICKET_STATUS.BACKLOG && resetsOnBacklog) return null;

  return current.startedAt;
}

export async function reorder(
  input: ReorderTicketInput
): Promise<ReorderResult | null> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, input.ticketId));
    if (!current) return null;

    const column = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.status, input.status))
      .orderBy(asc(tickets.position), asc(tickets.id));
    const others = column.filter((row) => row.id !== current.id);

    let position = input.position;
    const affected: ReorderResult['affected'] = [];

    // 같은 position이 있으면 그 티켓 앞에 끼워 넣고 칼럼 전체를 다시 매긴다.
    const collisionIndex = others.findIndex((row) => row.position === position);
    if (collisionIndex !== -1) {
      position = collisionIndex * POSITION_GAP;

      for (const [index, row] of others.entries()) {
        const slot = index < collisionIndex ? index : index + 1;
        const nextPosition = slot * POSITION_GAP;
        if (row.position === nextPosition) continue;

        await tx
          .update(tickets)
          .set({ position: nextPosition })
          .where(eq(tickets.id, row.id));
        affected.push({ id: row.id, position: nextPosition });
      }
    }

    const now = new Date();
    const [row] = await tx
      .update(tickets)
      .set({
        status: input.status,
        position,
        startedAt: nextStartedAt(current, input.status, now),
        // DONE은 대상이 될 수 없으므로, 대상 칼럼의 티켓은 완료 상태가 아니다.
        completedAt: null,
        updatedAt: now,
      })
      .where(eq(tickets.id, current.id))
      .returning();

    return { ticket: toTicket(row), affected };
  });
}
