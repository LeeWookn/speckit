/**
 * @jest-environment node
 *
 * TC-API-001: POST /api/tickets — 티켓 생성
 * TDD Red 단계: 테스트만 작성, 구현 없음
 */

import { POST } from '@/app/api/tickets/route';
import { NextRequest } from 'next/server';

jest.mock('@/server/services/ticketService');

function createRequest(body: unknown) {
  return new NextRequest('http://localhost:3000/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/tickets', () => {
  // 마감일 검증이 실행 날짜에 의존하지 않도록 현재 시각을 고정한다.
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-02-01T00:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('정상 생성', () => {
    it('모든 필드를 포함한 티켓을 생성한다', async () => {
      // Given
      const request = createRequest({
        title: 'API 설계 문서 작성',
        description: 'REST API 엔드포인트와 요청/응답 형식을 정의한다',
        priority: 'HIGH',
        plannedStartDate: '2026-02-10',
        dueDate: '2026-02-15',
      });

      // When
      const response = await POST(request);
      const data = await response.json();

      // Then
      expect(response.status).toBe(201);
      expect(data).toMatchObject({
        title: 'API 설계 문서 작성',
        description: 'REST API 엔드포인트와 요청/응답 형식을 정의한다',
        status: 'BACKLOG',
        priority: 'HIGH',
        plannedStartDate: '2026-02-10',
        dueDate: '2026-02-15',
        startedAt: null,
        completedAt: null,
      });
      expect(data.id).toBeDefined();
      expect(data.position).toBeDefined();
      expect(data.createdAt).toBeDefined();
      expect(data.updatedAt).toBeDefined();
    });

    it('제목만으로 티켓을 생성하면 기본값이 적용된다', async () => {
      // Given
      const request = createRequest({
        title: '테스트 할일',
      });

      // When
      const response = await POST(request);
      const data = await response.json();

      // Then
      expect(response.status).toBe(201);
      expect(data).toMatchObject({
        title: '테스트 할일',
        description: null,
        status: 'BACKLOG',
        priority: 'MEDIUM',
        plannedStartDate: null,
        dueDate: null,
        startedAt: null,
        completedAt: null,
      });
    });
  });

  describe('상세 정보 설정', () => {
    it('서울 기준 오늘인 마감일을 허용한다', async () => {
      const response = await POST(
        createRequest({ title: '테스트', dueDate: '2026-02-01' })
      );

      expect(response.status).toBe(201);
    });

    it('시작예정일은 과거여도 허용한다', async () => {
      const response = await POST(
        createRequest({ title: '테스트', plannedStartDate: '2020-01-01' })
      );

      expect(response.status).toBe(201);
    });

    it('제목 200자와 설명 1000자를 허용한다', async () => {
      const response = await POST(
        createRequest({ title: 'a'.repeat(200), description: 'a'.repeat(1000) })
      );

      expect(response.status).toBe(201);
    });
  });

  describe('검증 에러', () => {
    it('제목이 없으면 400 에러를 반환한다', async () => {
      // Given
      const request = createRequest({});

      // When
      const response = await POST(request);
      const data = await response.json();

      // Then
      expect(response.status).toBe(400);
      expect(data.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: '제목을 입력해주세요',
      });
    });

    it('제목이 200자를 초과하면 400 에러를 반환한다', async () => {
      // Given
      const request = createRequest({
        title: 'a'.repeat(201),
      });

      // When
      const response = await POST(request);
      const data = await response.json();

      // Then
      expect(response.status).toBe(400);
      expect(data.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: '제목은 200자 이내로 입력해주세요',
      });
    });

    it('과거 마감일이면 400 에러를 반환한다', async () => {
      // Given
      const request = createRequest({
        title: '테스트',
        dueDate: '2020-01-01',
      });

      // When
      const response = await POST(request);
      const data = await response.json();

      // Then
      expect(response.status).toBe(400);
      expect(data.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: '종료예정일은 오늘 이후 날짜를 선택해주세요',
      });
    });

    it('잘못된 우선순위면 400 에러를 반환한다', async () => {
      // Given
      const request = createRequest({
        title: '테스트',
        priority: 'URGENT',
      });

      // When
      const response = await POST(request);
      const data = await response.json();

      // Then
      expect(response.status).toBe(400);
      expect(data.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요',
      });
    });

    const TITLE_REQUIRED = '제목을 입력해주세요';
    const INVALID_DATE = '날짜는 YYYY-MM-DD 형식으로 입력해주세요';
    const INVALID_REQUEST = '요청 형식이 올바르지 않습니다';
    const INVALID_PRIORITY = '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요';

    async function expectValidationError(body: unknown, message: string) {
      const response = await POST(createRequest(body));
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toEqual({ code: 'VALIDATION_ERROR', message });
    }

    it.each([
      ['빈 제목 (001-4)', { title: '' }, TITLE_REQUIRED],
      ['공백 제목 (001-5)', { title: '   ' }, TITLE_REQUIRED],
      [
        '설명 1001자 (001-7)',
        { title: 'ok', description: 'a'.repeat(1001) },
        '설명은 1000자 이내로 입력해주세요',
      ],
    ])('%s는 400을 반환한다', async (_name, body, message) => {
      await expectValidationError(body, message);
    });

    it.each(['dueDate', 'plannedStartDate'])(
      '%s의 형식이 틀리면 400을 반환한다 (001-12)',
      async (field) => {
        await expectValidationError(
          { title: 'ok', [field]: '2026/02/15' },
          INVALID_DATE
        );
      }
    );

    it.each(
      ['dueDate', 'plannedStartDate'].flatMap((field) =>
        ['2026-02-30', '2026-13-01', '0000-01-01', ''].map(
          (value) => [field, value] as const
        )
      )
    )('%s "%s"는 400을 반환한다 (001-13)', async (field, value) => {
      await expectValidationError({ title: 'ok', [field]: value }, INVALID_DATE);
    });

    it.each([[null], [[]], ['text']])(
      '객체가 아닌 본문 %j는 400을 반환한다 (001-15)',
      async (body) => {
        await expectValidationError(body, INVALID_REQUEST);
      }
    );

    it.each([
      [{ title: 5 }, INVALID_REQUEST],
      [{ title: 'ok', description: null }, INVALID_REQUEST],
      [{ title: 'ok', priority: 5 }, INVALID_PRIORITY],
      [{ title: 'ok', dueDate: 5 }, INVALID_DATE],
    ])('타입 오류 %j는 400을 반환한다 (001-16)', async (body, message) => {
      await expectValidationError(body, message);
    });
  });

  describe('Asia/Seoul 날짜 경계 (001-19)', () => {
    it.each([
      ['2026-01-31T15:00:00.000Z', '2026-01-31', 400],
      ['2026-01-31T15:00:00.000Z', '2026-02-01', 201],
      ['2026-01-31T14:59:59.999Z', '2026-01-31', 201],
    ])('현재 %s에 마감일 %s는 %i', async (now, dueDate, status) => {
      jest.setSystemTime(new Date(now));

      const response = await POST(createRequest({ title: 'ok', dueDate }));
      const data = await response.json();

      expect(response.status).toBe(status);
      if (status === 400) {
        expect(data.error).toEqual({
          code: 'VALIDATION_ERROR',
          message: '종료예정일은 오늘 이후 날짜를 선택해주세요',
        });
      }
    });
  });
});
