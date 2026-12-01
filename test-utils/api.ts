import { NextRequest } from 'next/server';

export const NOW = new Date('2026-02-01T03:00:00.000Z');

export const NOT_FOUND = {
  error: { code: 'TICKET_NOT_FOUND', message: '티켓을 찾을 수 없습니다' },
};

export const INTERNAL = {
  error: { code: 'INTERNAL_ERROR', message: '서버 내부 오류가 발생했습니다' },
};

export function validationError(message: string) {
  return { error: { code: 'VALIDATION_ERROR', message } };
}

export const INVALID_IDS = ['abc', '0', '-1', '1.5', '2147483648'];

/** body가 문자열이면 그대로, 아니면 JSON으로 직렬화해 보낸다. */
export function request(method: string, path: string, body?: unknown) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body:
      body === undefined || typeof body === 'string'
        ? body
        : JSON.stringify(body),
  });
}

export function idContext(id: string | number) {
  return { params: Promise.resolve({ id: String(id) }) };
}
