import {
  AUTOMATIC_CLOCK_OUT_HOUR,
  calculateAttendanceDuration,
  getOfficeCutoff,
} from "./memberActivityTime.js";

const resolveDatabase = async (db) => {
  if (db) return db;
  return (await import("../config/database.js")).default;
};

export const closeDueAttendanceSessions = async ({ db, now = new Date() } = {}) => {
  const database = await resolveDatabase(db);
  const activeAttendances = await database.attendance.findMany({
    where: { status: "CLOCKED_IN", clockOut: null },
    select: { id: true, date: true, clockIn: true },
  });

  let closedCount = 0;
  for (const attendance of activeAttendances) {
    let clockOut;
    let workingHours;
    try {
      clockOut = getOfficeCutoff(attendance.date, AUTOMATIC_CLOCK_OUT_HOUR);
      ({ workingHours } = calculateAttendanceDuration(
        attendance.date,
        attendance.clockIn,
        clockOut
      ));
    } catch (error) {
      console.error(`Automatic clock-out skipped attendance ${attendance.id}:`, error);
      continue;
    }
    if (now < clockOut) continue;

    const result = await database.attendance.updateMany({
      where: {
        id: attendance.id,
        status: "CLOCKED_IN",
        clockOut: null,
      },
      data: {
        clockOut,
        clockOutSource: "AUTO",
        workingHours,
        status: "CLOCKED_OUT",
      },
    });
    closedCount += result.count;
  }

  return closedCount;
};

export const startAutoClockOutScheduler = ({
  db,
  intervalMs = 60_000,
  now = () => new Date(),
  runOnStart = true,
} = {}) => {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const closedCount = await closeDueAttendanceSessions({ db, now: now() });
      if (closedCount > 0) {
        console.info(`Automatically clocked out ${closedCount} attendance session(s).`);
      }
    } catch (error) {
      console.error("Automatic attendance clock-out failed:", error);
    } finally {
      running = false;
    }
  };

  if (runOnStart) void run();
  const timer = setInterval(run, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
};
