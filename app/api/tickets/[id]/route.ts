import { NextRequest, NextResponse } from 'next/server';
import { ticketIdSchema, updateTicketSchema } from '@/shared/validations/ticket';
import * as ticketService from '@/server/services/ticketService';
import {
  internalErrorResponse,
  ticketNotFoundResponse,
} from '@/server/middleware/errorResponse';
import { parseBody, parseInput } from '@/server/middleware/parseRequest';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const id = parseInput(ticketIdSchema, (await params).id);
  if (!id.success) return id.response;

  try {
    const ticket = await ticketService.getById(id.data);

    return ticket ? NextResponse.json(ticket) : ticketNotFoundResponse();
  } catch (error) {
    return internalErrorResponse('GET /api/tickets/:id', error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const id = parseInput(ticketIdSchema, (await params).id);
  if (!id.success) return id.response;

  const input = await parseBody(request, updateTicketSchema);
  if (!input.success) return input.response;

  try {
    const ticket = await ticketService.update(id.data, input.data);

    return ticket ? NextResponse.json(ticket) : ticketNotFoundResponse();
  } catch (error) {
    return internalErrorResponse('PATCH /api/tickets/:id', error);
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const id = parseInput(ticketIdSchema, (await params).id);
  if (!id.success) return id.response;

  try {
    const removed = await ticketService.remove(id.data);

    return removed
      ? new NextResponse(null, { status: 204 })
      : ticketNotFoundResponse();
  } catch (error) {
    return internalErrorResponse('DELETE /api/tickets/:id', error);
  }
}
