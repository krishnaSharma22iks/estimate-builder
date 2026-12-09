CREATE TABLE "AssignmentReason" (
  "id" SERIAL NOT NULL,
  "name" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdById" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssignmentReason_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientAssignment" (
  "id" SERIAL NOT NULL,
  "clientId" INTEGER NOT NULL,
  "createdById" INTEGER,
  "assignedToId" INTEGER,
  "reasonId" INTEGER NOT NULL,
  "reasonName" TEXT NOT NULL,
  "instructions" TEXT,
  "assignedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dueDate" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'ASSIGNED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClientAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientAssignmentMachine" (
  "id" SERIAL NOT NULL,
  "assignmentId" INTEGER NOT NULL,
  "clientMachineId" INTEGER,
  "quotationItemId" INTEGER,
  "quotationId" INTEGER,
  "categoryName" TEXT NOT NULL,
  "machineName" TEXT NOT NULL,
  "model" TEXT,
  "quantity" DOUBLE PRECISION NOT NULL,
  "quotedAmount" DOUBLE PRECISION,
  "requirements" TEXT,
  "machineNotes" TEXT,
  "additionalDetails" TEXT,
  "attachments" TEXT,
  "quotationNumber" TEXT,
  "estimateDate" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientAssignmentMachine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientAssignmentTask" (
  "id" SERIAL NOT NULL,
  "assignmentId" INTEGER NOT NULL,
  "taskType" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientAssignmentTask_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientAssignmentExternalEstimate" (
  "id" SERIAL NOT NULL,
  "assignmentId" INTEGER NOT NULL,
  "externalEstimateId" INTEGER,
  "originalName" TEXT NOT NULL,
  "estimateNumber" TEXT,
  "estimateDate" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientAssignmentExternalEstimate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientAssignmentUpdate" (
  "id" SERIAL NOT NULL,
  "assignmentId" INTEGER NOT NULL,
  "employeeId" INTEGER,
  "statusAfter" TEXT NOT NULL,
  "whatDone" TEXT,
  "clientResponse" TEXT,
  "paymentUpdate" TEXT,
  "nextAction" TEXT,
  "nextFollowupDate" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientAssignmentUpdate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientAssignmentEvent" (
  "id" SERIAL NOT NULL,
  "assignmentId" INTEGER NOT NULL,
  "actorId" INTEGER,
  "actorName" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "details" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientAssignmentEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AssignmentReason_name_key" ON "AssignmentReason"("name");
CREATE INDEX "AssignmentReason_isActive_name_idx" ON "AssignmentReason"("isActive", "name");
CREATE INDEX "ClientAssignment_assignedToId_status_dueDate_idx" ON "ClientAssignment"("assignedToId", "status", "dueDate");
CREATE INDEX "ClientAssignment_clientId_assignedDate_idx" ON "ClientAssignment"("clientId", "assignedDate");
CREATE INDEX "ClientAssignment_reasonId_idx" ON "ClientAssignment"("reasonId");
CREATE INDEX "ClientAssignmentMachine_assignmentId_quotationId_idx" ON "ClientAssignmentMachine"("assignmentId", "quotationId");
CREATE INDEX "ClientAssignmentMachine_clientMachineId_idx" ON "ClientAssignmentMachine"("clientMachineId");
CREATE INDEX "ClientAssignmentMachine_quotationItemId_idx" ON "ClientAssignmentMachine"("quotationItemId");
CREATE INDEX "ClientAssignmentTask_assignmentId_taskType_idx" ON "ClientAssignmentTask"("assignmentId", "taskType");
CREATE INDEX "ClientAssignmentExternalEstimate_assignmentId_idx" ON "ClientAssignmentExternalEstimate"("assignmentId");
CREATE INDEX "ClientAssignmentExternalEstimate_externalEstimateId_idx" ON "ClientAssignmentExternalEstimate"("externalEstimateId");
CREATE INDEX "ClientAssignmentUpdate_assignmentId_createdAt_idx" ON "ClientAssignmentUpdate"("assignmentId", "createdAt");
CREATE INDEX "ClientAssignmentUpdate_employeeId_idx" ON "ClientAssignmentUpdate"("employeeId");
CREATE INDEX "ClientAssignmentEvent_assignmentId_createdAt_idx" ON "ClientAssignmentEvent"("assignmentId", "createdAt");

ALTER TABLE "AssignmentReason"
  ADD CONSTRAINT "AssignmentReason_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ClientAssignment"
  ADD CONSTRAINT "ClientAssignment_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "Customer"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignment_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignment_assignedToId_fkey"
  FOREIGN KEY ("assignedToId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignment_reasonId_fkey"
  FOREIGN KEY ("reasonId") REFERENCES "AssignmentReason"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClientAssignmentMachine"
  ADD CONSTRAINT "ClientAssignmentMachine_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "ClientAssignment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignmentMachine_clientMachineId_fkey"
  FOREIGN KEY ("clientMachineId") REFERENCES "ClientMachine"("id")
  ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignmentMachine_quotationItemId_fkey"
  FOREIGN KEY ("quotationItemId") REFERENCES "QuotationItem"("id")
  ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignmentMachine_quotationId_fkey"
  FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ClientAssignmentTask"
  ADD CONSTRAINT "ClientAssignmentTask_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "ClientAssignment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ClientAssignmentExternalEstimate"
  ADD CONSTRAINT "ClientAssignmentExternalEstimate_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "ClientAssignment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignmentExternalEstimate_externalEstimateId_fkey"
  FOREIGN KEY ("externalEstimateId") REFERENCES "ExternalEstimate"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ClientAssignmentUpdate"
  ADD CONSTRAINT "ClientAssignmentUpdate_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "ClientAssignment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignmentUpdate_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ClientAssignmentEvent"
  ADD CONSTRAINT "ClientAssignmentEvent_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "ClientAssignment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientAssignmentEvent_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
