/**
 * @jest-environment node
 *
 * TC-API-001: POST /api/tickets — 티켓 생성
 * docs/TEST_CASES.md의 시나리오를 ID별로 옮긴 테스트.
 * Route Handler, Zod 검증, 서비스는 실제 코드를 실행하고 DB만 메모리로 대체한다.
 */

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/tickets/route';

type Row = Record<string, unknown>;

// DB 대체물. 이 테스트의 티켓은 모두 BACKLOG이므로 where 조건은 해석하지 않는다.
const mockRows: Row[] = [];
const mockInsert = jest.fn((values: Row) => ({
  returning: async () => {
    // 스키마의 DB 기본값을 흉내 낸다.
    const row: Row = {
      id: mockRows.length + 1,
      status: 'BACKLOG',
      startedAt: null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...values,
    };
    mockRows.push(row);
    return [row];
  },
}));

jest.mock('@/server/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: async () => [
          {
            minPosition: mockRows.length
              ? Math.min(...mockRows.map((row) => Number(row.position)))
              : null,
          },
        ],
      }),
    }),
    insert: () => ({ values: mockInsert }),
  },
}));

const MESSAGE = {
  titleRequired: '제목을 입력해주세요',
  titleTooLong: '제목은 200자 이내로 입력해주세요',
  descriptionTooLong: '설명은 1000자 이내로 입력해주세요',
  priority: '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요',
  pastDueDate: '종료예정일은 오늘 이후 날짜를 선택해주세요',
  date: '날짜는 YYYY-MM-DD 형식으로 입력해주세요',
  request: '요청 형식이 올바르지 않습니다',
  internal: '서버 내부 오류가 발생했습니다',
};

async function postRaw(rawBody: string) {
  const response = await POST(
    new NextRequest('http://localhost:3000/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: rawBody,
    })
  );

  return { status: response.status, data: await response.json() };
}

function post(body: unknown) {
  return postRaw(JSON.stringify(body));
}

async function expectValidationError(body: unknown, message: string) {
  const { status, data } = await post(body);

  expect(status).toBe(400);
  expect(data).toEqual({ error: { code: 'VALIDATION_ERROR', message } });
  expect(mockInsert).not.toHaveBeenCalled();
}

describe('TC-API-001: POST /api/tickets — 티켓 생성', () => {
  beforeEach(() => {
    mockRows.length = 0;
    mockInsert.mockClear();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-02-01T00:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('001-1: 필수 필드만으로 생성한다', async () => {
    const { status, data } = await post({ title: '테스트 할일' });

    expect(status).toBe(201);
    expect(data).toMatchObject({
      title: '테스트 할일',
      status: 'BACKLOG',
      priority: 'MEDIUM',
    });
  });

  it('001-2: 전체 필드로 생성하면 모든 필드가 반영된다', async () => {
    const input = {
      title: 'API 설계 문서 작성',
      description: 'REST API 엔드포인트와 요청/응답 형식을 정의한다',
      priority: 'HIGH',
      plannedStartDate: '2026-02-10',
      dueDate: '2026-02-15',
    };

    const { status, data } = await post(input);

    expect(status).toBe(201);
    expect(data).toMatchObject(input);
  });

  it('001-3: 제목이 없으면 400', async () => {
    await expectValidationError({}, MESSAGE.titleRequired);
  });

  it('001-4: 빈 제목이면 400', async () => {
    await expectValidationError({ title: '' }, MESSAGE.titleRequired);
  });

  it('001-5: 공백만 있는 제목이면 400', async () => {
    await expectValidationError({ title: '   ' }, MESSAGE.titleRequired);
  });

  it('001-6: 제목이 200자를 초과하면 400', async () => {
    await expectValidationError(
      { title: 'a'.repeat(201) },
      MESSAGE.titleTooLong
    );
  });

  it('001-7: 설명이 1000자를 초과하면 400', async () => {
    await expectValidationError(
      { title: 'ok', description: 'a'.repeat(1001) },
      MESSAGE.descriptionTooLong
    );
  });

  it('001-8: 잘못된 우선순위면 400', async () => {
    await expectValidationError(
      { title: 'ok', priority: 'URGENT' },
      MESSAGE.priority
    );
  });

  it('001-9: 과거 종료예정일이면 400', async () => {
    await expectValidationError(
      { title: 'ok', dueDate: '2020-01-01' },
      MESSAGE.pastDueDate
    );
  });

  it('001-10: 연속 생성하면 나중 티켓이 맨 위에 배치된다', async () => {
    const first = await post({ title: '첫 번째' });
    const second = await post({ title: '두 번째' });

    expect(second.data.position).toBeLessThan(first.data.position);
    expect(first.data.position - second.data.position).toBe(1024);
  });

  it('001-11: startedAt, completedAt의 초기값은 null이다', async () => {
    const { status, data } = await post({ title: 'ok' });

    expect(status).toBe(201);
    expect(data.startedAt).toBeNull();
    expect(data.completedAt).toBeNull();
  });

  it.each(['dueDate', 'plannedStartDate'])(
    '001-12: %s의 형식이 틀리면 400',
    async (field) => {
      await expectValidationError(
        { title: 'ok', [field]: '2026/02/15' },
        MESSAGE.date
      );
    }
  );

  describe.each(['dueDate', 'plannedStartDate'])('001-13: %s', (field) => {
    it.each(['2026-02-30', '2026-13-01', '0000-01-01', ''])(
      '존재하지 않는 날짜 "%s"는 400',
      async (value) => {
        await expectValidationError(
          { title: 'ok', [field]: value },
          MESSAGE.date
        );
      }
    );
  });

  it('001-14: 잘못된 JSON이면 400', async () => {
    const { status, data } = await postRaw('{"title":');

    expect(status).toBe(400);
    expect(data).toEqual({
      error: { code: 'VALIDATION_ERROR', message: MESSAGE.request },
    });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it.each([[null], [[]], ['text']])(
    '001-15: 객체가 아닌 본문 %j는 400',
    async (body) => {
      await expectValidationError(body, MESSAGE.request);
    }
  );

  it.each([
    [{ title: 5 }, MESSAGE.request],
    [{ title: 'ok', description: null }, MESSAGE.request],
    [{ title: 'ok', priority: 5 }, MESSAGE.priority],
    [{ title: 'ok', dueDate: 5 }, MESSAGE.date],
  ])('001-16: 타입 오류 %j는 400', async (body, message) => {
    await expectValidationError(body, message);
  });

  it('001-17: 저장 중 예외가 나면 내부 정보 없이 500', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    mockInsert.mockImplementationOnce(() => {
      throw new Error('connection refused: db-host:5432 user=secret');
    });

    try {
      const { status, data } = await post({ title: 'ok' });

      expect(status).toBe(500);
      expect(data).toEqual({
        error: { code: 'INTERNAL_ERROR', message: MESSAGE.internal },
      });
      expect(consoleError).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
    }
  });

  it('001-18: 시스템 필드는 무시한다', async () => {
    const { status, data } = await post({
      title: 'ok',
      id: 99,
      status: 'DONE',
      position: 5,
      startedAt: '2026-01-01T00:00:00.000Z',
      completedAt: '2026-01-01T00:00:00.000Z',
    });

    expect(status).toBe(201);
    expect(data).toMatchObject({
      id: 1,
      status: 'BACKLOG',
      position: -1024,
      startedAt: null,
      completedAt: null,
    });
    for (const key of ['id', 'status', 'startedAt', 'completedAt']) {
      expect(mockInsert.mock.calls[0][0]).not.toHaveProperty(key);
    }
  });

  describe('001-19: Asia/Seoul 날짜 경계', () => {
    it('서울의 날짜가 바뀐 뒤에는 전날 마감일을 거부한다', async () => {
      jest.setSystemTime(new Date('2026-01-31T15:00:00Z'));

      await expectValidationError(
        { title: 'ok', dueDate: '2026-01-31' },
        MESSAGE.pastDueDate
      );
    });

    it.each([
      ['2026-01-31T15:00:00Z', '2026-02-01'],
      ['2026-01-31T14:59:59.999Z', '2026-01-31'],
    ])('현재 %s에 마감일 %s는 허용한다', async (now, dueDate) => {
      jest.setSystemTime(new Date(now));

      const { status } = await post({ title: 'ok', dueDate });

      expect(status).toBe(201);
    });
  });

  it('001-20: 제목 200자와 설명 1000자를 허용한다', async () => {
    const { status } = await post({
      title: 'a'.repeat(200),
      description: 'a'.repeat(1000),
    });

    expect(status).toBe(201);
  });

  it('001-21: Backlog가 비어 있으면 첫 티켓의 position은 -1024', async () => {
    const { status, data } = await post({ title: '첫 티켓' });

    expect(status).toBe(201);
    expect(data.position).toBe(-1024);
  });
});
