ALTER TABLE "Attendance"
ADD COLUMN "clockInLatitude" DOUBLE PRECISION,
ADD COLUMN "clockInLongitude" DOUBLE PRECISION,
ADD COLUMN "clockInLocationAccuracy" DOUBLE PRECISION,
ADD COLUMN "clockOutSource" TEXT;

CREATE INDEX "Attendance_status_clockOut_idx"
ON "Attendance"("status", "clockOut");
