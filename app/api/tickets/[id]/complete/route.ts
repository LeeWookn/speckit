import { NextRequest, NextResponse } from 'next/server';
import { ticketIdSchema } from '@/shared/validations/ticket';
import * as ticketService from '@/server/services/ticketService';
import {
  internalErrorResponse,
  ticketNotFoundResponse,
} from '@/server/middleware/errorResponse';
import { parseInput } from '@/server/middleware/parseRequest';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(_request: NextRequest, { params }: RouteContext) {
  const id = parseInput(ticketIdSchema, (await params).id);
  if (!id.success) return id.response;

  try {
    const ticket = await ticketService.complete(id.data);

    return ticket ? NextResponse.json(ticket) : ticketNotFoundResponse();
  } catch (error) {
    return internalErrorResponse('PATCH /api/tickets/:id/complete', error);
  }
}
