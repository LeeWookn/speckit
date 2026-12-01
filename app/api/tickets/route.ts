import { NextRequest, NextResponse } from 'next/server';
import {
  createTicketSchema,
  INVALID_REQUEST_MESSAGE,
} from '@/shared/validations/ticket';
import * as ticketService from '@/server/services/ticketService';
import { ERROR_CODE, errorResponse } from '@/server/middleware/errorResponse';

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, ERROR_CODE.VALIDATION_ERROR, INVALID_REQUEST_MESSAGE);
  }

  const validationResult = createTicketSchema.safeParse(body);

  if (!validationResult.success) {
    const firstError = validationResult.error.errors[0];
    return errorResponse(400, ERROR_CODE.VALIDATION_ERROR, firstError.message);
  }

  try {
    const ticket = await ticketService.create(validationResult.data);

    return NextResponse.json(ticket, { status: 201 });
  } catch (error) {
    // 원인은 서버 로그에만 남기고 응답에는 노출하지 않는다.
    console.error('POST /api/tickets 실패:', error);
    return errorResponse(500, ERROR_CODE.INTERNAL_ERROR, '서버 내부 오류가 발생했습니다');
  }
}
