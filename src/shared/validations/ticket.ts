import { z } from 'zod';
import { TICKET_PRIORITY } from '@/shared/types';
import { getTodayInSeoul } from '@/shared/utils/date';

export const INVALID_REQUEST_MESSAGE = '요청 형식이 올바르지 않습니다';
const INVALID_DATE_MESSAGE = '날짜는 YYYY-MM-DD 형식으로 입력해주세요';

// 연도 0000이 아닌 실제로 존재하는 날짜인지 확인한다.
// zod는 regex가 실패해도 refine을 실행하므로, 어떤 문자열에도 예외를 던지면 안 된다.
function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime()) || value.startsWith('0000')) return false;

  // 2026-02-30처럼 다음 달로 넘어가는 값은 되돌린 문자열이 입력과 달라진다.
  return date.toISOString().slice(0, 10) === value;
}

const dateSchema = z
  .string({ invalid_type_error: INVALID_DATE_MESSAGE })
  .regex(/^\d{4}-\d{2}-\d{2}$/, INVALID_DATE_MESSAGE)
  .refine(isRealDate, INVALID_DATE_MESSAGE);

export const createTicketSchema = z.object(
  {
    title: z
      .string({
        required_error: '제목을 입력해주세요',
        invalid_type_error: INVALID_REQUEST_MESSAGE,
      })
      .min(1, '제목을 입력해주세요')
      .max(200, '제목은 200자 이내로 입력해주세요')
      .refine((val) => val.trim().length > 0, '제목을 입력해주세요'),
    description: z
      .string({ invalid_type_error: INVALID_REQUEST_MESSAGE })
      .max(1000, '설명은 1000자 이내로 입력해주세요')
      .optional(),
    priority: z
      .enum([TICKET_PRIORITY.LOW, TICKET_PRIORITY.MEDIUM, TICKET_PRIORITY.HIGH], {
        errorMap: () => ({ message: '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요' }),
      })
      .optional(),
    plannedStartDate: dateSchema.optional(),
    dueDate: dateSchema
      .refine(
        // 형식 오류는 dateSchema가 알리므로, 과거 검사는 유효한 날짜에만 적용한다.
        (val) => !isRealDate(val) || val >= getTodayInSeoul(),
        '종료예정일은 오늘 이후 날짜를 선택해주세요'
      )
      .optional(),
  },
  { invalid_type_error: INVALID_REQUEST_MESSAGE }
);

export type CreateTicketSchema = z.infer<typeof createTicketSchema>;
