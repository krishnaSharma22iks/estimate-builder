import assert from "node:assert/strict";
import { test } from "node:test";
import {
  closeDueAttendanceSessions,
  startAutoClockOutScheduler,
} from "../src/services/autoClockOut.js";
import {
  calculateAttendanceDuration,
  getOfficeCutoff,
  getOfficeDateString,
} from "../src/services/memberActivityTime.js";

test("office dates and cutoff use Asia/Kolkata", () => {
  assert.equal(getOfficeDateString(new Date("2026-12-07T20:00:00.000Z")), "2026-12-08");
  assert.equal(getOfficeCutoff("2026-12-08", 19).toISOString(), "2026-12-08T13:30:00.000Z");
  assert.throws(() => getOfficeCutoff("2026-02-31", 19), /Invalid office date/);
});

test("attendance duration records elapsed time and time after 6 PM separately", () => {
  const duration = calculateAttendanceDuration(
    "2026-12-08",
    new Date("2026-12-08T03:30:00.000Z"),
    new Date("2026-12-08T13:30:00.000Z")
  );
  assert.deepEqual(duration, { workingHours: 10, overtimeHours: 1 });
});

test("automatic clock-out uses the 7 PM cutoff and updates an active record once", async () => {
  const attendance = {
    id: 5,
    date: "2026-12-08",
    clockIn: new Date("2026-12-08T03:30:00.000Z"),
    clockOut: null,
    status: "CLOCKED_IN",
  };
  const db = {
    attendance: {
      findMany: async () => attendance.status === "CLOCKED_IN" ? [attendance] : [],
      updateMany: async ({ where, data }) => {
        if (
          attendance.id !== where.id ||
          attendance.status !== where.status ||
          attendance.clockOut !== where.clockOut
        ) return { count: 0 };
        Object.assign(attendance, data);
        return { count: 1 };
      },
    },
  };
  const now = new Date("2026-12-08T13:35:00.000Z");

  assert.equal(await closeDueAttendanceSessions({ db, now }), 1);
  assert.equal(attendance.clockOut.toISOString(), "2026-12-08T13:30:00.000Z");
  assert.equal(attendance.clockOutSource, "AUTO");
  assert.equal(attendance.workingHours, 10);
  assert.equal(attendance.status, "CLOCKED_OUT");
  assert.equal(await closeDueAttendanceSessions({ db, now }), 0);
});

test("automatic clock-out does not close a session before 7 PM", async () => {
  let updateCount = 0;
  const db = {
    attendance: {
      findMany: async () => [{
        id: 7,
        date: "2026-12-08",
        clockIn: new Date("2026-12-08T03:30:00.000Z"),
      }],
      updateMany: async () => {
        updateCount += 1;
        return { count: 1 };
      },
    },
  };
  assert.equal(await closeDueAttendanceSessions({
    db,
    now: new Date("2026-12-08T13:29:59.000Z"),
  }), 0);
  assert.equal(updateCount, 0);
});

test("the backend worker runs its catch-up check on startup", async () => {
  let closed = false;
  const attendance = {
    id: 8,
    date: "2026-12-08",
    clockIn: new Date("2026-12-08T03:30:00.000Z"),
    clockOut: null,
    status: "CLOCKED_IN",
  };
  const db = {
    attendance: {
      findMany: async () => closed ? [] : [attendance],
      updateMany: async ({ data }) => {
        closed = true;
        Object.assign(attendance, data);
        return { count: 1 };
      },
    },
  };
  const stop = startAutoClockOutScheduler({
    db,
    intervalMs: 60_000,
    now: () => new Date("2026-12-08T13:35:00.000Z"),
  });
  await new Promise((resolve) => setImmediate(resolve));
  stop();

  assert.equal(closed, true);
  assert.equal(attendance.clockOutSource, "AUTO");
});
