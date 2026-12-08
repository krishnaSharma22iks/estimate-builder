export const OFFICE_TIME_ZONE = "Asia/Kolkata";
export const OFFICE_START_HOUR = 9;
export const OFFICE_END_HOUR = 18;
export const AUTOMATIC_CLOCK_OUT_HOUR = 19;

export const getOfficeDateString = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: OFFICE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

export const formatOfficeTime = (date) =>
  date
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: OFFICE_TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(date))
    : "-";

export const getOfficeCutoff = (dateString, hour) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString) || !Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new Error("Invalid office date or hour.");
  }
  const [year, month, day] = dateString.split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.toISOString().slice(0, 10) !== dateString) {
    throw new Error(`Invalid office date: ${dateString}`);
  }
  const desiredLocalTime = Date.UTC(year, month - 1, day, hour);
  let timestamp = desiredLocalTime;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: OFFICE_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(timestamp));
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const representedAsUtc = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
      Number(values.second)
    );
    const correction = desiredLocalTime - representedAsUtc;
    timestamp += correction;
    if (correction === 0) break;
  }
  return new Date(timestamp);
};

export const getOfficeDayBounds = (dateString) => {
  const [year, month, day] = dateString.split("-").map(Number);
  const nextDate = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  return {
    start: getOfficeCutoff(dateString, 0),
    end: getOfficeCutoff(nextDate, 0),
  };
};

export const calculateAttendanceDuration = (date, clockIn, clockOut) => {
  const start = new Date(clockIn).getTime();
  const end = new Date(clockOut).getTime();
  const elapsedMs = Math.max(0, end - start);
  const overtimeStart = getOfficeCutoff(date, OFFICE_END_HOUR).getTime();
  const overtimeMs = Math.max(0, end - Math.max(start, overtimeStart));

  return {
    workingHours: Math.round((elapsedMs / 3_600_000) * 100) / 100,
    overtimeHours: Math.round((overtimeMs / 3_600_000) * 100) / 100,
  };
};
