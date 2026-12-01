/**
 * @jest-environment node
 *
 * TC-API-003: GET /api/tickets/:id
 * TC-API-004: PATCH /api/tickets/:id
 * TC-API-005: PATCH /api/tickets/:id/complete
 * TC-API-006: DELETE /api/tickets/:id
 */
import { DELETE, GET, PATCH } from '@/app/api/tickets/[id]/route';
import { PATCH as COMPLETE } from '@/app/api/tickets/[id]/complete/route';
import {
  failFakeDb,
  findRow,
  resetFakeDb,
  seedTicket,
} from '../../test-utils/fakeDb';
import {
  INTERNAL,
  INVALID_IDS,
  NOT_FOUND,
  NOW,
  idContext,
  request,
  validationError,
} from '../../test-utils/api';

jest.mock('drizzle-orm', () => require('../../test-utils/fakeDb').mockDrizzleOrm());
jest.mock('@/server/db', () => ({ db: require('../../test-utils/fakeDb').fakeDb }));

const BAD_ID = validationError('티켓 ID가 올바르지 않습니다');

async function read(response: Response) {
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null, text };
}

const getTicket = async (id: string | number) =>
  read(await GET(request('GET', `/api/tickets/${id}`), idContext(id)));
const patchTicket = async (id: string | number, body: unknown) =>
  read(await PATCH(request('PATCH', `/api/tickets/${id}`, body), idContext(id)));
const completeTicket = async (id: string | number) =>
  read(
    await COMPLETE(request('PATCH', `/api/tickets/${id}/complete`), idContext(id))
  );
const deleteTicket = async (id: string | number) =>
  read(await DELETE(request('DELETE', `/api/tickets/${id}`), idContext(id)));

const fullTicket = {
  title: '기존 제목',
  description: '기존 설명',
  priority: 'HIGH',
  position: 1024,
  plannedStartDate: '2026-02-10',
  dueDate: '2026-02-15',
};

beforeEach(() => {
  resetFakeDb();
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('TC-API-003: 상세 조회', () => {
  it('003-1, 003-4: 전체 필드와 isOverdue를 반환한다', async () => {
    seedTicket(fullTicket);

    const { status, data } = await getTicket(1);

    expect(status).toBe(200);
    expect(data).toEqual({
      ...fullTicket,
      id: 1,
      status: 'BACKLOG',
      startedAt: null,
      completedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      isOverdue: false,
    });
  });

  it('003-2: 없는 티켓은 404', async () => {
    const { status, data } = await getTicket(999);

    expect(status).toBe(404);
    expect(data).toEqual(NOT_FOUND);
  });
});

describe('003-3: 잘못된 ID는 모든 :id API에서 400', () => {
  it.each(INVALID_IDS)('"%s"', async (id) => {
    const results = [
      await getTicket(id),
      await patchTicket(id, { title: 'x' }),
      await completeTicket(id),
      await deleteTicket(id),
    ];

    for (const result of results) {
      expect(result.status).toBe(400);
      expect(result.data).toEqual(BAD_ID);
    }
  });
});

describe('TC-API-004: 수정', () => {
  beforeEach(() => {
    seedTicket(fullTicket);
  });

  it('004-1: 제목만 수정하고 나머지는 유지한다', async () => {
    const { status, data } = await patchTicket(1, { title: '새 제목' });

    expect(status).toBe(200);
    expect(data).toMatchObject({ ...fullTicket, title: '새 제목', isOverdue: false });
  });

  it.each([
    ['004-2', { priority: 'LOW' }],
    ['004-3', { description: null }],
    ['004-4', { dueDate: null }],
    ['004-5', { plannedStartDate: '2026-03-01' }],
    ['004-6', { plannedStartDate: null }],
  ])('%s: %j', async (_id, body) => {
    const { status, data } = await patchTicket(1, body);

    expect(status).toBe(200);
    expect(data).toMatchObject({ ...fullTicket, ...body });
    expect(findRow(1)).toMatchObject(body);
  });

  it('004-7: 없는 티켓은 404', async () => {
    const { status, data } = await patchTicket(999, { title: 'x' });

    expect(status).toBe(404);
    expect(data).toEqual(NOT_FOUND);
  });

  it('004-8: updatedAt을 갱신한다', async () => {
    const { data } = await patchTicket(1, { title: '새 제목' });

    expect(data.updatedAt).toBe(NOW.toISOString());
  });

  it('빈 객체는 허용하고 updatedAt만 갱신한다', async () => {
    const { status, data } = await patchTicket(1, {});

    expect(status).toBe(200);
    expect(data).toMatchObject({ ...fullTicket, updatedAt: NOW.toISOString() });
  });

  it('004-9: 시스템 필드는 무시한다', async () => {
    const { status, data } = await patchTicket(1, {
      status: 'DONE',
      position: 5,
      startedAt: NOW.toISOString(),
      completedAt: NOW.toISOString(),
      id: 77,
    });

    expect(status).toBe(200);
    expect(data).toMatchObject({
      id: 1,
      status: 'BACKLOG',
      position: 1024,
      startedAt: null,
      completedAt: null,
    });
  });

  it.each([
    [{ title: '' }, '제목을 입력해주세요'],
    [{ title: '  ' }, '제목을 입력해주세요'],
    [{ title: 'a'.repeat(201) }, '제목은 200자 이내로 입력해주세요'],
    [{ description: 'a'.repeat(1001) }, '설명은 1000자 이내로 입력해주세요'],
    [{ priority: 'URGENT' }, '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요'],
    [{ priority: null }, '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요'],
    [{ dueDate: '2020-01-01' }, '종료예정일은 오늘 이후 날짜를 선택해주세요'],
    [{ dueDate: '2026-02-30' }, '날짜는 YYYY-MM-DD 형식으로 입력해주세요'],
    [{ plannedStartDate: '' }, '날짜는 YYYY-MM-DD 형식으로 입력해주세요'],
    [{ title: null }, '요청 형식이 올바르지 않습니다'],
    ['{"title":', '요청 형식이 올바르지 않습니다'],
    ['null', '요청 형식이 올바르지 않습니다'],
  ])('검증 에러 %j', async (body, message) => {
    const before = findRow(1);

    const { status, data } = await patchTicket(1, body);

    expect(status).toBe(400);
    expect(data).toEqual(validationError(message));
    expect(findRow(1)).toEqual(before);
  });
});

describe('TC-API-005: 완료', () => {
  beforeEach(() => {
    seedTicket({ ...fullTicket, status: 'IN_PROGRESS', startedAt: new Date('2026-01-28T00:00:00Z') });
    seedTicket({ status: 'DONE', position: -2048, completedAt: NOW });
    seedTicket({ status: 'TODO', position: -9999 });
  });

  it('005-1, 005-2, 005-5: DONE으로 바꾸고 completedAt, updatedAt을 설정한다', async () => {
    const { status, data } = await completeTicket(1);

    expect(status).toBe(200);
    expect(data).toMatchObject({
      id: 1,
      status: 'DONE',
      startedAt: '2026-01-28T00:00:00.000Z',
      completedAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
    expect(data).not.toHaveProperty('isOverdue');
  });

  it('005-3: Done 칼럼 맨 위에 배치한다', async () => {
    const { data } = await completeTicket(1);

    expect(data.position).toBe(-3072);
  });

  it('005-3: Done이 비어 있으면 position은 -1024', async () => {
    resetFakeDb();
    seedTicket({ status: 'TODO', position: 5 });

    const { data } = await completeTicket(1);

    expect(data.position).toBe(-1024);
  });

  it('005-4: 없는 티켓은 404', async () => {
    const { status, data } = await completeTicket(999);

    expect(status).toBe(404);
    expect(data).toEqual(NOT_FOUND);
  });
});

describe('TC-API-006: 삭제', () => {
  it('006-1: 본문 없이 204를 반환하고, 재조회하면 404', async () => {
    seedTicket();
    seedTicket();

    const { status, text } = await deleteTicket(1);

    expect(status).toBe(204);
    expect(text).toBe('');
    expect((await getTicket(1)).status).toBe(404);
    expect(findRow(2)).toBeDefined();
  });

  it('006-2: 없는 티켓은 404', async () => {
    const { status, data } = await deleteTicket(999);

    expect(status).toBe(404);
    expect(data).toEqual(NOT_FOUND);
  });
});

describe('DB 실패는 모든 :id API에서 500', () => {
  it.each([
    ['조회', () => getTicket(1)],
    ['수정', () => patchTicket(1, { title: 'x' })],
    ['완료', () => completeTicket(1)],
    ['삭제', () => deleteTicket(1)],
  ])('%s', async (_name, call) => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    failFakeDb(new Error('secret db detail'));

    const { status, data } = await call();

    expect(status).toBe(500);
    expect(data).toEqual(INTERNAL);
    consoleError.mockRestore();
  });
});
