/**
 * End of a report's date range. A plain date ("2026-03-31") means the whole of that day,
 * so it is moved to the last millisecond; a value with a time of day is used as given.
 */
export const toEndOfDay = (value: unknown): Date => {
  const date = new Date(value as string);
  const isPlainDate = date.getTime() % 86_400_000 === 0;
  if (isPlainDate) date.setUTCHours(23, 59, 59, 999);
  return date;
};
