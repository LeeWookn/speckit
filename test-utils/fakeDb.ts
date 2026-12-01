/**
 * 서비스가 사용하는 Drizzle 쿼리만 지원하는 메모리 DB 대체물.
 * 실제 SQL, DB 기본값, 시간대, 동시성은 검증하지 않는다.
 *
 * 사용법 (테스트 파일):
 *   jest.mock('drizzle-orm', () => require('../../test-utils/fakeDb').mockDrizzleOrm());
 *   jest.mock('@/server/db', () => ({ db: require('../../test-utils/fakeDb').fakeDb }));
 */
import { getTableColumns } from 'drizzle-orm';
import { tickets } from '@/server/db/schema';

export type TicketRow = typeof tickets.$inferSelect;
type Key = keyof TicketRow;

interface Condition {
  key: Key;
  value: unknown;
}

let rows: TicketRow[] = [];
let failure: Error | null = null;

function keyOf(column: unknown): Key {
  const entry = Object.entries(getTableColumns(tickets)).find(
    ([, candidate]) => candidate === column
  );
  if (!entry) throw new Error('fakeDb: 알 수 없는 칼럼');
  return entry[0] as Key;
}

/** 조건 연산자를 해석 가능한 객체로 바꾼다. */
export function mockDrizzleOrm() {
  return {
    ...jest.requireActual('drizzle-orm'),
    eq: (column: unknown, value: unknown) => ({ key: keyOf(column), value }),
    asc: (column: unknown) => keyOf(column),
    min: (column: unknown) => ({ minOf: keyOf(column) }),
  };
}

function matches(condition?: Condition) {
  return (row: TicketRow) => !condition || row[condition.key] === condition.value;
}

function compare(keys: Key[]) {
  return (a: TicketRow, b: TicketRow) => {
    for (const key of keys) {
      const difference = Number(a[key]) - Number(b[key]);
      if (difference !== 0) return difference;
    }
    return 0;
  };
}

function guard() {
  if (failure) throw failure;
}

function selectQuery(fields?: { minPosition?: { minOf: Key } }) {
  let condition: Condition | undefined;
  let order: Key[] = [];

  const run = () => {
    guard();
    const found = rows.filter(matches(condition));
    if (fields?.minPosition) {
      const key = fields.minPosition.minOf;
      const values = found.map((row) => Number(row[key]));
      return [{ minPosition: values.length ? Math.min(...values) : null }];
    }
    // order가 없으면 DB처럼 순서를 보장하지 않는다는 점이 드러나도록 역순으로 돌려준다.
    const sorted = order.length
      ? [...found].sort(compare(order))
      : [...found].reverse();
    return sorted.map((row) => ({ ...row }));
  };

  const query = {
    from: () => query,
    where: (next: Condition) => {
      condition = next;
      return query;
    },
    orderBy: (...keys: Key[]) => {
      order = keys;
      return query;
    },
    then: <T>(
      resolve: (value: unknown) => T,
      reject?: (reason: unknown) => T
    ) => new Promise((done) => done(run())).then(resolve, reject),
  };
  return query;
}

export const fakeDb = {
  select: (fields?: { minPosition?: { minOf: Key } }) => selectQuery(fields),

  update: () => ({
    set: (values: Partial<TicketRow>) => ({
      where: (condition: Condition) => {
        const run = async () => {
          guard();
          return rows.filter(matches(condition)).map((row) => {
            // schema의 $onUpdate를 흉내 낸다.
            Object.assign(row, { updatedAt: new Date() }, values);
            return { ...row };
          });
        };
        return {
          returning: run,
          then: <T>(
            resolve: (value: unknown) => T,
            reject?: (reason: unknown) => T
          ) => run().then(resolve, reject),
        };
      },
    }),
  }),

  delete: () => ({
    where: (condition: Condition) => ({
      returning: async () => {
        guard();
        const removed = rows.filter(matches(condition));
        rows = rows.filter((row) => !removed.includes(row));
        return removed.map((row) => ({ id: row.id }));
      },
    }),
  }),

  transaction: async <T>(work: (tx: unknown) => Promise<T>): Promise<T> => {
    const snapshot = rows.map((row) => ({ ...row }));
    try {
      return await work(fakeDb);
    } catch (error) {
      rows = snapshot;
      throw error;
    }
  },
};

export function resetFakeDb() {
  rows = [];
  failure = null;
}

/** 이후 모든 쿼리가 실패하도록 한다. */
export function failFakeDb(error: Error) {
  failure = error;
}

export function seedTicket(overrides: Partial<TicketRow> = {}): TicketRow {
  const id = overrides.id ?? rows.length + 1;
  const row: TicketRow = {
    id,
    title: `티켓 ${id}`,
    description: null,
    status: 'BACKLOG',
    priority: 'MEDIUM',
    position: 0,
    plannedStartDate: null,
    dueDate: null,
    startedAt: null,
    completedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
  rows.push(row);
  return { ...row };
}

export function findRow(id: number): TicketRow | undefined {
  const row = rows.find((candidate) => candidate.id === id);
  return row && { ...row };
}
