/**
 * @jest-environment node
 *
 * TC-API-007: PATCH /api/tickets/reorder — 상태/순서 변경
 */
import { PATCH } from '@/app/api/tickets/reorder/route';
import {
  failFakeDb,
  findRow,
  resetFakeDb,
  seedTicket,
} from '../../test-utils/fakeDb';
import {
  INTERNAL,
  NOT_FOUND,
  NOW,
  request,
  validationError,
} from '../../test-utils/api';

jest.mock('drizzle-orm', () => require('../../test-utils/fakeDb').mockDrizzleOrm());
jest.mock('@/server/db', () => ({ db: require('../../test-utils/fakeDb').fakeDb }));

const STARTED = new Date('2026-01-28T00:00:00.000Z');
const INVALID_REQUEST = validationError('요청 형식이 올바르지 않습니다');
const INVALID_STATUS = validationError(
  '상태는 BACKLOG, TODO, IN_PROGRESS 중 선택해주세요'
);

async function reorder(body: unknown) {
  const response = await PATCH(request('PATCH', '/api/tickets/reorder', body));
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

describe('TC-API-007: PATCH /api/tickets/reorder', () => {
  it('007-1, 007-3, 007-12: BACKLOG → TODO', async () => {
    seedTicket({ status: 'BACKLOG' });

    const { status, data } = await reorder({ ticketId: 1, status: 'TODO', position: 512 });

    expect(status).toBe(200);
    expect(data.ticket).toMatchObject({
      id: 1,
      status: 'TODO',
      position: 512,
      startedAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
    expect(data.ticket).not.toHaveProperty('isOverdue');
    expect(data.affected).toEqual([]);
  });

  it('007-2, 007-14: TODO 안의 순서 변경은 startedAt을 유지한다', async () => {
    seedTicket({ status: 'TODO', position: 0, startedAt: STARTED });

    const { data } = await reorder({ ticketId: 1, status: 'TODO', position: -1024 });

    expect(data.ticket).toMatchObject({
      status: 'TODO',
      position: -1024,
      startedAt: STARTED.toISOString(),
    });
  });

  it('007-4: TODO → BACKLOG는 startedAt을 초기화한다', async () => {
    seedTicket({ status: 'TODO', startedAt: STARTED });

    const { data } = await reorder({ ticketId: 1, status: 'BACKLOG', position: 0 });

    expect(data.ticket.startedAt).toBeNull();
  });

  it('007-5: DONE → TODO는 completedAt을 지우고 startedAt을 설정한다', async () => {
    seedTicket({ status: 'DONE', startedAt: STARTED, completedAt: NOW });

    const { data } = await reorder({ ticketId: 1, status: 'TODO', position: 0 });

    expect(data.ticket).toMatchObject({
      completedAt: null,
      startedAt: NOW.toISOString(),
    });
  });

  it('007-6: DONE → BACKLOG는 completedAt과 startedAt을 지운다', async () => {
    seedTicket({ status: 'DONE', startedAt: STARTED, completedAt: NOW });

    const { data } = await reorder({ ticketId: 1, status: 'BACKLOG', position: 0 });

    expect(data.ticket).toMatchObject({ completedAt: null, startedAt: null });
  });

  it.each([
    ['TODO', 'IN_PROGRESS'],
    ['IN_PROGRESS', 'BACKLOG'],
    ['BACKLOG', 'IN_PROGRESS'],
  ])('007-7: %s → %s는 startedAt을 유지한다', async (from, to) => {
    seedTicket({ status: from, startedAt: STARTED });

    const { data } = await reorder({ ticketId: 1, status: to, position: 0 });

    expect(data.ticket.startedAt).toBe(STARTED.toISOString());
  });

  it('값이 겹치지 않으면 다른 티켓은 바꾸지 않는다', async () => {
    seedTicket({ status: 'TODO', position: 0 });
    seedTicket({ status: 'TODO', position: 2 });
    seedTicket({ status: 'BACKLOG', position: 1 });

    const { data } = await reorder({ ticketId: 3, status: 'TODO', position: 1 });

    expect(data.ticket.position).toBe(1);
    expect(data.affected).toEqual([]);
  });

  it('007-8, 007-13: 값이 겹치면 그 앞에 두고 칼럼을 재정렬한다', async () => {
    seedTicket({ status: 'TODO', position: 0 }); // id 1
    seedTicket({ status: 'TODO', position: 1 }); // id 2
    seedTicket({ status: 'TODO', position: 2 }); // id 3
    seedTicket({ status: 'BACKLOG', position: 7 }); // id 4: 이동 대상

    // 0과 1 사이: ceil((0 + 1) / 2) = 1
    const { data } = await reorder({ ticketId: 4, status: 'TODO', position: 1 });

    expect(data.ticket).toMatchObject({ id: 4, position: 1024, status: 'TODO' });
    expect(data.affected).toEqual([
      { id: 2, position: 2048 },
      { id: 3, position: 3072 },
    ]);
    expect([1, 4, 2, 3].map((id) => findRow(id)?.position)).toEqual([
      0, 1024, 2048, 3072,
    ]);
  });

  it('같은 칼럼 안에서 재정렬할 때 이동 티켓은 affected에 넣지 않는다', async () => {
    seedTicket({ status: 'TODO', position: -5 }); // id 1
    seedTicket({ status: 'TODO', position: 10 }); // id 2: 이동 대상

    const { data } = await reorder({ ticketId: 2, status: 'TODO', position: -5 });

    expect(data.ticket.position).toBe(0);
    expect(data.affected).toEqual([{ id: 1, position: 1024 }]);
  });

  it('007-9: DONE은 허용하지 않는다', async () => {
    seedTicket();

    const { status, data } = await reorder({ ticketId: 1, status: 'DONE', position: 0 });

    expect(status).toBe(400);
    expect(data).toEqual(INVALID_STATUS);
    expect(findRow(1)?.status).toBe('BACKLOG');
  });

  it('007-10: 잘못된 status는 400', async () => {
    const { status, data } = await reorder({ ticketId: 1, status: 'INVALID', position: 0 });

    expect(status).toBe(400);
    expect(data).toEqual(INVALID_STATUS);
  });

  it('007-11: 없는 티켓은 404', async () => {
    const { status, data } = await reorder({ ticketId: 999, status: 'TODO', position: 0 });

    expect(status).toBe(404);
    expect(data).toEqual(NOT_FOUND);
  });

  it.each([
    [{ status: 'TODO', position: 0 }],
    [{ ticketId: '1', status: 'TODO', position: 0 }],
    [{ ticketId: 0, status: 'TODO', position: 0 }],
    [{ ticketId: 2147483648, status: 'TODO', position: 0 }],
    [{ ticketId: 1, status: 'TODO' }],
    [{ ticketId: 1, status: 'TODO', position: 1.5 }],
    [{ ticketId: 1, status: 'TODO', position: 2147483648 }],
    [{ ticketId: 1, status: 'TODO', position: -2147483649 }],
    ['{"ticketId":'],
    ['null'],
  ])('007-15: %j는 400', async (body) => {
    const { status, data } = await reorder(body);

    expect(status).toBe(400);
    expect(data).toEqual(INVALID_REQUEST);
  });

  it('DB 실패는 500', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    failFakeDb(new Error('secret db detail'));

    const { status, data } = await reorder({ ticketId: 1, status: 'TODO', position: 0 });

    expect(status).toBe(500);
    expect(data).toEqual(INTERNAL);
    consoleError.mockRestore();
  });
});
