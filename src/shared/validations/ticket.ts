import { z } from 'zod';
import { TICKET_PRIORITY, TICKET_STATUS } from '@/shared/types';
import { getTodayInSeoul } from '@/shared/utils/date';

export const INVALID_REQUEST_MESSAGE = '요청 형식이 올바르지 않습니다';
export const INVALID_ID_MESSAGE = '티켓 ID가 올바르지 않습니다';
const INVALID_DATE_MESSAGE = '날짜는 YYYY-MM-DD 형식으로 입력해주세요';

// PostgreSQL integer 범위
const INT_MAX = 2147483647;
const INT_MIN = -2147483648;

// 연도 0000이 아닌 실제로 존재하는 날짜인지 확인한다.
// zod는 regex가 실패해도 refine을 실행하므로, 어떤 문자열에도 예외를 던지면 안 된다.
function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime()) || value.startsWith('0000')) return false;

  // 2026-02-30처럼 다음 달로 넘어가는 값은 되돌린 문자열이 입력과 달라진다.
  return date.toISOString().slice(0, 10) === value;
}

const titleSchema = z
  .string({
    required_error: '제목을 입력해주세요',
    invalid_type_error: INVALID_REQUEST_MESSAGE,
  })
  .min(1, '제목을 입력해주세요')
  .max(200, '제목은 200자 이내로 입력해주세요')
  .refine((val) => val.trim().length > 0, '제목을 입력해주세요');

const descriptionSchema = z
  .string({ invalid_type_error: INVALID_REQUEST_MESSAGE })
  .max(1000, '설명은 1000자 이내로 입력해주세요');

const prioritySchema = z.enum(
  [TICKET_PRIORITY.LOW, TICKET_PRIORITY.MEDIUM, TICKET_PRIORITY.HIGH],
  {
    errorMap: () => ({ message: '우선순위는 LOW, MEDIUM, HIGH 중 선택해주세요' }),
  }
);

const dateSchema = z
  .string({ invalid_type_error: INVALID_DATE_MESSAGE })
  .regex(/^\d{4}-\d{2}-\d{2}$/, INVALID_DATE_MESSAGE)
  .refine(isRealDate, INVALID_DATE_MESSAGE);

const dueDateSchema = dateSchema.refine(
  // 형식 오류는 dateSchema가 알리므로, 과거 검사는 유효한 날짜에만 적용한다.
  (val) => !isRealDate(val) || val >= getTodayInSeoul(),
  '종료예정일은 오늘 이후 날짜를 선택해주세요'
);

export const createTicketSchema = z.object(
  {
    title: titleSchema,
    description: descriptionSchema.optional(),
    priority: prioritySchema.optional(),
    plannedStartDate: dateSchema.optional(),
    dueDate: dueDateSchema.optional(),
  },
  { invalid_type_error: INVALID_REQUEST_MESSAGE }
);

export const updateTicketSchema = z.object(
  {
    title: titleSchema.optional(),
    description: descriptionSchema.nullable().optional(),
    priority: prioritySchema.optional(),
    plannedStartDate: dateSchema.nullable().optional(),
    dueDate: dueDateSchema.nullable().optional(),
  },
  { invalid_type_error: INVALID_REQUEST_MESSAGE }
);

const integerSchema = (min: number) =>
  z
    .number({
      required_error: INVALID_REQUEST_MESSAGE,
      invalid_type_error: INVALID_REQUEST_MESSAGE,
    })
    .int(INVALID_REQUEST_MESSAGE)
    .min(min, INVALID_REQUEST_MESSAGE)
    .max(INT_MAX, INVALID_REQUEST_MESSAGE);

export const reorderTicketSchema = z.object(
  {
    ticketId: integerSchema(1),
    status: z.enum(
      [TICKET_STATUS.BACKLOG, TICKET_STATUS.TODO, TICKET_STATUS.IN_PROGRESS],
      {
        errorMap: () => ({
          message: '상태는 BACKLOG, TODO, IN_PROGRESS 중 선택해주세요',
        }),
      }
    ),
    position: integerSchema(INT_MIN),
  },
  { invalid_type_error: INVALID_REQUEST_MESSAGE }
);

/** path 파라미터의 티켓 ID. 검증에 성공하면 number를 반환한다. */
export const ticketIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, INVALID_ID_MESSAGE)
  .transform(Number)
  .refine((id) => id <= INT_MAX, INVALID_ID_MESSAGE);

export type CreateTicketSchema = z.infer<typeof createTicketSchema>;
