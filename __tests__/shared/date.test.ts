/**
 * @jest-environment node
 */

import { getTodayInSeoul } from '@/shared/utils/date';

describe('getTodayInSeoul', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ['2026-01-31T14:59:59.999Z', '2026-01-31'],
    ['2026-01-31T15:00:00.000Z', '2026-02-01'],
    ['2026-12-31T15:00:00.000Z', '2027-01-01'],
  ])('%s의 서울 날짜는 %s이다', (now, expected) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(now));

    expect(getTodayInSeoul()).toBe(expected);
  });
});
