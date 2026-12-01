/**
 * @jest-environment node
 *
 * TC-API-001: 티켓 생성 서비스 (001-10, 001-11, 001-21)
 * DB 쿼리 체인만 mock 처리하고 실제 서비스 로직을 검증한다.
 */

import { create } from '@/server/services/ticketService';

const mockWhere = jest.fn();
const mockValues = jest.fn();

jest.mock('@/server/db', () => ({
  db: {
    select: () => ({ from: () => ({ where: mockWhere }) }),
    insert: () => ({ values: mockValues }),
  },
}));

const createdAt = new Date('2026-02-01T00:00:00.000Z');

function givenMinPosition(minPosition: number | null) {
  mockWhere.mockResolvedValue([{ minPosition }]);
}

function insertedValues(): Record<string, unknown> {
  return mockValues.mock.calls[0][0];
}

beforeEach(() => {
  jest.clearAllMocks();
  mockValues.mockImplementation((values: Record<string, unknown>) => ({
    // DB가 기본값을 채워 돌려주는 동작을 흉내 낸다.
    returning: async () => [
      {
        id: 1,
        status: 'BACKLOG',
        startedAt: null,
        completedAt: null,
        createdAt,
        updatedAt: createdAt,
        ...values,
      },
    ],
  }));
});

describe('ticketService.create', () => {
  it('Backlog가 비어 있으면 position은 -1024이다', async () => {
    givenMinPosition(null);

    const ticket = await create({ title: '첫 티켓' });

    expect(insertedValues().position).toBe(-1024);
    expect(ticket.position).toBe(-1024);
  });

  it('기존 최솟값보다 1024 작은 position으로 맨 위에 배치한다', async () => {
    givenMinPosition(-1024);

    const ticket = await create({ title: '두 번째 티켓' });

    expect(insertedValues().position).toBe(-2048);
    expect(ticket.position).toBe(-2048);
  });

  it('생략한 입력에는 기본값을 적용한다', async () => {
    givenMinPosition(null);

    await create({ title: '제목만' });

    expect(insertedValues()).toMatchObject({
      title: '제목만',
      priority: 'MEDIUM',
      description: null,
      plannedStartDate: null,
      dueDate: null,
    });
  });

  it('시스템 필드는 지정하지 않고 startedAt, completedAt은 null이다', async () => {
    givenMinPosition(null);

    const ticket = await create({ title: '제목만' });

    expect(insertedValues()).not.toHaveProperty('status');
    expect(insertedValues()).not.toHaveProperty('startedAt');
    expect(insertedValues()).not.toHaveProperty('completedAt');
    expect(ticket.startedAt).toBeNull();
    expect(ticket.completedAt).toBeNull();
  });
});
