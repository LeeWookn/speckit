import { NextRequest, NextResponse } from 'next/server';
import { createTicketSchema } from '@/shared/validations/ticket';
import * as ticketService from '@/server/services/ticketService';
import { internalErrorResponse } from '@/server/middleware/errorResponse';
import { parseBody } from '@/server/middleware/parseRequest';

// 조회 결과는 요청 시각에 따라 달라지므로 빌드 시점에 캐시하지 않는다.
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await ticketService.getBoard());
  } catch (error) {
    return internalErrorResponse('GET /api/tickets', error);
  }
}

export async function POST(request: NextRequest) {
  const input = await parseBody(request, createTicketSchema);
  if (!input.success) return input.response;

  try {
    const ticket = await ticketService.create(input.data);

    return NextResponse.json(ticket, { status: 201 });
  } catch (error) {
    return internalErrorResponse('POST /api/tickets', error);
  }
}
