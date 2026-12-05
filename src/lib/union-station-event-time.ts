export function isValidUnionStationEventTime(start: string, end: string) {
  if (!start || !end || start === end) return false;
  return end > start || end <= "02:00";
}
