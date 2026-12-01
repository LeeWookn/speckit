import type { ZodType, ZodTypeDef } from 'zod';
import { INVALID_REQUEST_MESSAGE } from '@/shared/validations/ticket';
import { validationErrorResponse } from './errorResponse';

type ParseResult<T> =
  | { success: true; data: T }
  | { success: false; response: ReturnType<typeof validationErrorResponse> };

export function parseInput<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
  input: unknown
): ParseResult<T> {
  const result = schema.safeParse(input);

  if (!result.success) {
    return {
      success: false,
      response: validationErrorResponse(result.error.errors[0].message),
    };
  }

  return { success: true, data: result.data };
}

export async function parseBody<T>(
  request: Request,
  schema: ZodType<T, ZodTypeDef, unknown>
): Promise<ParseResult<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      success: false,
      response: validationErrorResponse(INVALID_REQUEST_MESSAGE),
    };
  }

  return parseInput(schema, body);
}
