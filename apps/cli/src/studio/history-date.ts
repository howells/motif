/** Show saved runs in the terminal user's local time. */
export function historyDate(timestamp: string, includeTime = false): string {
  const date = new Date(timestamp);
  const day = date.toLocaleDateString();

  if (!includeTime) {
    return day;
  }

  const time = date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return `${day} ${time}`;
}
