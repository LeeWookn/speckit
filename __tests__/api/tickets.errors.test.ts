/**
 * @jest-environment node
 *
 * TC-API-001: POST /api/tickets — 실패 처리 (001-14, 001-17, 001-18)
 * 서비스 호출 여부와 실패를 제어하기 위해 factory mock을 사용한다.
 */

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/tickets/route';
import * as ticketService from '@/server/services/ticketService';

jest.mock('@/server/services/ticketService', () => ({ create: jest.fn() }));

const mockCreate = jest.mocked(ticketService.create);

function createRawRequest(rawBody: string) {
  return new NextRequest('http://localhost:3000/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: rawBody,
  });
}

beforeEach(() => {
  mockCreate.mockReset();
});

describe('POST /api/tickets 실패 처리', () => {
  it('JSON으로 해석할 수 없으면 400을 반환한다 (001-14)', async () => {
    const response = await POST(createRawRequest('{"title":'));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: '요청 형식이 올바르지 않습니다',
      },
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('서비스가 실패하면 내부 정보 없이 500을 반환한다 (001-17)', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const failure = new Error('connection refused: db-host:5432 user=secret');
    mockCreate.mockRejectedValue(failure);

    try {
      const response = await POST(createRawRequest('{"title":"ok"}'));

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: '서버 내부 오류가 발생했습니다',
        },
      });
      expect(consoleError).toHaveBeenCalledWith(expect.any(String), failure);
    } finally {
      consoleError.mockRestore();
    }
  });

  it('검증에 실패하면 서비스를 호출하지 않는다', async () => {
    const response = await POST(createRawRequest('{"title":""}'));

    expect(response.status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('시스템 필드는 서비스에 전달하지 않는다 (001-18)', async () => {
    mockCreate.mockResolvedValue({
      id: 1,
      title: 'ok',
      description: null,
      status: 'BACKLOG',
      priority: 'MEDIUM',
      position: -1024,
      plannedStartDate: null,
      dueDate: null,
      startedAt: null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const response = await POST(
      createRawRequest(
        JSON.stringify({
          title: 'ok',
          id: 99,
          status: 'DONE',
          position: 5,
          startedAt: '2026-01-01T00:00:00.000Z',
          completedAt: '2026-01-01T00:00:00.000Z',
        })
      )
    );

    expect(response.status).toBe(201);
    expect(mockCreate).toHaveBeenCalledWith({ title: 'ok' });
  });
});
