const seoulDateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Asia/Seoul 기준 오늘 날짜를 YYYY-MM-DD로 반환한다. */
export function getTodayInSeoul(): string {
  // 로케일별 출력 순서에 의존하지 않도록 부분 값을 직접 조합한다.
  const parts = seoulDateFormat.formatToParts(new Date());
  const valueOf = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';

  return `${valueOf('year')}-${valueOf('month')}-${valueOf('day')}`;
}
