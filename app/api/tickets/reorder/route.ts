import { NextRequest, NextResponse } from 'next/server';
import { reorderTicketSchema } from '@/shared/validations/ticket';
import * as ticketService from '@/server/services/ticketService';
import {
  internalErrorResponse,
  ticketNotFoundResponse,
} from '@/server/middleware/errorResponse';
import { parseBody } from '@/server/middleware/parseRequest';

export async function PATCH(request: NextRequest) {
  const input = await parseBody(request, reorderTicketSchema);
  if (!input.success) return input.response;

  try {
    const result = await ticketService.reorder(input.data);

    return result ? NextResponse.json(result) : ticketNotFoundResponse();
  } catch (error) {
    return internalErrorResponse('PATCH /api/tickets/reorder', error);
  }
}
