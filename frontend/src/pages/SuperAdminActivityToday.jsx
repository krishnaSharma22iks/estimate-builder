import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import ActivityAttachments from "../components/ActivityAttachments";
import { activityDateTime, activityTime, roleLabel, shortText } from "../utils/employeeActivity";
import "./EmployeeActivity.css";

const sections = [
  { id: "live", label: "Live employee status" },
  { id: "attendance", label: "Today's Attendance" },
  { id: "visits", label: "Today's Customer Visits" },
  { id: "reports", label: "Today's Daily Work Reports" },
];

const formatOfficeHour = (hour) => {
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:00 ${suffix}`;
};

export default function SuperAdminActivityToday() {
  const [activity, setActivity] = useState(null);
  const [section, setSection] = useState("live");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const loadActivity = async () => {
    try {
      setError("");
      const response = await api.get("/members/activity/today");
      setActivity(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Today's employee activity could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivity();
    const refresh = window.setInterval(loadActivity, 60_000);
    return () => window.clearInterval(refresh);
  }, []);

  const openEmployee = (employeeId) => {
    navigate("/members/activity/history", { state: { employeeId } });
  };

  const summary = activity?.summary || {};

  return (
    <main className="employee-activity-page">
      <header className="activity-page-header">
        <div>
          <p className="activity-eyebrow">Members Management / Employee Activity</p>
          <h2>Today’s Live Activity</h2>
          <p>
            Office hours are {formatOfficeHour(activity?.officeHours?.startHour ?? 9)}–
            {formatOfficeHour(activity?.officeHours?.endHour ?? 18)} {activity?.officeHours?.timeZone || "Asia/Kolkata"}.
            Review today’s work and visits; “not clocked in” is not an absence determination.
          </p>
        </div>
        <div className="activity-date-pill">{activity?.date || "Loading…"}</div>
      </header>

      {error && <div className="activity-alert">{error}</div>}

      <section className="activity-summary-grid" aria-label="Today's activity summary">
        {[
          ["Currently clocked in", summary.clockedIn, "active"],
          ["Not clocked in", summary.notClockedIn, "neutral"],
          ["Clocked out", summary.clockedOut, "complete"],
          ["Customer visits", summary.customerVisits, "visits"],
          ["Daily work reports", summary.dailyReports, "reports"],
        ].map(([label, value, tone]) => (
          <article className={`activity-summary-card ${tone}`} key={label}>
            <span>{label}</span>
            <strong>{loading ? "—" : value ?? 0}</strong>
          </article>
        ))}
      </section>

      <nav className="activity-tabs" aria-label="Today's activity records">
        {sections.map((item) => (
          <button
            type="button"
            key={item.id}
            className={section === item.id ? "selected" : ""}
            aria-pressed={section === item.id}
            onClick={() => setSection(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {loading && !activity ? (
        <div className="activity-empty">Loading today’s activity…</div>
      ) : (
        <>
          {section === "live" && (
            <section className="activity-card-list" aria-label="Employees and current attendance">
              {(activity?.employees || []).map((employee) => {
                const attendance = employee.attendance;
                const clockedIn = employee.currentStatus === "CLOCKED_IN";
                const dailyReport = activity.dailyReports.find((report) => report.userId === employee.id);
                return (
                  <article className={`activity-employee-card ${clockedIn ? "is-clocked-in" : ""}`} key={employee.id}>
                    <div className="activity-employee-main">
                      <button type="button" className="activity-employee-name" onClick={() => openEmployee(employee.id)}>
                        {employee.name}
                      </button>
                      <span className="activity-role">
                        {roleLabel(employee.role)}{employee.designation ? ` · ${employee.designation}` : ""}
                      </span>
                      <span className={`activity-status ${clockedIn ? "status-active" : attendance ? "status-complete" : "status-neutral"}`}>
                        {clockedIn ? "Clocked In" : attendance ? "Clocked Out" : "Not clocked in"}
                      </span>
                    </div>
                    <dl className="activity-employee-facts">
                      <div><dt>Clock-in</dt><dd>{activityTime(attendance?.clockIn)}</dd></div>
                      <div><dt>Clock-out</dt><dd>{attendance?.clockOut ? activityTime(attendance.clockOut) : "—"}</dd></div>
                      <div><dt>Duration</dt><dd>{attendance ? `${attendance.workingHours} hrs${attendance.overtimeHours > 0 ? ` · ${attendance.overtimeHours} hrs after 6 PM` : ""}` : "—"}</dd></div>
                    </dl>
                    <div className="activity-work-preview">
                      <span>{dailyReport ? "Reported work" : "Site / location"}</span>
                      <p>{shortText(dailyReport?.tasksCompleted || attendance?.clockInLocation || "No work or site recorded yet.", 110)}</p>
                    </div>
                    {attendance?.clockOutSource === "AUTO" && <span className="activity-auto-label">Automatically closed at 7 PM</span>}
                  </article>
                );
              })}
              {!activity?.employees?.length && <div className="activity-empty">No active employee accounts were found.</div>}
            </section>
          )}

          {section === "attendance" && (
            <section className="activity-card-list">
              {(activity?.attendances || []).map((record) => (
                <article className="activity-record-card" key={record.id}>
                  <div className="activity-record-heading">
                    <button type="button" className="activity-employee-name" onClick={() => openEmployee(record.userId)}>
                      {record.user?.name}
                    </button>
                    <span className={`activity-status ${record.clockOut ? "status-complete" : "status-active"}`}>
                      {record.clockOut ? "Clocked Out" : "Clocked In"}
                    </span>
                  </div>
                  <p>{record.user?.designation || roleLabel(record.user?.role)} · {record.date}</p>
                  <div className="activity-detail-grid">
                    <span>Clock-in <b>{activityDateTime(record.clockIn)}</b></span>
                    <span>Clock-out <b>{record.clockOut ? activityDateTime(record.clockOut) : "In progress"}</b></span>
                    <span>Recorded duration <b>{record.workingHours} hrs</b></span>
                    {record.clockOutSource === "AUTO" && <span className="activity-auto-label">Automatic clock-out · 7 PM</span>}
                    <span>Clock-in site <b>{record.clockInLocation || "—"}</b></span>
                    {record.clockInLatitude != null && (
                      <span>Captured location <b>{record.clockInLatitude}, {record.clockInLongitude} · accuracy ±{record.clockInLocationAccuracy} m</b></span>
                    )}
                    <span>Notes <b>{record.clockInNotes || record.clockOutNotes || "—"}</b></span>
                  </div>
                  <ActivityAttachments attachments={record.attachments} />
                </article>
              ))}
              {!activity?.attendances?.length && <div className="activity-empty">No attendance records have been recorded today.</div>}
            </section>
          )}

          {section === "visits" && (
            <section className="activity-card-list">
              {(activity?.visitReports || []).map((visit) => (
                <article className="activity-record-card" key={visit.id}>
                  <div className="activity-record-heading">
                    <button type="button" className="activity-employee-name" onClick={() => openEmployee(visit.userId)}>
                      {visit.user?.name}
                    </button>
                    <span>{visit.visitDate} {visit.visitTime || ""}</span>
                  </div>
                  <h3>{visit.companyName || visit.customerName}</h3>
                  <div className="activity-detail-grid">
                    <span>Customer <b>{visit.customerName}</b></span>
                    <span>Visit time <b>{visit.visitTime || "Not recorded"}</b></span>
                    <span>Location / site <b>{visit.location || "—"}</b></span>
                    <span>Reason <b>{visit.purpose}</b></span>
                    <span>Outcome <b>{visit.outcome || "—"}</b></span>
                    <span>Next follow-up <b>{visit.nextFollowUpDate || "—"}</b></span>
                    <span>Discussion <b>{visit.discussionSummary}</b></span>
                  </div>
                  <ActivityAttachments attachments={visit.attachments} />
                </article>
              ))}
              {!activity?.visitReports?.length && <div className="activity-empty">No customer visits have been recorded today.</div>}
            </section>
          )}

          {section === "reports" && (
            <section className="activity-card-list">
              {(activity?.dailyReports || []).map((report) => (
                <article className="activity-record-card" key={report.id}>
                  <div className="activity-record-heading">
                    <button type="button" className="activity-employee-name" onClick={() => openEmployee(report.userId)}>
                      {report.user?.name}
                    </button>
                    <span>Submitted {activityDateTime(report.createdAt)}</span>
                  </div>
                  <div className="activity-detail-grid">
                    <span>Report date <b>{report.date}</b></span>
                    <span>Completed tasks <b>{report.tasksCompleted}</b></span>
                    <span>Next-day plan <b>{report.tasksPlanned || "—"}</b></span>
                    <span>Blockers / challenges <b>{report.challenges || "—"}</b></span>
                    <span>Hours worked <b>{report.hoursWorked == null ? "—" : `${report.hoursWorked} hrs`}</b></span>
                  </div>
                  <ActivityAttachments attachments={report.attachments} />
                </article>
              ))}
              {!activity?.dailyReports?.length && <div className="activity-empty">No daily work reports have been submitted today.</div>}
            </section>
          )}
        </>
      )}
    </main>
  );
}
