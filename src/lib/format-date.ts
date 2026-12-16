const styles = {
  long: { dateStyle: "long", timeStyle: "short" },
  medium: { dateStyle: "medium", timeStyle: "short" },
  day: { dateStyle: "medium" },
  time: { hour: "2-digit", minute: "2-digit" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateStyle = keyof typeof styles;
export type DateZone = { locale?: string; timeZone?: string };

const formatters = new Map<string, Intl.DateTimeFormat>();

export function formatDate(style: DateStyle, value: Date | string | number, zone: DateZone = {}) {
  const key = `${style}|${zone.locale ?? ""}|${zone.timeZone ?? ""}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(zone.locale, { ...styles[style], timeZone: zone.timeZone });
    formatters.set(key, formatter);
  }
  return formatter.format(new Date(value));
}
