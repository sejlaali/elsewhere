const monthNames = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

export function parseTravelMonth(value: string) {
  const text = value.trim();
  const iso = /^(\d{4})-(\d{1,2})$/.exec(text);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    return year >= 2000 && month >= 1 && month <= 12 ? { year, month } : null;
  }

  const match = /^(?:([a-z]+)\s+(\d{4})|(\d{4})\s+([a-z]+))$/i.exec(text);
  if (match) {
    const name = (match[1] || match[4]).toLowerCase();
    const year = Number(match[2] || match[3]);
    const monthIndex = monthNames.indexOf(name);
    return monthIndex >= 0 && year >= 2000 ? { year, month: monthIndex + 1 } : null;
  }

  const name = text.toLowerCase();
  const monthIndex = monthNames.findIndex((month) => name === month || month.startsWith(name));
  if (monthIndex < 0) return null;
  const now = new Date();
  let year = now.getFullYear();
  if (monthIndex < now.getMonth()) year += 1;
  return { year, month: monthIndex + 1 };
}
