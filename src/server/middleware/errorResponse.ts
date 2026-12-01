import { NextResponse } from 'next/server';

export const ERROR_CODE = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  TICKET_NOT_FOUND: 'TICKET_NOT_FOUND',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODE)[keyof typeof ERROR_CODE];

export function errorResponse(status: number, code: ErrorCode, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function validationErrorResponse(message: string) {
  return errorResponse(400, ERROR_CODE.VALIDATION_ERROR, message);
}

export function ticketNotFoundResponse() {
  return errorResponse(404, ERROR_CODE.TICKET_NOT_FOUND, '티켓을 찾을 수 없습니다');
}

/** 원인은 서버 로그에만 남기고 응답에는 노출하지 않는다. */
export function internalErrorResponse(context: string, error: unknown) {
  console.error(`${context} 실패:`, error);
  return errorResponse(500, ERROR_CODE.INTERNAL_ERROR, '서버 내부 오류가 발생했습니다');
}
