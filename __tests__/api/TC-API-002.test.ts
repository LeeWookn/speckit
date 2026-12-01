/**
 * @jest-environment node
 *
 * TC-API-002: GET /api/tickets — 보드 조회
 * TC-API-008: isOverdue 필드 계산
 */
import { GET } from '@/app/api/tickets/route';
import { failFakeDb, resetFakeDb, seedTicket } from '../../test-utils/fakeDb';
import { INTERNAL, NOW } from '../../test-utils/api';

jest.mock('drizzle-orm', () => require('../../test-utils/fakeDb').mockDrizzleOrm());
jest.mock('@/server/db', () => ({ db: require('../../test-utils/fakeDb').fakeDb }));

const HOUR = 60 * 60 * 1000;
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * HOUR);

async function getBoard() {
  const response = await GET();
  return { status: response.status, data: await response.json() };
}

beforeEach(() => {
  resetFakeDb();
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('TC-API-002: GET /api/tickets', () => {
  it('002-1: 티켓이 없으면 4개의 빈 칼럼을 반환한다', async () => {
    const { status, data } = await getBoard();

    expect(status).toBe(200);
    expect(data).toEqual({
      board: { BACKLOG: [], TODO: [], IN_PROGRESS: [], DONE: [] },
      total: 0,
    });
  });

  it('002-2: 상태별로 그룹화한다', async () => {
    seedTicket({ status: 'BACKLOG' });
    seedTicket({ status: 'TODO' });
    seedTicket({ status: 'IN_PROGRESS' });
    seedTicket({ status: 'DONE', completedAt: hoursAgo(1) });

    const { data } = await getBoard();

    expect(data.board.BACKLOG.map((t: { id: number }) => t.id)).toEqual([1]);
    expect(data.board.TODO.map((t: { id: number }) => t.id)).toEqual([2]);
    expect(data.board.IN_PROGRESS.map((t: { id: number }) => t.id)).toEqual([3]);
    expect(data.board.DONE.map((t: { id: number }) => t.id)).toEqual([4]);
  });

  it('002-3: 칼럼 안에서는 position 오름차순으로 정렬한다', async () => {
    seedTicket({ position: 1024 });
    seedTicket({ position: -1024 });
    seedTicket({ position: 0 });

    const { data } = await getBoard();

    expect(data.board.BACKLOG.map((t: { position: number }) => t.position)).toEqual([
      -1024, 0, 1024,
    ]);
  });

  it('002-4: total은 응답에 포함된 티켓 수이다', async () => {
    seedTicket();
    seedTicket({ status: 'TODO' });
    seedTicket({ status: 'DONE', completedAt: hoursAgo(48) });

    const { data } = await getBoard();

    expect(data.total).toBe(2);
  });

  it('002-5: 24시간 이내에 완료한 티켓은 Done에 포함한다', async () => {
    seedTicket({ status: 'DONE', completedAt: hoursAgo(23) });
    seedTicket({ status: 'DONE', completedAt: hoursAgo(24) });

    const { data } = await getBoard();

    expect(data.board.DONE).toHaveLength(2);
  });

  it('002-6: 24시간이 지난 Done 티켓은 제외한다', async () => {
    seedTicket({ status: 'DONE', completedAt: new Date(hoursAgo(24).getTime() - 1) });
    seedTicket({ status: 'DONE', completedAt: null });

    const { data } = await getBoard();

    expect(data.board.DONE).toEqual([]);
  });

  it('002-7, 002-8: 모든 필드와 boolean isOverdue를 반환한다', async () => {
    seedTicket();

    const { data } = await getBoard();

    expect(Object.keys(data.board.BACKLOG[0]).sort()).toEqual(
      [
        'completedAt', 'createdAt', 'description', 'dueDate', 'id', 'isOverdue',
        'plannedStartDate', 'position', 'priority', 'startedAt', 'status',
        'title', 'updatedAt',
      ]
    );
    expect(typeof data.board.BACKLOG[0].isOverdue).toBe('boolean');
  });

  it('DB 조회에 실패하면 내부 정보 없이 500', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    failFakeDb(new Error('secret db detail'));

    const { status, data } = await getBoard();

    expect(status).toBe(500);
    expect(data).toEqual(INTERNAL);
    consoleError.mockRestore();
  });
});

describe('TC-API-008: isOverdue (오늘 = 2026-02-01, Asia/Seoul)', () => {
  it.each([
    ['008-1', 'TODO', '2026-01-31', true],
    ['008-2', 'DONE', '2026-01-31', false],
    ['008-3', 'TODO', null, false],
    ['008-4', 'TODO', '2026-02-02', false],
    ['008-5', 'TODO', '2026-02-01', false],
    ['008-6', 'BACKLOG', '2026-01-31', true],
    ['008-7', 'IN_PROGRESS', '2026-01-31', true],
  ])('%s: %s, 마감일 %s → %s', async (_id, status, dueDate, expected) => {
    seedTicket({
      status,
      dueDate,
      completedAt: status === 'DONE' ? hoursAgo(1) : null,
    });

    const { data } = await getBoard();

    expect(data.board[status][0].isOverdue).toBe(expected);
  });

  it('UTC 날짜가 아직 전날이어도 서울 날짜로 판정한다', async () => {
    jest.setSystemTime(new Date('2026-01-31T15:00:00Z'));
    seedTicket({ dueDate: '2026-01-31' });

    const { data } = await getBoard();

    expect(data.board.BACKLOG[0].isOverdue).toBe(true);
  });
});
