import { useEffect, useMemo, useState, useCallback } from "react";
import api from "../services/api";
import FileAttachmentUpload, {
  getAttachmentViewUrl,
  getAttachmentDownloadUrl,
  isImageFile,
  getFileIcon,
  formatFileSize,
} from "../components/FileAttachmentUpload";
import "../components/FileAttachmentUpload.css";
import "./MembersManagement.css";

const FALLBACK_IMAGE_DATA_URI =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'><rect width='80' height='80' fill='%23F1F5F9' rx='6'/><circle cx='32' cy='28' r='5' fill='%23CBD5E1'/><path d='M20 54L35 38L48 50L56 42L65 54H15' fill='%23CBD5E1'/><text x='40' y='68' text-anchor='middle' fill='%2364748B' font-family='sans-serif' font-size='8' font-weight='600'>No Image</text></svg>";

export default function MembersManagement() {
  const [activeTab, setActiveTab] = useState("estimators"); // "estimators" | "members" | "reports"
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [previewModalImg, setPreviewModalImg] = useState(null);

  // Modals state
  const [modalMode, setModalMode] = useState(null); // "add-estimator" | "add-member" | "edit-user" | "reset-password" | "delete-user" | "view-activity"
  const [selectedUser, setSelectedUser] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Form states
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    designation: "",
    password: "",
    status: "ACTIVE",
  });
  const [newPassword, setNewPassword] = useState("");

  // Single Member Activity state for modal
  const [memberActivities, setMemberActivities] = useState({
    loading: false,
    attendances: [],
    dailyReports: [],
    visitReports: [],
  });

  // Global Activity & Reports State
  const [reportsFilter, setReportsFilter] = useState({
    role: "ALL", // "ALL" | "ESTIMATOR" | "MEMBER"
    userId: "",
    fromDate: "",
    toDate: "",
    type: "all", // "all" | "attendance" | "daily" | "visit"
  });

  const [globalActivities, setGlobalActivities] = useState({
    loading: false,
    attendances: [],
    dailyReports: [],
    visitReports: [],
  });

  // Super Admin Management states: Attendance
  const [editAttendanceItem, setEditAttendanceItem] = useState(null);
  const [editAttendanceForm, setEditAttendanceForm] = useState({
    date: "",
    clockInTime: "",
    clockOutTime: "",
    status: "CLOCKED_OUT",
    workingHours: "",
    clockInLocation: "",
    clockOutLocation: "",
    clockInNotes: "",
    clockOutNotes: "",
  });
  const [deleteAttendanceItem, setDeleteAttendanceItem] = useState(null);

  // Super Admin Management states: Daily Work Report
  const [editDailyReportItem, setEditDailyReportItem] = useState(null);
  const [editDailyReportForm, setEditDailyReportForm] = useState({
    date: "",
    hoursWorked: "",
    tasksCompleted: "",
    tasksPlanned: "",
    challenges: "",
  });
  const [editDailyReportAttachments, setEditDailyReportAttachments] = useState([]);
  const [editDailyReportPendingFiles, setEditDailyReportPendingFiles] = useState([]);
  const [deleteDailyReportItem, setDeleteDailyReportItem] = useState(null);

  // Super Admin Management states: Customer Visit Report
  const [editVisitReportItem, setEditVisitReportItem] = useState(null);
  const [editVisitReportForm, setEditVisitReportForm] = useState({
    customerName: "",
    companyName: "",
    visitDate: "",
    visitTime: "",
    contactPerson: "",
    contactDesignation: "",
    phone: "",
    email: "",
    location: "",
    purpose: "",
    productOfInterest: "",
    discussionSummary: "",
    outcome: "",
    nextFollowUpDate: "",
  });
  const [editVisitReportAttachments, setEditVisitReportAttachments] = useState([]);
  const [editVisitReportPendingFiles, setEditVisitReportPendingFiles] = useState([]);
  const [deleteVisitReportItem, setDeleteVisitReportItem] = useState(null);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await api.get("/auth/users");
      setUsers(response.data?.users || []);
    } catch (err) {
      console.error("Fetch users error:", err);
      setError(err.response?.data?.message || "Failed to load user accounts.");
    } finally {
      setLoading(false);
    }
  };

  const fetchGlobalActivities = useCallback(async () => {
    try {
      setGlobalActivities((prev) => ({ ...prev, loading: true }));
      const params = new URLSearchParams();
      if (reportsFilter.role && reportsFilter.role !== "ALL") params.set("role", reportsFilter.role);
      if (reportsFilter.userId) params.set("userId", reportsFilter.userId);
      if (reportsFilter.fromDate) params.set("fromDate", reportsFilter.fromDate);
      if (reportsFilter.toDate) params.set("toDate", reportsFilter.toDate);

      const qs = params.toString() ? `?${params.toString()}` : "";

      const [attRes, dailyRes, visitRes] = await Promise.all([
        api.get(`/members/attendance/all${qs}`),
        api.get(`/members/reports/daily/all${qs}`),
        api.get(`/members/reports/visit/all${qs}`),
      ]);

      setGlobalActivities({
        loading: false,
        attendances: attRes.data?.attendances || [],
        dailyReports: dailyRes.data?.reports || [],
        visitReports: visitRes.data?.reports || [],
      });
    } catch (err) {
      console.error("Fetch global activities error:", err);
      setGlobalActivities((prev) => ({ ...prev, loading: false }));
    }
  }, [reportsFilter]);

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    if (activeTab === "reports") {
      fetchGlobalActivities();
    }
  }, [activeTab, fetchGlobalActivities]);

  // Filtered lists
  const estimators = useMemo(
    () => users.filter((u) => u.role === "ESTIMATOR"),
    [users]
  );

  const members = useMemo(
    () => users.filter((u) => u.role === "MEMBER"),
    [users]
  );

  const filteredEstimators = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return estimators;
    return estimators.filter((u) =>
      `${u.name} ${u.email} ${u.phone || ""}`.toLowerCase().includes(q)
    );
  }, [estimators, search]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((u) =>
      `${u.name} ${u.email} ${u.phone || ""} ${u.designation || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [members, search]);

  // Statistics
  const activeEstimatorsCount = estimators.filter((u) => u.status === "ACTIVE").length;
  const activeMembersCount = members.filter((u) => u.status === "ACTIVE").length;

  const resetForm = () => {
    setForm({
      name: "",
      email: "",
      phone: "",
      designation: "",
      password: "",
      status: "ACTIVE",
    });
    setNewPassword("");
    setSelectedUser(null);
    setModalMode(null);
  };

  // Open Handlers
  const handleOpenAddEstimator = () => {
    resetForm();
    setForm({
      name: "",
      email: "",
      phone: "",
      designation: "Estimator",
      password: "",
      status: "ACTIVE",
    });
    setModalMode("add-estimator");
  };

  const handleOpenAddMember = () => {
    resetForm();
    setForm({
      name: "",
      email: "",
      phone: "",
      designation: "Field Service Engineer",
      password: "",
      status: "ACTIVE",
    });
    setModalMode("add-member");
  };

  const handleOpenEdit = (user) => {
    resetForm();
    setSelectedUser(user);
    setForm({
      name: user.name || "",
      email: user.email || "",
      phone: user.phone || "",
      designation: user.designation || "",
      status: user.status || "ACTIVE",
      password: "",
    });
    setModalMode("edit-user");
  };

  const handleOpenResetPassword = (user) => {
    resetForm();
    setSelectedUser(user);
    setNewPassword("");
    setModalMode("reset-password");
  };

  const handleOpenDelete = (user) => {
    resetForm();
    setSelectedUser(user);
    setModalMode("delete-user");
  };

  const handleOpenActivity = async (user) => {
    resetForm();
    setSelectedUser(user);
    setModalMode("view-activity");
    setMemberActivities({ loading: true, attendances: [], dailyReports: [], visitReports: [] });

    try {
      const [attRes, dailyRes, visitRes] = await Promise.all([
        api.get(`/members/attendance/all?userId=${user.id}`),
        api.get(`/members/reports/daily/all?userId=${user.id}`),
        api.get(`/members/reports/visit/all?userId=${user.id}`),
      ]);
      setMemberActivities({
        loading: false,
        attendances: attRes.data?.attendances || [],
        dailyReports: dailyRes.data?.reports || [],
        visitReports: visitRes.data?.reports || [],
      });
    } catch (err) {
      console.error("Fetch activities failed:", err);
      setMemberActivities((prev) => ({ ...prev, loading: false }));
    }
  };

  // Excel Export Handler
  const handleExportExcel = async (type = "all") => {
    try {
      setExporting(true);
      setError("");
      setSuccess("");

      const params = new URLSearchParams();
      params.set("type", type);
      if (reportsFilter.role && reportsFilter.role !== "ALL") params.set("role", reportsFilter.role);
      if (reportsFilter.userId) params.set("userId", reportsFilter.userId);
      if (reportsFilter.fromDate) params.set("fromDate", reportsFilter.fromDate);
      if (reportsFilter.toDate) params.set("toDate", reportsFilter.toDate);

      const res = await api.get(`/members/reports/export-excel?${params.toString()}`, {
        responseType: "blob",
      });

      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const dateTag = new Date().toISOString().slice(0, 10);
      link.setAttribute("download", `Employee_Reports_${type}_${dateTag}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);

      setSuccess(`Excel report (${type.toUpperCase()}) downloaded successfully.`);
    } catch (err) {
      console.error("Export Excel error:", err);
      setError("Failed to download Excel report. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const handleExportSingleUserExcel = async (userId, userName) => {
    try {
      setExporting(true);
      const res = await api.get(`/members/reports/export-excel?userId=${userId}&type=all`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const cleanName = (userName || "Employee").replace(/\s+/g, "_");
      link.setAttribute("download", `Activity_${cleanName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Export user excel error:", err);
      setError("Failed to export user activities to Excel.");
    } finally {
      setExporting(false);
    }
  };

  // Actions
  const handleCreateEstimator = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.password) {
      setError("Please fill in Name, Email, and Initial Password.");
      return;
    }
    if (form.password.length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await api.post("/auth/users", {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        designation: form.designation.trim() || "Estimator",
        password: form.password,
        status: form.status,
        role: "ESTIMATOR",
      });
      setSuccess(`Estimator account created for ${form.name}.`);
      resetForm();
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create Estimator account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateMember = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.password) {
      setError("Please fill in Name, Email, and Initial Password.");
      return;
    }
    if (form.password.length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await api.post("/auth/members", {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        designation: form.designation.trim() || "Member",
        password: form.password,
        status: form.status,
      });
      setSuccess(`Member account created for ${form.name}.`);
      resetForm();
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create Member account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!selectedUser) return;
    try {
      setSubmitting(true);
      setError("");
      await api.put(`/auth/users/${selectedUser.id}`, {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        designation: form.designation.trim() || null,
        status: form.status,
      });
      setSuccess(`Account details updated successfully for ${form.name}.`);
      resetForm();
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!selectedUser || !newPassword) return;
    if (newPassword.length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await api.patch(`/auth/users/${selectedUser.id}/password`, {
        password: newPassword,
      });
      setSuccess(`Password for ${selectedUser.name} has been updated.`);
      resetForm();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update password.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (user) => {
    try {
      setError("");
      const res = await api.patch(`/auth/users/${user.id}/status`);
      setSuccess(res.data?.message || "Account status updated.");
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to toggle account status.");
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    try {
      setSubmitting(true);
      setError("");
      const res = await api.delete(`/auth/users/${selectedUser.id}`);
      setSuccess(res.data?.message || "User deleted successfully.");
      resetForm();
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete user.");
    } finally {
      setSubmitting(false);
    }
  };

  // ----------------------------------------------------
  // SUPER ADMIN ATTENDANCE MANAGEMENT HANDLERS
  // ----------------------------------------------------
  const handleOpenEditAttendance = (att) => {
    setEditAttendanceItem(att);
    const clockInDate = att.clockIn ? new Date(att.clockIn) : null;
    const clockOutDate = att.clockOut ? new Date(att.clockOut) : null;

    setEditAttendanceForm({
      date: att.date || "",
      clockInTime: clockInDate
        ? `${String(clockInDate.getHours()).padStart(2, "0")}:${String(clockInDate.getMinutes()).padStart(2, "0")}`
        : "",
      clockOutTime: clockOutDate
        ? `${String(clockOutDate.getHours()).padStart(2, "0")}:${String(clockOutDate.getMinutes()).padStart(2, "0")}`
        : "",
      status: att.status || "CLOCKED_OUT",
      workingHours: att.workingHours !== null && att.workingHours !== undefined ? String(att.workingHours) : "",
      clockInLocation: att.clockInLocation || "",
      clockOutLocation: att.clockOutLocation || "",
      clockInNotes: att.clockInNotes || "",
      clockOutNotes: att.clockOutNotes || "",
    });
  };

  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    if (!editAttendanceItem) return;

    try {
      setSubmitting(true);
      setError("");

      const dateStr = editAttendanceForm.date || editAttendanceItem.date;
      let finalClockIn = editAttendanceItem.clockIn;
      if (editAttendanceForm.clockInTime) {
        finalClockIn = new Date(`${dateStr}T${editAttendanceForm.clockInTime}:00`).toISOString();
      }

      let finalClockOut = editAttendanceItem.clockOut;
      if (editAttendanceForm.clockOutTime) {
        finalClockOut = new Date(`${dateStr}T${editAttendanceForm.clockOutTime}:00`).toISOString();
      } else if (editAttendanceForm.status === "CLOCKED_IN") {
        finalClockOut = null;
      }

      const payload = {
        date: dateStr,
        clockIn: finalClockIn,
        clockOut: finalClockOut,
        status: editAttendanceForm.status,
        workingHours: editAttendanceForm.workingHours !== "" ? Number(editAttendanceForm.workingHours) : undefined,
        clockInLocation: editAttendanceForm.clockInLocation,
        clockOutLocation: editAttendanceForm.clockOutLocation,
        clockInNotes: editAttendanceForm.clockInNotes,
        clockOutNotes: editAttendanceForm.clockOutNotes,
      };

      const res = await api.put(`/members/attendance/${editAttendanceItem.id}`, payload);
      setSuccess(res.data?.message || "Attendance record updated successfully.");
      setEditAttendanceItem(null);
      await fetchGlobalActivities();
      await fetchUsers();
    } catch (err) {
      console.error("Save attendance error:", err);
      setError(err.response?.data?.message || "Failed to update attendance record.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDeleteAttendance = (att) => {
    setDeleteAttendanceItem(att);
  };

  const handleConfirmDeleteAttendance = async () => {
    if (!deleteAttendanceItem) return;
    try {
      setSubmitting(true);
      setError("");
      const res = await api.delete(`/members/attendance/${deleteAttendanceItem.id}`);
      setSuccess(res.data?.message || "Attendance record deleted.");
      setDeleteAttendanceItem(null);
      await fetchGlobalActivities();
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete attendance record.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAttendancePhoto = async (photoId) => {
    try {
      await api.delete(`/members/attachments/${photoId}`);
      setSuccess("Photo removed.");
      if (editAttendanceItem) {
        setEditAttendanceItem((prev) => ({
          ...prev,
          attachments: (prev.attachments || []).filter((a) => a.id !== photoId),
        }));
      }
      await fetchGlobalActivities();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to remove photo.");
    }
  };

  // ----------------------------------------------------
  // SUPER ADMIN DAILY WORK REPORT MANAGEMENT HANDLERS
  // ----------------------------------------------------
  const handleOpenEditDailyReport = (rep) => {
    setEditDailyReportItem(rep);
    setEditDailyReportForm({
      date: rep.date || "",
      hoursWorked: rep.hoursWorked !== null && rep.hoursWorked !== undefined ? String(rep.hoursWorked) : "",
      tasksCompleted: rep.tasksCompleted || "",
      tasksPlanned: rep.tasksPlanned || "",
      challenges: rep.challenges || "",
    });
    setEditDailyReportAttachments(rep.attachments || []);
    setEditDailyReportPendingFiles([]);
  };

  const handleSaveDailyReport = async (e) => {
    e.preventDefault();
    if (!editDailyReportItem) return;
    if (!editDailyReportForm.tasksCompleted.trim()) {
      setError("Tasks Completed field is required.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const formData = new FormData();
      formData.append("date", editDailyReportForm.date);
      formData.append("tasksCompleted", editDailyReportForm.tasksCompleted.trim());
      if (editDailyReportForm.tasksPlanned) formData.append("tasksPlanned", editDailyReportForm.tasksPlanned.trim());
      if (editDailyReportForm.challenges) formData.append("challenges", editDailyReportForm.challenges.trim());
      if (editDailyReportForm.hoursWorked !== "") formData.append("hoursWorked", editDailyReportForm.hoursWorked);

      for (const file of editDailyReportPendingFiles) {
        formData.append("attachments", file);
      }

      const res = await api.put(`/members/reports/daily/${editDailyReportItem.id}`, formData);
      setSuccess(res.data?.message || "Daily work report updated successfully.");
      setEditDailyReportItem(null);
      await fetchGlobalActivities();
      await fetchUsers();
    } catch (err) {
      console.error("Save daily report error:", err);
      setError(err.response?.data?.message || "Failed to update daily work report.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDailyReportAttachment = async (attachmentId) => {
    try {
      await api.delete(`/members/attachments/${attachmentId}`);
      setEditDailyReportAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      setSuccess("Attachment removed.");
      await fetchGlobalActivities();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete attachment.");
    }
  };

  const handleOpenDeleteDailyReport = (rep) => {
    setDeleteDailyReportItem(rep);
  };

  const handleConfirmDeleteDailyReport = async () => {
    if (!deleteDailyReportItem) return;
    try {
      setSubmitting(true);
      setError("");
      const res = await api.delete(`/members/reports/daily/${deleteDailyReportItem.id}`);
      setSuccess(res.data?.message || "Daily work report deleted successfully.");
      setDeleteDailyReportItem(null);
      await fetchGlobalActivities();
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete daily work report.");
    } finally {
      setSubmitting(false);
    }
  };

  // ----------------------------------------------------
  // SUPER ADMIN CUSTOMER VISIT REPORT MANAGEMENT HANDLERS
  // ----------------------------------------------------
  const handleOpenEditVisitReport = (visit) => {
    setEditVisitReportItem(visit);
    setEditVisitReportForm({
      customerName: visit.customerName || "",
      companyName: visit.companyName || "",
      visitDate: visit.visitDate || "",
      visitTime: visit.visitTime || "",
      contactPerson: visit.contactPerson || "",
      contactDesignation: visit.contactDesignation || "",
      phone: visit.phone || "",
      email: visit.email || "",
      location: visit.location || "",
      purpose: visit.purpose || "",
      productOfInterest: visit.productOfInterest || "",
      discussionSummary: visit.discussionSummary || "",
      outcome: visit.outcome || "",
      nextFollowUpDate: visit.nextFollowUpDate || "",
    });
    setEditVisitReportAttachments(visit.attachments || []);
    setEditVisitReportPendingFiles([]);
  };

  const handleSaveVisitReport = async (e) => {
    e.preventDefault();
    if (!editVisitReportItem) return;
    if (!editVisitReportForm.customerName.trim() || !editVisitReportForm.purpose.trim() || !editVisitReportForm.discussionSummary.trim()) {
      setError("Please fill in Customer Name, Reason for Visit, and Discussion Summary.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const formData = new FormData();
      formData.append("customerName", editVisitReportForm.customerName.trim());
      if (editVisitReportForm.companyName) formData.append("companyName", editVisitReportForm.companyName.trim());
      if (editVisitReportForm.visitDate) formData.append("visitDate", editVisitReportForm.visitDate);
      if (editVisitReportForm.visitTime) formData.append("visitTime", editVisitReportForm.visitTime.trim());
      if (editVisitReportForm.contactPerson) formData.append("contactPerson", editVisitReportForm.contactPerson.trim());
      if (editVisitReportForm.contactDesignation) formData.append("contactDesignation", editVisitReportForm.contactDesignation.trim());
      if (editVisitReportForm.phone) formData.append("phone", editVisitReportForm.phone.trim());
      if (editVisitReportForm.email) formData.append("email", editVisitReportForm.email.trim());
      if (editVisitReportForm.location) formData.append("location", editVisitReportForm.location.trim());
      formData.append("purpose", editVisitReportForm.purpose.trim());
      if (editVisitReportForm.productOfInterest) formData.append("productOfInterest", editVisitReportForm.productOfInterest.trim());
      formData.append("discussionSummary", editVisitReportForm.discussionSummary.trim());
      if (editVisitReportForm.outcome) formData.append("outcome", editVisitReportForm.outcome);
      if (editVisitReportForm.nextFollowUpDate) formData.append("nextFollowUpDate", editVisitReportForm.nextFollowUpDate);

      for (const file of editVisitReportPendingFiles) {
        formData.append("attachments", file);
      }

      const res = await api.put(`/members/reports/visit/${editVisitReportItem.id}`, formData);
      setSuccess(res.data?.message || "Customer visit report updated successfully.");
      setEditVisitReportItem(null);
      await fetchGlobalActivities();
      await fetchUsers();
    } catch (err) {
      console.error("Save visit report error:", err);
      setError(err.response?.data?.message || "Failed to update customer visit report.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteVisitReportAttachment = async (attachmentId) => {
    try {
      await api.delete(`/members/attachments/${attachmentId}`);
      setEditVisitReportAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      setSuccess("Attachment removed.");
      await fetchGlobalActivities();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete attachment.");
    }
  };

  const handleOpenDeleteVisitReport = (visit) => {
    setDeleteVisitReportItem(visit);
  };

  const handleConfirmDeleteVisitReport = async () => {
    if (!deleteVisitReportItem) return;
    try {
      setSubmitting(true);
      setError("");
      const res = await api.delete(`/members/reports/visit/${deleteVisitReportItem.id}`);
      setSuccess(res.data?.message || "Customer visit report deleted successfully.");
      setDeleteVisitReportItem(null);
      await fetchGlobalActivities();
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete customer visit report.");
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // Calculate totals for Activity tab
  const totalPunches = globalActivities.attendances.length;
  const totalHoursWorked = globalActivities.attendances.reduce(
    (sum, a) => sum + (Number(a.workingHours) || 0),
    0
  );
  const totalDailyReports = globalActivities.dailyReports.length;
  const totalVisitReports = globalActivities.visitReports.length;

  return (
    <div className="members-page">
      {/* Page Header */}
      <div className="members-header">
        <div>
          <div className="members-eyebrow">Administration & Team</div>
          <h1 className="members-title">Members Management</h1>
          <p className="members-subtitle">
            Manage Estimator and Member accounts, attendance logs, and daily field reporting.
          </p>
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div className="members-stats-grid">
        <div className="members-stat-card">
          <span className="members-stat-label">Total Estimators</span>
          <span className="members-stat-value">{estimators.length}</span>
          <span className="members-stat-subtext">
            {activeEstimatorsCount} active account{activeEstimatorsCount === 1 ? "" : "s"}
          </span>
        </div>
        <div className="members-stat-card">
          <span className="members-stat-label">Total Members</span>
          <span className="members-stat-value">{members.length}</span>
          <span className="members-stat-subtext">
            {activeMembersCount} active account{activeMembersCount === 1 ? "" : "s"}
          </span>
        </div>
        <div className="members-stat-card">
          <span className="members-stat-label">Active Field Staff</span>
          <span className="members-stat-value">
            {activeEstimatorsCount + activeMembersCount}
          </span>
          <span className="members-stat-subtext">Estimators + Members</span>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="members-alert is-error">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}
      {success && (
        <div className="members-alert is-success">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess("")}>
            ×
          </button>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="members-tabs">
        <button
          type="button"
          className={`members-tab-btn ${activeTab === "estimators" ? "is-active" : ""}`}
          onClick={() => {
            setActiveTab("estimators");
            setSearch("");
          }}
        >
          <span>Estimators</span>
          <span className="members-tab-count">{estimators.length}</span>
        </button>
        <button
          type="button"
          className={`members-tab-btn ${activeTab === "members" ? "is-active" : ""}`}
          onClick={() => {
            setActiveTab("members");
            setSearch("");
          }}
        >
          <span>Members</span>
          <span className="members-tab-count">{members.length}</span>
        </button>
        <button
          type="button"
          className={`members-tab-btn ${activeTab === "reports" ? "is-active" : ""}`}
          onClick={() => {
            setActiveTab("reports");
            setSearch("");
          }}
        >
          <span>Activity & Excel Reports</span>
          <span className="members-tab-count">📊</span>
        </button>
      </div>

      {/* =========================================================
          TAB 1: ESTIMATORS
      ========================================================= */}
      {activeTab === "estimators" && (
        <div className="members-card">
          <div className="members-toolbar">
            <div className="members-search-wrap">
              <span className="members-search-icon">🔍</span>
              <input
                type="text"
                className="members-search-input"
                placeholder="Search estimators by name, email, phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div>
              <button
                type="button"
                className="members-btn-primary"
                onClick={handleOpenAddEstimator}
              >
                <span>＋</span> Add Estimator
              </button>
            </div>
          </div>

          <div className="members-table-wrap">
            <table className="members-table">
              <thead>
                <tr>
                  <th>Estimator</th>
                  <th>Contact Details</th>
                  <th>Role</th>
                  <th>Estimates Created</th>
                  <th>Attendance & Reports</th>
                  <th>Status</th>
                  <th>Created Date</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: "center", padding: "32px" }}>
                      Loading estimators...
                    </td>
                  </tr>
                ) : filteredEstimators.length === 0 ? (
                  <tr>
                    <td colSpan="8">
                      <div className="members-empty">
                        <h3>No estimators found</h3>
                        <p>
                          {search
                            ? "Try adjusting your search criteria."
                            : "Click 'Add Estimator' above to create the first estimator account."}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredEstimators.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="members-user-title">{user.name}</div>
                        <div className="members-user-subtext">{user.email}</div>
                      </td>
                      <td>
                        <div>{user.phone || "-"}</div>
                        {user.designation && (
                          <div className="members-user-subtext">{user.designation}</div>
                        )}
                      </td>
                      <td>
                        <span className="badge-role estimator">Estimator</span>
                      </td>
                      <td>
                        <span className="badge-count">
                          {user._count?.quotations ?? 0} estimate
                          {(user._count?.quotations ?? 0) === 1 ? "" : "s"}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          <span className="badge-count" title="Attendance Records">
                            ⏱ {user._count?.attendances ?? 0}
                          </span>
                          <span className="badge-count" title="Daily Work Reports">
                            📋 {user._count?.dailyWorkReports ?? 0}
                          </span>
                          <span className="badge-count" title="Customer Visits">
                            📍 {user._count?.customerVisitReports ?? 0}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge-status ${user.status === "ACTIVE" ? "active" : "inactive"}`}
                        >
                          {user.status === "ACTIVE" ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>{formatDate(user.createdAt)}</td>
                      <td>
                        <div className="members-action-btns" style={{ justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className="members-action-btn"
                            title="View Employee Activity"
                            onClick={() => handleOpenActivity(user)}
                          >
                            ⏱ Activity
                          </button>
                          <button
                            type="button"
                            className="members-action-btn"
                            title="Edit Estimator"
                            onClick={() => handleOpenEdit(user)}
                          >
                            ✎ Edit
                          </button>
                          <button
                            type="button"
                            className="members-action-btn"
                            title="Reset Password"
                            onClick={() => handleOpenResetPassword(user)}
                          >
                            🔑 Pass
                          </button>
                          <button
                            type="button"
                            className="members-action-btn is-toggle"
                            title={user.status === "ACTIVE" ? "Deactivate" : "Activate"}
                            onClick={() => handleToggleStatus(user)}
                          >
                            {user.status === "ACTIVE" ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            className="members-action-btn is-delete"
                            title="Delete Account"
                            onClick={() => handleOpenDelete(user)}
                          >
                            🗑
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =========================================================
          TAB 2: MEMBERS
      ========================================================= */}
      {activeTab === "members" && (
        <div className="members-card">
          <div className="members-toolbar">
            <div className="members-search-wrap">
              <span className="members-search-icon">🔍</span>
              <input
                type="text"
                className="members-search-input"
                placeholder="Search members by name, designation, phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div>
              <button
                type="button"
                className="members-btn-primary"
                onClick={handleOpenAddMember}
              >
                <span>＋</span> Add Member
              </button>
            </div>
          </div>

          <div className="members-table-wrap">
            <table className="members-table">
              <thead>
                <tr>
                  <th>Employee / Member</th>
                  <th>Designation</th>
                  <th>Contact Details</th>
                  <th>Role</th>
                  <th>Activity Summary</th>
                  <th>Status</th>
                  <th>Joined Date</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: "center", padding: "32px" }}>
                      Loading member accounts...
                    </td>
                  </tr>
                ) : filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan="8">
                      <div className="members-empty">
                        <h3>No members found</h3>
                        <p>
                          {search
                            ? "Try adjusting your search criteria."
                            : "Click 'Add Member' above to provision field engineers, technicians, and staff."}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="members-user-title">{user.name}</div>
                        <div className="members-user-subtext">{user.email}</div>
                      </td>
                      <td>
                        <strong>{user.designation || "Staff Member"}</strong>
                      </td>
                      <td>
                        <div>{user.phone || "-"}</div>
                      </td>
                      <td>
                        <span className="badge-role member">Member</span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          <span className="badge-count" title="Attendance Records">
                            ⏱ {user._count?.attendances ?? 0}
                          </span>
                          <span className="badge-count" title="Daily Work Reports">
                            📋 {user._count?.dailyWorkReports ?? 0}
                          </span>
                          <span className="badge-count" title="Customer Visit Reports">
                            📍 {user._count?.customerVisitReports ?? 0}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge-status ${user.status === "ACTIVE" ? "active" : "inactive"}`}
                        >
                          {user.status === "ACTIVE" ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>{formatDate(user.createdAt)}</td>
                      <td>
                        <div className="members-action-btns" style={{ justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className="members-action-btn"
                            title="View Activity & Reports"
                            onClick={() => handleOpenActivity(user)}
                          >
                            ⏱ Activity
                          </button>
                          <button
                            type="button"
                            className="members-action-btn"
                            title="Edit Member"
                            onClick={() => handleOpenEdit(user)}
                          >
                            ✎ Edit
                          </button>
                          <button
                            type="button"
                            className="members-action-btn"
                            title="Reset Password"
                            onClick={() => handleOpenResetPassword(user)}
                          >
                            🔑 Pass
                          </button>
                          <button
                            type="button"
                            className="members-action-btn is-toggle"
                            title={user.status === "ACTIVE" ? "Deactivate" : "Activate"}
                            onClick={() => handleToggleStatus(user)}
                          >
                            {user.status === "ACTIVE" ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            className="members-action-btn is-delete"
                            title="Delete Member"
                            onClick={() => handleOpenDelete(user)}
                          >
                            🗑
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =========================================================
          TAB 3: ACTIVITY & EXCEL REPORTS (FOR ESTIMATORS & MEMBERS)
      ========================================================= */}
      {activeTab === "reports" && (
        <div className="members-card">
          {/* Filter Bar */}
          <div className="members-activity-filters">
            <div className="members-filter-item">
              <label>Filter by Role</label>
              <select
                value={reportsFilter.role}
                onChange={(e) =>
                  setReportsFilter({ ...reportsFilter, role: e.target.value })
                }
              >
                <option value="ALL">All Roles (Estimators + Members)</option>
                <option value="ESTIMATOR">Estimators Only</option>
                <option value="MEMBER">Members Only</option>
              </select>
            </div>

            <div className="members-filter-item">
              <label>Filter by Employee</label>
              <select
                value={reportsFilter.userId}
                onChange={(e) =>
                  setReportsFilter({ ...reportsFilter, userId: e.target.value })
                }
              >
                <option value="">All Employees</option>
                {users
                  .filter((u) => reportsFilter.role === "ALL" || u.role === reportsFilter.role)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role === "ESTIMATOR" ? "Estimator" : u.designation || "Member"})
                    </option>
                  ))}
              </select>
            </div>

            <div className="members-filter-item">
              <label>From Date</label>
              <input
                type="date"
                value={reportsFilter.fromDate}
                onChange={(e) =>
                  setReportsFilter({ ...reportsFilter, fromDate: e.target.value })
                }
              />
            </div>

            <div className="members-filter-item">
              <label>To Date</label>
              <input
                type="date"
                value={reportsFilter.toDate}
                onChange={(e) =>
                  setReportsFilter({ ...reportsFilter, toDate: e.target.value })
                }
              />
            </div>

            <div className="members-filter-item">
              <label>View Section</label>
              <select
                value={reportsFilter.type}
                onChange={(e) =>
                  setReportsFilter({ ...reportsFilter, type: e.target.value })
                }
              >
                <option value="all">All Activities</option>
                <option value="attendance">Attendance Records</option>
                <option value="daily">Daily Work Reports</option>
                <option value="visit">Customer Visit Reports</option>
              </select>
            </div>

            {/* Action buttons */}
            <div style={{ display: "flex", gap: "8px", marginLeft: "auto", flexWrap: "wrap" }}>
              <button
                type="button"
                className="members-btn-secondary"
                onClick={fetchGlobalActivities}
                title="Reload with current filters"
              >
                🔄 Refresh
              </button>
              <button
                type="button"
                className="members-btn-excel"
                disabled={exporting}
                onClick={() => handleExportExcel(reportsFilter.type || "all")}
                title="Download formatted Excel workbook"
              >
                📥 {exporting ? "Generating..." : "Export to Excel"}
              </button>
            </div>
          </div>

          {/* Activity Metric Summary */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "12px",
              padding: "16px 20px",
              background: "#ffffff",
              borderBottom: "1px solid #e2e8f0",
            }}
          >
            <div style={{ background: "#f8fafc", padding: "12px 16px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Attendance Records</div>
              <div style={{ fontSize: "20px", fontWeight: 700, color: "#0f172a", marginTop: "2px" }}>{totalPunches}</div>
              <div style={{ fontSize: "11px", color: "#16a34a" }}>{Math.round(totalHoursWorked * 10) / 10} total hours</div>
            </div>
            <div style={{ background: "#f8fafc", padding: "12px 16px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Daily Work Reports</div>
              <div style={{ fontSize: "20px", fontWeight: 700, color: "#0f172a", marginTop: "2px" }}>{totalDailyReports}</div>
              <div style={{ fontSize: "11px", color: "#2563eb" }}>Field summaries</div>
            </div>
            <div style={{ background: "#f8fafc", padding: "12px 16px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Customer Visits</div>
              <div style={{ fontSize: "20px", fontWeight: 700, color: "#0f172a", marginTop: "2px" }}>{totalVisitReports}</div>
              <div style={{ fontSize: "11px", color: "#d97706" }}>Client interactions</div>
            </div>
          </div>

          {/* Section 1: Attendance */}
          {(reportsFilter.type === "all" || reportsFilter.type === "attendance") && (
            <div style={{ padding: "20px", borderBottom: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                  ⏱ Attendance Records ({globalActivities.attendances.length})
                </h3>
                <button
                  type="button"
                  className="members-action-btn"
                  onClick={() => handleExportExcel("attendance")}
                  title="Export Attendance sheet only"
                >
                  📥 Export Attendance Sheet
                </button>
              </div>

              {globalActivities.loading ? (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>Loading attendance records...</div>
              ) : globalActivities.attendances.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                  No attendance records found for selected filters.
                </div>
              ) : (
                <div className="members-table-wrap">
                  <table className="members-table">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Role</th>
                        <th>Date</th>
                        <th>Clock In</th>
                        <th>Clock Out</th>
                        <th>Working Hours</th>
                        <th>Status</th>
                        <th>Photo Proofs</th>
                        <th>Locations / Notes</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {globalActivities.attendances.map((att) => {
                        const inPhoto = att.attachments?.find((a) => a.recordType === "ATTENDANCE_IN");
                        const outPhoto = att.attachments?.find((a) => a.recordType === "ATTENDANCE_OUT");
                        const otherPhotos =
                          att.attachments?.filter(
                            (a) => a.recordType !== "ATTENDANCE_IN" && a.recordType !== "ATTENDANCE_OUT"
                          ) || [];

                        return (
                          <tr key={att.id}>
                            <td>
                              <strong>{att.user?.name || "-"}</strong>
                              <div className="members-user-subtext">{att.user?.email}</div>
                            </td>
                            <td>
                              <span className={`badge-role-pill ${att.user?.role?.toLowerCase()}`}>
                                {att.user?.role}
                              </span>
                            </td>
                            <td>{att.date}</td>
                            <td>
                              {att.clockIn
                                ? new Date(att.clockIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                                : "-"}
                            </td>
                            <td>
                              {att.clockOut
                                ? new Date(att.clockOut).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                                : "Active"}
                            </td>
                            <td>{att.workingHours !== null ? `${att.workingHours} hrs` : "-"}</td>
                            <td>
                              <span className={`badge-status ${att.status === "CLOCKED_OUT" ? "active" : "inactive"}`}>
                                {att.status === "CLOCKED_OUT" ? "Completed" : "Clocked In"}
                              </span>
                            </td>
                            <td>
                              {!inPhoto && !outPhoto && otherPhotos.length === 0 ? (
                                <span
                                  style={{
                                    fontSize: "11px",
                                    color: "#94a3b8",
                                    background: "#f1f5f9",
                                    padding: "3px 8px",
                                    borderRadius: "4px",
                                    fontWeight: 500,
                                  }}
                                >
                                  No Photo
                                </span>
                              ) : (
                                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                                  {inPhoto && (
                                    <div
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        background: "#f0fdf4",
                                        border: "1px solid #bbf7d0",
                                        padding: "2px 6px",
                                        borderRadius: "6px",
                                      }}
                                    >
                                      <span
                                        style={{
                                          fontSize: "10px",
                                          fontWeight: 700,
                                          color: "#166534",
                                        }}
                                      >
                                        IN
                                      </span>
                                      <img
                                        src={getAttachmentViewUrl(inPhoto.id)}
                                        alt="Clock In Proof"
                                        title={`Clock In: ${inPhoto.originalName} (Click to preview)`}
                                        onError={(e) => {
                                          e.currentTarget.onerror = null;
                                          e.currentTarget.src = FALLBACK_IMAGE_DATA_URI;
                                        }}
                                        style={{
                                          width: "32px",
                                          height: "32px",
                                          borderRadius: "4px",
                                          objectFit: "cover",
                                          cursor: "pointer",
                                          border: "1px solid #86efac",
                                        }}
                                        onClick={() =>
                                          setPreviewModalImg({
                                            url: getAttachmentViewUrl(inPhoto.id),
                                            name: `Clock In Photo - ${att.user?.name || "Employee"} (${att.date})`,
                                            downloadUrl: getAttachmentDownloadUrl(inPhoto.id),
                                            filename: inPhoto.originalName,
                                          })
                                        }
                                      />
                                    </div>
                                  )}

                                  {outPhoto && (
                                    <div
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        background: "#eff6ff",
                                        border: "1px solid #bfdbfe",
                                        padding: "2px 6px",
                                        borderRadius: "6px",
                                      }}
                                    >
                                      <span
                                        style={{
                                          fontSize: "10px",
                                          fontWeight: 700,
                                          color: "#1e40af",
                                        }}
                                      >
                                        OUT
                                      </span>
                                      <img
                                        src={getAttachmentViewUrl(outPhoto.id)}
                                        alt="Clock Out Proof"
                                        title={`Clock Out: ${outPhoto.originalName} (Click to preview)`}
                                        onError={(e) => {
                                          e.currentTarget.onerror = null;
                                          e.currentTarget.src = FALLBACK_IMAGE_DATA_URI;
                                        }}
                                        style={{
                                          width: "32px",
                                          height: "32px",
                                          borderRadius: "4px",
                                          objectFit: "cover",
                                          cursor: "pointer",
                                          border: "1px solid #93c5fd",
                                        }}
                                        onClick={() =>
                                          setPreviewModalImg({
                                            url: getAttachmentViewUrl(outPhoto.id),
                                            name: `Clock Out Photo - ${att.user?.name || "Employee"} (${att.date})`,
                                            downloadUrl: getAttachmentDownloadUrl(outPhoto.id),
                                            filename: outPhoto.originalName,
                                          })
                                        }
                                      />
                                    </div>
                                  )}

                                  {otherPhotos.map((photo) => (
                                    <img
                                      key={photo.id}
                                      src={getAttachmentViewUrl(photo.id)}
                                      alt={photo.originalName}
                                      title={photo.originalName}
                                      onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = FALLBACK_IMAGE_DATA_URI;
                                      }}
                                      style={{
                                        width: "32px",
                                        height: "32px",
                                        borderRadius: "4px",
                                        objectFit: "cover",
                                        cursor: "pointer",
                                        border: "1px solid #cbd5e1",
                                      }}
                                      onClick={() =>
                                        setPreviewModalImg({
                                          url: getAttachmentViewUrl(photo.id),
                                          name: `${photo.originalName} (${att.date})`,
                                          downloadUrl: getAttachmentDownloadUrl(photo.id),
                                          filename: photo.originalName,
                                        })
                                      }
                                    />
                                  ))}
                                </div>
                              )}
                            </td>
                            <td style={{ fontSize: "12px", color: "#475569" }}>
                              {att.clockInLocation && <div>📍 In: {att.clockInLocation}</div>}
                              {att.clockOutLocation && <div>📍 Out: {att.clockOutLocation}</div>}
                              {(att.clockInNotes || att.clockOutNotes) && (
                                <div style={{ color: "#64748b", fontStyle: "italic" }}>
                                  {[att.clockInNotes, att.clockOutNotes].filter(Boolean).join(" | ")}
                                </div>
                              )}
                            </td>
                            <td>
                              <div className="members-action-btns" style={{ justifyContent: "flex-end" }}>
                                <button
                                  type="button"
                                  className="members-action-btn"
                                  title="Edit Attendance Details (Super Admin)"
                                  onClick={() => handleOpenEditAttendance(att)}
                                >
                                  ✎ Edit
                                </button>
                                <button
                                  type="button"
                                  className="members-action-btn is-delete"
                                  title="Delete Attendance Record (Super Admin)"
                                  onClick={() => handleOpenDeleteAttendance(att)}
                                >
                                  🗑
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Section 2: Daily Work Reports */}
          {(reportsFilter.type === "all" || reportsFilter.type === "daily") && (
            <div style={{ padding: "20px", borderBottom: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                  📋 Daily Work Reports ({globalActivities.dailyReports.length})
                </h3>
                <button
                  type="button"
                  className="members-action-btn"
                  onClick={() => handleExportExcel("daily")}
                  title="Export Daily Reports sheet only"
                >
                  📥 Export Daily Reports Sheet
                </button>
              </div>

              {globalActivities.loading ? (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>Loading daily work reports...</div>
              ) : globalActivities.dailyReports.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                  No daily work reports found for selected filters.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {globalActivities.dailyReports.map((rep) => (
                    <div
                      key={rep.id}
                      style={{
                        border: "1px solid #e2e8f0",
                        borderRadius: "8px",
                        padding: "16px",
                        background: "#f8fafc",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "10px",
                          flexWrap: "wrap",
                          gap: "8px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <strong style={{ fontSize: "15px", color: "#0f172a" }}>{rep.user?.name}</strong>
                          <span className={`badge-role-pill ${rep.user?.role?.toLowerCase()}`}>
                            {rep.user?.role}
                          </span>
                          <span style={{ fontSize: "12px", color: "#64748b" }}>{rep.user?.designation}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                          <span style={{ fontSize: "13px", fontWeight: 600, color: "#334155" }}>
                            📅 {rep.date}
                          </span>
                          {rep.hoursWorked !== null && (
                            <span className="badge-count">⏱ {rep.hoursWorked} hrs</span>
                          )}
                          <div className="members-action-btns" style={{ marginLeft: "auto" }}>
                            <button
                              type="button"
                              className="members-action-btn"
                              title="Edit Daily Work Report (Super Admin)"
                              onClick={() => handleOpenEditDailyReport(rep)}
                            >
                              ✎ Edit
                            </button>
                            <button
                              type="button"
                              className="members-action-btn is-delete"
                              title="Delete Daily Work Report (Super Admin)"
                              onClick={() => handleOpenDeleteDailyReport(rep)}
                            >
                              🗑 Delete
                            </button>
                          </div>
                        </div>
                      </div>

                      <div style={{ marginBottom: "6px" }}>
                        <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                          Completed Tasks & Activities:
                        </div>
                        <div style={{ fontSize: "13px", color: "#0f172a", marginTop: "2px", whiteSpace: "pre-line" }}>
                          {rep.tasksCompleted}
                        </div>
                      </div>

                      {rep.tasksPlanned && (
                        <div style={{ marginBottom: "6px" }}>
                          <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                            Next Day Plans / Pending Tasks:
                          </div>
                          <div style={{ fontSize: "13px", color: "#475569", marginTop: "2px" }}>
                            {rep.tasksPlanned}
                          </div>
                        </div>
                      )}

                      {rep.challenges && (
                        <div>
                          <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                            Challenges / Achievements:
                          </div>
                          <div style={{ fontSize: "13px", color: "#64748b", marginTop: "2px" }}>
                            {rep.challenges}
                          </div>
                        </div>
                      )}

                      {/* Attachments Section */}
                      {rep.attachments && rep.attachments.length > 0 && (
                        <div style={{ marginTop: "10px", paddingTop: "8px", borderTop: "1px dashed #e2e8f0" }}>
                          <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", textTransform: "uppercase", marginBottom: "6px" }}>
                            Attachments ({rep.attachments.length}):
                          </div>
                          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                            {rep.attachments.map((att) => {
                              const isImg = isImageFile(att.mimeType, att.originalName);
                              const viewUrl = getAttachmentViewUrl(att.id);
                              const downloadUrl = getAttachmentDownloadUrl(att.id);

                              return (
                                <div
                                  key={att.id}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "6px",
                                    padding: "4px 8px",
                                    background: "#ffffff",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: "6px",
                                  }}
                                >
                                  {isImg ? (
                                    <img
                                      src={viewUrl}
                                      alt={att.originalName}
                                      style={{ width: "28px", height: "28px", borderRadius: "4px", objectFit: "cover", cursor: "pointer" }}
                                      onClick={() => setPreviewModalImg({ url: viewUrl, name: att.originalName })}
                                    />
                                  ) : (
                                    <span style={{ fontSize: "16px" }}>{getFileIcon(att.mimeType, att.originalName)}</span>
                                  )}
                                  <div style={{ maxWidth: "140px" }}>
                                    <div style={{ fontSize: "11px", fontWeight: 600, color: "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={att.originalName}>
                                      {att.originalName}
                                    </div>
                                    <div style={{ fontSize: "10px", color: "#64748b" }}>{formatFileSize(att.fileSize)}</div>
                                  </div>
                                  <a href={downloadUrl} download={att.originalName} title="Download" style={{ fontSize: "11px", color: "#0f172a", textDecoration: "none", padding: "2px 4px", background: "#f1f5f9", borderRadius: "4px" }}>
                                    ⬇
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Section 3: Customer Visit Reports */}
          {(reportsFilter.type === "all" || reportsFilter.type === "visit") && (
            <div style={{ padding: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                  📍 Customer Visit Reports ({globalActivities.visitReports.length})
                </h3>
                <button
                  type="button"
                  className="members-action-btn"
                  onClick={() => handleExportExcel("visit")}
                  title="Export Customer Visits sheet only"
                >
                  📥 Export Customer Visits Sheet
                </button>
              </div>

              {globalActivities.loading ? (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>Loading customer visit reports...</div>
              ) : globalActivities.visitReports.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                  No customer visit reports found for selected filters.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {globalActivities.visitReports.map((v) => (
                    <div
                      key={v.id}
                      style={{
                        border: "1px solid #e2e8f0",
                        borderRadius: "8px",
                        padding: "16px",
                        background: "#ffffff",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          borderBottom: "1px solid #f1f5f9",
                          paddingBottom: "10px",
                          marginBottom: "10px",
                          flexWrap: "wrap",
                          gap: "8px",
                        }}
                      >
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <strong style={{ fontSize: "16px", color: "#0f172a" }}>{v.customerName}</strong>
                            {v.companyName && (
                              <span style={{ fontSize: "13px", color: "#334155", background: "#f1f5f9", padding: "2px 8px", borderRadius: "4px", fontWeight: 600 }}>
                                🏢 {v.companyName}
                              </span>
                            )}
                            {v.productOfInterest && (
                              <span style={{ fontSize: "12px", color: "#b91c1c", background: "#fef2f2", border: "1px solid #fecaca", padding: "2px 8px", borderRadius: "4px", fontWeight: 600 }}>
                                ⚙ {v.productOfInterest}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                            📅 {v.visitDate} {v.visitTime ? `· ⏰ ${v.visitTime}` : ""}
                            {v.location && ` · 📍 ${v.location}`}
                            {v.contactPerson && ` · 👤 Contact: ${v.contactPerson} ${v.contactDesignation ? `(${v.contactDesignation})` : ""}`}
                            {v.phone && ` · 📞 ${v.phone}`}
                          </div>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <span style={{ fontSize: "12px", color: "#475569" }}>Reported by:</span>
                            <strong style={{ fontSize: "13px", color: "#0f172a" }}>{v.user?.name}</strong>
                            <span className={`badge-role-pill ${v.user?.role?.toLowerCase()}`}>
                              {v.user?.role}
                            </span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            {v.outcome && <span className="badge-status active">{v.outcome}</span>}
                            <button
                              type="button"
                              className="members-action-btn"
                              title="Edit Visit Report (Super Admin)"
                              onClick={() => handleOpenEditVisitReport(v)}
                            >
                              ✎ Edit
                            </button>
                            <button
                              type="button"
                              className="members-action-btn is-delete"
                              title="Delete Visit Report (Super Admin)"
                              onClick={() => handleOpenDeleteVisitReport(v)}
                            >
                              🗑 Delete
                            </button>
                          </div>
                        </div>
                      </div>

                      <div style={{ marginBottom: "6px" }}>
                        <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                          Reason for Visit:
                        </div>
                        <div style={{ fontSize: "13px", color: "#0f172a", marginTop: "2px", fontWeight: 500 }}>
                          {v.purpose}
                        </div>
                      </div>

                      <div style={{ marginBottom: "6px" }}>
                        <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                          Conversation & Discussion Summary:
                        </div>
                        <div style={{ fontSize: "13px", color: "#334155", marginTop: "2px", whiteSpace: "pre-line", lineHeight: 1.5 }}>
                          {v.discussionSummary}
                        </div>
                      </div>

                      {v.nextFollowUpDate && (
                        <div style={{ fontSize: "12px", color: "#b91c1c", fontWeight: 600, marginTop: "6px" }}>
                          🔔 Next Follow-Up: {v.nextFollowUpDate}
                        </div>
                      )}

                      {/* Visit Attachments Section */}
                      {v.attachments && v.attachments.length > 0 && (
                        <div style={{ marginTop: "10px", paddingTop: "8px", borderTop: "1px dashed #e2e8f0" }}>
                          <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", textTransform: "uppercase", marginBottom: "6px" }}>
                            Visit Attachments & Photos ({v.attachments.length}):
                          </div>
                          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                            {v.attachments.map((att) => {
                              const isImg = isImageFile(att.mimeType, att.originalName);
                              const viewUrl = getAttachmentViewUrl(att.id);
                              const downloadUrl = getAttachmentDownloadUrl(att.id);

                              return (
                                <div
                                  key={att.id}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "6px",
                                    padding: "4px 8px",
                                    background: "#f8fafc",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: "6px",
                                  }}
                                >
                                  {isImg ? (
                                    <img
                                      src={viewUrl}
                                      alt={att.originalName}
                                      style={{ width: "28px", height: "28px", borderRadius: "4px", objectFit: "cover", cursor: "pointer" }}
                                      onClick={() => setPreviewModalImg({ url: viewUrl, name: att.originalName })}
                                    />
                                  ) : (
                                    <span style={{ fontSize: "16px" }}>{getFileIcon(att.mimeType, att.originalName)}</span>
                                  )}
                                  <div style={{ maxWidth: "140px" }}>
                                    <div style={{ fontSize: "11px", fontWeight: 600, color: "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={att.originalName}>
                                      {att.originalName}
                                    </div>
                                    <div style={{ fontSize: "10px", color: "#64748b" }}>{formatFileSize(att.fileSize)}</div>
                                  </div>
                                  <a href={downloadUrl} download={att.originalName} title="Download" style={{ fontSize: "11px", color: "#0f172a", textDecoration: "none", padding: "2px 4px", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "4px" }}>
                                    ⬇
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          MODAL: ADD ESTIMATOR
      ========================================================= */}
      {modalMode === "add-estimator" && (
        <div className="members-modal-overlay" onClick={resetForm}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <h3 style={{ margin: 0 }}>Add New Estimator</h3>
              <button type="button" className="members-modal-close" onClick={resetForm}>
                ×
              </button>
            </div>
            <form onSubmit={handleCreateEstimator}>
              <div className="members-modal-body">
                <div className="members-form-group">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="write full name of estimator"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="members-form-group">
                  <label>Email Address (Login Username) *</label>
                  <input
                    type="email"
                    required
                    placeholder="write the email address for the estimator's login"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Phone Number</label>
                    <input
                      type="text"
                      placeholder="write the phone number of estimator"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Designation</label>
                    <input
                      type="text"
                      placeholder="write the designation of the estimator"
                      value={form.designation}
                      onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    />
                  </div>
                </div>
                <div className="members-form-group">
                  <label>Initial Password * (Min 12 characters)</label>
                  <input
                    type="password"
                    required
                    minLength={12}
                    placeholder="Strong initial password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                  <div className="members-form-help">
                    The estimator will use this password to sign in and generate proposals.
                  </div>
                </div>
                <div className="members-form-group">
                  <label>Account Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="ACTIVE">Active (Can sign in)</option>
                    <option value="INACTIVE">Inactive (Suspended)</option>
                  </select>
                </div>
              </div>
              <div className="members-modal-footer">
                <button type="button" className="members-btn-secondary" onClick={resetForm}>
                  Cancel
                </button>
                <button type="submit" className="members-btn-primary" disabled={submitting}>
                  {submitting ? "Creating..." : "Create Estimator"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: ADD MEMBER
      ========================================================= */}
      {modalMode === "add-member" && (
        <div className="members-modal-overlay" onClick={resetForm}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <h3 style={{ margin: 0 }}>Add New Employee Member</h3>
              <button type="button" className="members-modal-close" onClick={resetForm}>
                ×
              </button>
            </div>
            <form onSubmit={handleCreateMember}>
              <div className="members-modal-body">
                <div className="members-form-group">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="write full name of employee / member"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="members-form-group">
                  <label>Email Address (Login Username) *</label>
                  <input
                    type="email"
                    required
                    placeholder="write the email address for the employee's login"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Phone Number</label>
                    <input
                      type="text"
                      placeholder="write the phone number of employee / member"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Designation *</label>
                    <input
                      type="text" 
                      required
                      placeholder="e.g. Field Service Engineer / Technician"
                      value={form.designation}
                      onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    />
                  </div>
                </div>
                <div className="members-form-group">
                  <label>Initial Password * (Min 12 characters)</label>
                  <input
                    type="password"
                    required
                    minLength={12}
                    placeholder="Secure initial password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                  <div className="members-form-help">
                    Member will use this password to sign in for Attendance & Daily Reports.
                  </div>
                </div>
                <div className="members-form-group">
                  <label>Account Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="ACTIVE">Active (Can sign in & log activity)</option>
                    <option value="INACTIVE">Inactive (Suspended)</option>
                  </select>
                </div>
              </div>
              <div className="members-modal-footer">
                <button type="button" className="members-btn-secondary" onClick={resetForm}>
                  Cancel
                </button>
                <button type="submit" className="members-btn-primary" disabled={submitting}>
                  {submitting ? "Creating..." : "Create Member"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: EDIT USER
      ========================================================= */}
      {modalMode === "edit-user" && selectedUser && (
        <div className="members-modal-overlay" onClick={resetForm}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <h3 style={{ margin: 0 }}>Edit Account: {selectedUser.name}</h3>
              <button type="button" className="members-modal-close" onClick={resetForm}>
                ×
              </button>
            </div>
            <form onSubmit={handleUpdateUser}>
              <div className="members-modal-body">
                <div className="members-form-group">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="members-form-group">
                  <label>Email Address *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Phone Number</label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Designation</label>
                    <input
                      type="text"
                      value={form.designation}
                      onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    />
                  </div>
                </div>
                <div className="members-form-group">
                  <label>Account Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive (Suspended)</option>
                  </select>
                </div>
              </div>
              <div className="members-modal-footer">
                <button type="button" className="members-btn-secondary" onClick={resetForm}>
                  Cancel
                </button>
                <button type="submit" className="members-btn-primary" disabled={submitting}>
                  {submitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: RESET PASSWORD
      ========================================================= */}
      {modalMode === "reset-password" && selectedUser && (
        <div className="members-modal-overlay" onClick={resetForm}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <h3 style={{ margin: 0 }}>Reset Password: {selectedUser.name}</h3>
              <button type="button" className="members-modal-close" onClick={resetForm}>
                ×
              </button>
            </div>
            <form onSubmit={handleResetPassword}>
              <div className="members-modal-body">
                <p style={{ margin: "0 0 16px", fontSize: "13px", color: "#4b5563" }}>
                  Set a new password for <strong>{selectedUser.name}</strong> ({selectedUser.email}).
                  Existing sessions will remain valid or can be renewed.
                </p>
                <div className="members-form-group">
                  <label>New Password * (Min 12 characters)</label>
                  <input
                    type="password"
                    required
                    minLength={12}
                    placeholder="Enter new strong password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <div className="members-form-help">
                    Must meet system security requirements (at least 12 characters).
                  </div>
                </div>
              </div>
              <div className="members-modal-footer">
                <button type="button" className="members-btn-secondary" onClick={resetForm}>
                  Cancel
                </button>
                <button type="submit" className="members-btn-primary" disabled={submitting}>
                  {submitting ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: DELETE CONFIRMATION
      ========================================================= */}
      {modalMode === "delete-user" && selectedUser && (
        <div className="members-modal-overlay" onClick={resetForm}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <h3 style={{ margin: 0, color: "#dc2626" }}>Confirm Deletion</h3>
              <button type="button" className="members-modal-close" onClick={resetForm}>
                ×
              </button>
            </div>
            <div className="members-modal-body">
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#1f2937" }}>
                Are you sure you want to permanently delete <strong>{selectedUser.name}</strong> (
                {selectedUser.email})?
              </p>
              {selectedUser.role === "ESTIMATOR" && (
                <div
                  style={{
                    background: "#f0fdf4",
                    border: "1px solid #bbf7d0",
                    padding: "12px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    color: "#166534",
                  }}
                >
                  <strong>Historical Data Safety:</strong> Any quotations previously created by this
                  estimator will be preserved in the system with full integrity.
                </div>
              )}
              {selectedUser.role === "MEMBER" && (
                <div
                  style={{
                    background: "#fef3c7",
                    border: "1px solid #fde68a",
                    padding: "12px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    color: "#92400e",
                  }}
                >
                  <strong>Notice:</strong> This member has recorded{" "}
                  {selectedUser._count?.attendances ?? 0} attendance punches,{" "}
                  {selectedUser._count?.dailyWorkReports ?? 0} daily work reports, and{" "}
                  {selectedUser._count?.customerVisitReports ?? 0} customer visits.
                </div>
              )}
            </div>
            <div className="members-modal-footer">
              <button type="button" className="members-btn-secondary" onClick={resetForm}>
                Cancel
              </button>
              <button
                type="button"
                className="members-btn-primary"
                style={{ background: "#dc2626" }}
                disabled={submitting}
                onClick={handleDeleteUser}
              >
                {submitting ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: VIEW SINGLE USER ACTIVITY (ATTENDANCE & REPORTS)
      ========================================================= */}
      {modalMode === "view-activity" && selectedUser && (
        <div className="members-modal-overlay" onClick={resetForm}>
          <div className="members-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <h3 style={{ margin: 0 }}>Activity & Reports: {selectedUser.name}</h3>
                  <span className={`badge-role-pill ${selectedUser.role?.toLowerCase()}`}>
                    {selectedUser.role}
                  </span>
                </div>
                <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "3px" }}>
                  {selectedUser.designation || selectedUser.role} · {selectedUser.email}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <button
                  type="button"
                  className="members-btn-excel"
                  disabled={exporting}
                  onClick={() => handleExportSingleUserExcel(selectedUser.id, selectedUser.name)}
                  title="Export this user's records to Excel"
                >
                  📥 Export to Excel
                </button>
                <button type="button" className="members-modal-close" onClick={resetForm}>
                  ×
                </button>
              </div>
            </div>
            <div className="members-modal-body" style={{ maxHeight: "65vh", overflowY: "auto" }}>
              {memberActivities.loading ? (
                <div style={{ textAlign: "center", padding: "32px", color: "#6b7280" }}>
                  Loading activity history...
                </div>
              ) : (
                <div>
                  {/* Attendance Section */}
                  <h4 style={{ margin: "0 0 10px", fontSize: "14px", color: "#111827" }}>
                    ⏱ Attendance Records ({memberActivities.attendances.length})
                  </h4>
                  {memberActivities.attendances.length === 0 ? (
                    <p style={{ fontSize: "12px", color: "#9ca3af", margin: "0 0 20px" }}>
                      No attendance punches recorded yet.
                    </p>
                  ) : (
                    <div className="members-table-wrap" style={{ marginBottom: "24px" }}>
                      <table className="members-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Clock In</th>
                            <th>Clock Out</th>
                            <th>Duration</th>
                            <th>Status</th>
                            <th>Photo Proofs</th>
                            <th>Location / Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {memberActivities.attendances.slice(0, 25).map((att) => {
                            const inPhoto = att.attachments?.find((a) => a.recordType === "ATTENDANCE_IN");
                            const outPhoto = att.attachments?.find((a) => a.recordType === "ATTENDANCE_OUT");
                            const otherPhotos =
                              att.attachments?.filter(
                                (a) => a.recordType !== "ATTENDANCE_IN" && a.recordType !== "ATTENDANCE_OUT"
                              ) || [];

                            return (
                              <tr key={att.id}>
                                <td>{att.date}</td>
                                <td>{new Date(att.clockIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
                                <td>{att.clockOut ? new Date(att.clockOut).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Active"}</td>
                                <td>{att.workingHours ? `${att.workingHours} hrs` : "-"}</td>
                                <td>
                                  <span className={`badge-status ${att.status === "CLOCKED_OUT" ? "active" : "inactive"}`}>
                                    {att.status === "CLOCKED_OUT" ? "Completed" : "Clocked In"}
                                  </span>
                                </td>
                                <td>
                                  {!inPhoto && !outPhoto && otherPhotos.length === 0 ? (
                                    <span style={{ fontSize: "11px", color: "#94a3b8" }}>No Photo</span>
                                  ) : (
                                    <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                                      {inPhoto && (
                                        <div
                                          style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "4px",
                                            background: "#f0fdf4",
                                            border: "1px solid #bbf7d0",
                                            padding: "2px 6px",
                                            borderRadius: "6px",
                                          }}
                                        >
                                          <span style={{ fontSize: "10px", fontWeight: 700, color: "#166534" }}>IN</span>
                                          <img
                                            src={getAttachmentViewUrl(inPhoto.id)}
                                            alt="Clock In Proof"
                                            title={`Clock In: ${inPhoto.originalName}`}
                                            onError={(e) => {
                                              e.currentTarget.onerror = null;
                                              e.currentTarget.src = FALLBACK_IMAGE_DATA_URI;
                                            }}
                                            style={{
                                              width: "28px",
                                              height: "28px",
                                              borderRadius: "4px",
                                              objectFit: "cover",
                                              cursor: "pointer",
                                              border: "1px solid #86efac",
                                            }}
                                            onClick={() =>
                                              setPreviewModalImg({
                                                url: getAttachmentViewUrl(inPhoto.id),
                                                name: `Clock In Photo (${att.date})`,
                                                downloadUrl: getAttachmentDownloadUrl(inPhoto.id),
                                                filename: inPhoto.originalName,
                                              })
                                            }
                                          />
                                        </div>
                                      )}
                                      {outPhoto && (
                                        <div
                                          style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "4px",
                                            background: "#eff6ff",
                                            border: "1px solid #bfdbfe",
                                            padding: "2px 6px",
                                            borderRadius: "6px",
                                          }}
                                        >
                                          <span style={{ fontSize: "10px", fontWeight: 700, color: "#1e40af" }}>OUT</span>
                                          <img
                                            src={getAttachmentViewUrl(outPhoto.id)}
                                            alt="Clock Out Proof"
                                            title={`Clock Out: ${outPhoto.originalName}`}
                                            onError={(e) => {
                                              e.currentTarget.onerror = null;
                                              e.currentTarget.src = FALLBACK_IMAGE_DATA_URI;
                                            }}
                                            style={{
                                              width: "28px",
                                              height: "28px",
                                              borderRadius: "4px",
                                              objectFit: "cover",
                                              cursor: "pointer",
                                              border: "1px solid #93c5fd",
                                            }}
                                            onClick={() =>
                                              setPreviewModalImg({
                                                url: getAttachmentViewUrl(outPhoto.id),
                                                name: `Clock Out Photo (${att.date})`,
                                                downloadUrl: getAttachmentDownloadUrl(outPhoto.id),
                                                filename: outPhoto.originalName,
                                              })
                                            }
                                          />
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </td>
                              <td style={{ fontSize: "12px", color: "#64748b" }}>
                                {att.clockInLocation && <div>📍 {att.clockInLocation}</div>}
                                {(att.clockInNotes || att.clockOutNotes) && (
                                  <div>{[att.clockInNotes, att.clockOutNotes].filter(Boolean).join(" | ")}</div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Daily Work Reports Section */}
                  <h4 style={{ margin: "0 0 10px", fontSize: "14px", color: "#111827" }}>
                    📋 Daily Work Reports ({memberActivities.dailyReports.length})
                  </h4>
                  {memberActivities.dailyReports.length === 0 ? (
                    <p style={{ fontSize: "12px", color: "#9ca3af", margin: "0 0 20px" }}>
                      No daily work reports submitted yet.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "24px" }}>
                      {memberActivities.dailyReports.slice(0, 10).map((rep) => (
                        <div key={rep.id} style={{ border: "1px solid #e5e7eb", borderRadius: "6px", padding: "12px", background: "#f9fafb" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                            <strong>Date: {rep.date}</strong>
                            {rep.hoursWorked !== null && <span className="badge-count">{rep.hoursWorked} hrs worked</span>}
                          </div>
                          <div style={{ fontSize: "13px", color: "#374151", marginBottom: "4px" }}>
                            <strong>Tasks:</strong> {rep.tasksCompleted}
                          </div>
                          {rep.tasksPlanned && (
                            <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "2px" }}>
                              <strong>Plan:</strong> {rep.tasksPlanned}
                            </div>
                          )}
                          {rep.challenges && (
                            <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>
                              <strong>Notes:</strong> {rep.challenges}
                            </div>
                          )}
                          {rep.attachments && rep.attachments.length > 0 && (
                            <div style={{ marginTop: "8px", paddingTop: "6px", borderTop: "1px dashed #cbd5e1" }}>
                              <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", marginBottom: "4px" }}>
                                Attachments ({rep.attachments.length}):
                              </div>
                              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                {rep.attachments.map((att) => {
                                  const isImg = isImageFile(att.mimeType, att.originalName);
                                  const viewUrl = getAttachmentViewUrl(att.id);
                                  const downloadUrl = getAttachmentDownloadUrl(att.id);
                                  return (
                                    <div key={att.id} style={{ display: "flex", alignItems: "center", gap: "6px", padding: "3px 6px", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "4px" }}>
                                      {isImg ? (
                                        <img src={viewUrl} alt={att.originalName} style={{ width: "24px", height: "24px", borderRadius: "3px", objectFit: "cover", cursor: "pointer" }} onClick={() => setPreviewModalImg({ url: viewUrl, name: att.originalName })} />
                                      ) : (
                                        <span style={{ fontSize: "14px" }}>{getFileIcon(att.mimeType, att.originalName)}</span>
                                      )}
                                      <span style={{ fontSize: "11px", maxWidth: "120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={att.originalName}>{att.originalName}</span>
                                      <a href={downloadUrl} download={att.originalName} style={{ fontSize: "10px", textDecoration: "none", color: "#0f172a" }}>⬇</a>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Customer Visit Reports Section */}
                  <h4 style={{ margin: "0 0 10px", fontSize: "14px", color: "#111827" }}>
                    📍 Customer Visit Reports ({memberActivities.visitReports.length})
                  </h4>
                  {memberActivities.visitReports.length === 0 ? (
                    <p style={{ fontSize: "12px", color: "#9ca3af", margin: 0 }}>
                      No customer visits logged yet.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {memberActivities.visitReports.slice(0, 10).map((visit) => (
                        <div key={visit.id} style={{ border: "1px solid #e5e7eb", borderRadius: "6px", padding: "12px", background: "#f9fafb" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px", flexWrap: "wrap", gap: "6px" }}>
                            <div>
                              <strong>{visit.customerName}</strong> {visit.companyName ? `(${visit.companyName})` : ""}
                              {visit.productOfInterest && (
                                <span style={{ marginLeft: "8px", fontSize: "11px", color: "#b91c1c", fontWeight: 600 }}>
                                  [{visit.productOfInterest}]
                                </span>
                              )}
                            </div>
                            <span style={{ fontSize: "12px", color: "#6b7280" }}>
                              {visit.visitDate} {visit.visitTime ? `· ${visit.visitTime}` : ""}
                            </span>
                          </div>
                          {visit.contactPerson && (
                            <div style={{ fontSize: "12px", color: "#64748b", marginBottom: "4px" }}>
                              Contact: {visit.contactPerson} {visit.contactDesignation ? `(${visit.contactDesignation})` : ""} {visit.phone ? `· ${visit.phone}` : ""}
                            </div>
                          )}
                          <div style={{ fontSize: "13px", color: "#374151", marginBottom: "4px" }}>
                            <strong>Purpose:</strong> {visit.purpose}
                          </div>
                          <div style={{ fontSize: "12px", color: "#4b5563", marginBottom: "4px", whiteSpace: "pre-line" }}>
                            <strong>Discussion:</strong> {visit.discussionSummary}
                          </div>
                          {visit.outcome && (
                            <div style={{ fontSize: "12px", color: "#059669" }}>
                              <strong>Outcome:</strong> {visit.outcome}
                            </div>
                          )}
                          {visit.nextFollowUpDate && (
                            <div style={{ fontSize: "12px", color: "#b91c1c", fontWeight: 600, marginTop: "4px" }}>
                              🔔 Next Follow-Up: {visit.nextFollowUpDate}
                            </div>
                          )}
                          {visit.attachments && visit.attachments.length > 0 && (
                            <div style={{ marginTop: "8px", paddingTop: "6px", borderTop: "1px dashed #cbd5e1" }}>
                              <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", marginBottom: "4px" }}>
                                Attachments ({visit.attachments.length}):
                              </div>
                              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                {visit.attachments.map((att) => {
                                  const isImg = isImageFile(att.mimeType, att.originalName);
                                  const viewUrl = getAttachmentViewUrl(att.id);
                                  const downloadUrl = getAttachmentDownloadUrl(att.id);
                                  return (
                                    <div key={att.id} style={{ display: "flex", alignItems: "center", gap: "6px", padding: "3px 6px", background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "4px" }}>
                                      {isImg ? (
                                        <img src={viewUrl} alt={att.originalName} style={{ width: "24px", height: "24px", borderRadius: "3px", objectFit: "cover", cursor: "pointer" }} onClick={() => setPreviewModalImg({ url: viewUrl, name: att.originalName })} />
                                      ) : (
                                        <span style={{ fontSize: "14px" }}>{getFileIcon(att.mimeType, att.originalName)}</span>
                                      )}
                                      <span style={{ fontSize: "11px", maxWidth: "120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={att.originalName}>{att.originalName}</span>
                                      <a href={downloadUrl} download={att.originalName} style={{ fontSize: "10px", textDecoration: "none", color: "#0f172a" }}>⬇</a>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="members-modal-footer">
              <button type="button" className="members-btn-secondary" onClick={resetForm}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: SUPER ADMIN - EDIT ATTENDANCE RECORD
      ========================================================= */}
      {editAttendanceItem && (
        <div className="members-modal-overlay" onClick={() => setEditAttendanceItem(null)}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <div>
                <h3 style={{ margin: 0 }}>Edit Attendance Record</h3>
                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                  Employee: <strong>{editAttendanceItem.user?.name}</strong> ({editAttendanceItem.user?.email})
                </div>
              </div>
              <button type="button" className="members-modal-close" onClick={() => setEditAttendanceItem(null)}>
                ×
              </button>
            </div>
            <form onSubmit={handleSaveAttendance}>
              <div className="members-modal-body" style={{ maxHeight: "70vh", overflowY: "auto" }}>
                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Attendance Date *</label>
                    <input
                      type="date"
                      required
                      value={editAttendanceForm.date}
                      onChange={(e) => setEditAttendanceForm({ ...editAttendanceForm, date: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Status *</label>
                    <select
                      value={editAttendanceForm.status}
                      onChange={(e) => setEditAttendanceForm({ ...editAttendanceForm, status: e.target.value })}
                    >
                      <option value="CLOCKED_IN">Clocked In (Active session)</option>
                      <option value="CLOCKED_OUT">Clocked Out (Completed)</option>
                    </select>
                  </div>
                </div>

                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Clock In Time (HH:MM)</label>
                    <input
                      type="time"
                      value={editAttendanceForm.clockInTime}
                      onChange={(e) => {
                        const newTime = e.target.value;
                        setEditAttendanceForm((prev) => {
                          const updated = { ...prev, clockInTime: newTime };
                          if (newTime && updated.clockOutTime) {
                            const [h1, m1] = newTime.split(":").map(Number);
                            const [h2, m2] = updated.clockOutTime.split(":").map(Number);
                            const diffHrs = (h2 * 60 + m2 - (h1 * 60 + m1)) / 60;
                            if (diffHrs >= 0) updated.workingHours = String(Math.round(diffHrs * 100) / 100);
                          }
                          return updated;
                        });
                      }}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Clock Out Time (HH:MM)</label>
                    <input
                      type="time"
                      disabled={editAttendanceForm.status === "CLOCKED_IN"}
                      value={editAttendanceForm.clockOutTime}
                      onChange={(e) => {
                        const newTime = e.target.value;
                        setEditAttendanceForm((prev) => {
                          const updated = { ...prev, clockOutTime: newTime };
                          if (updated.clockInTime && newTime) {
                            const [h1, m1] = updated.clockInTime.split(":").map(Number);
                            const [h2, m2] = newTime.split(":").map(Number);
                            const diffHrs = (h2 * 60 + m2 - (h1 * 60 + m1)) / 60;
                            if (diffHrs >= 0) updated.workingHours = String(Math.round(diffHrs * 100) / 100);
                          }
                          return updated;
                        });
                      }}
                    />
                  </div>
                </div>

                <div className="members-form-group">
                  <label>Working Hours (Hours)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 8.5"
                    value={editAttendanceForm.workingHours}
                    onChange={(e) => setEditAttendanceForm({ ...editAttendanceForm, workingHours: e.target.value })}
                  />
                  <div className="members-form-help">
                    Calculated automatically from clock in/out times or override manually.
                  </div>
                </div>

                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Clock In Location</label>
                    <input
                      type="text"
                      placeholder="e.g. Factory Office / Client Site"
                      value={editAttendanceForm.clockInLocation}
                      onChange={(e) => setEditAttendanceForm({ ...editAttendanceForm, clockInLocation: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Clock Out Location</label>
                    <input
                      type="text"
                      placeholder="e.g. Head Office / Workshop"
                      value={editAttendanceForm.clockOutLocation}
                      onChange={(e) => setEditAttendanceForm({ ...editAttendanceForm, clockOutLocation: e.target.value })}
                    />
                  </div>
                </div>

                <div className="members-form-group">
                  <label>Clock In Notes</label>
                  <input
                    type="text"
                    placeholder="Notes entered at Clock In"
                    value={editAttendanceForm.clockInNotes}
                    onChange={(e) => setEditAttendanceForm({ ...editAttendanceForm, clockInNotes: e.target.value })}
                  />
                </div>

                <div className="members-form-group">
                  <label>Clock Out Notes</label>
                  <input
                    type="text"
                    placeholder="Notes entered at Clock Out"
                    value={editAttendanceForm.clockOutNotes}
                    onChange={(e) => setEditAttendanceForm({ ...editAttendanceForm, clockOutNotes: e.target.value })}
                  />
                </div>

                {/* Photo Proofs Manager */}
                {editAttendanceItem.attachments && editAttendanceItem.attachments.length > 0 && (
                  <div style={{ marginTop: "16px", paddingTop: "12px", borderTop: "1px dashed #e2e8f0" }}>
                    <label style={{ display: "block", marginBottom: "8px", fontWeight: 700, fontSize: "12px", color: "#334155" }}>
                      Existing Photo Proofs ({editAttendanceItem.attachments.length})
                    </label>
                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                      {editAttendanceItem.attachments.map((photo) => (
                        <div
                          key={photo.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "6px 10px",
                            background: "#f8fafc",
                            border: "1px solid #e2e8f0",
                            borderRadius: "6px",
                          }}
                        >
                          <img
                            src={getAttachmentViewUrl(photo.id)}
                            alt={photo.originalName}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = FALLBACK_IMAGE_DATA_URI;
                            }}
                            style={{ width: "36px", height: "36px", borderRadius: "4px", objectFit: "cover", cursor: "pointer" }}
                            onClick={() =>
                              setPreviewModalImg({
                                url: getAttachmentViewUrl(photo.id),
                                name: `${photo.recordType === "ATTENDANCE_IN" ? "Clock In" : "Clock Out"} Photo`,
                                downloadUrl: getAttachmentDownloadUrl(photo.id),
                                filename: photo.originalName,
                              })
                            }
                          />
                          <div>
                            <div style={{ fontSize: "11px", fontWeight: 700, color: photo.recordType === "ATTENDANCE_IN" ? "#166534" : "#1e40af" }}>
                              {photo.recordType === "ATTENDANCE_IN" ? "Clock In Photo" : "Clock Out Photo"}
                            </div>
                            <div style={{ fontSize: "10px", color: "#64748b" }}>{formatFileSize(photo.fileSize)}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteAttendancePhoto(photo.id)}
                            style={{
                              border: "none",
                              background: "#fee2e2",
                              color: "#dc2626",
                              borderRadius: "4px",
                              padding: "3px 6px",
                              fontSize: "11px",
                              cursor: "pointer",
                            }}
                            title="Delete this photo proof"
                          >
                            🗑
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="members-modal-footer">
                <button type="button" className="members-btn-secondary" onClick={() => setEditAttendanceItem(null)}>
                  Cancel
                </button>
                <button type="submit" className="members-btn-primary" disabled={submitting}>
                  {submitting ? "Saving..." : "Save Attendance"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: SUPER ADMIN - DELETE ATTENDANCE CONFIRMATION
      ========================================================= */}
      {deleteAttendanceItem && (
        <div className="members-modal-overlay" onClick={() => setDeleteAttendanceItem(null)}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <h3 style={{ margin: 0, color: "#dc2626" }}>Delete Attendance Record</h3>
              <button type="button" className="members-modal-close" onClick={() => setDeleteAttendanceItem(null)}>
                ×
              </button>
            </div>
            <div className="members-modal-body">
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#1f2937" }}>
                Are you sure you want to permanently delete this attendance record for{" "}
                <strong>{deleteAttendanceItem.user?.name}</strong> on <strong>{deleteAttendanceItem.date}</strong>?
              </p>
              <div
                style={{
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  padding: "12px",
                  borderRadius: "6px",
                  fontSize: "12px",
                  color: "#991b1b",
                }}
              >
                <div>• Date: <strong>{deleteAttendanceItem.date}</strong></div>
                <div>• Hours Logged: <strong>{deleteAttendanceItem.workingHours ?? "-"} hrs</strong></div>
                <div>• Photos Attached: <strong>{deleteAttendanceItem.attachments?.length || 0} photo(s)</strong> (will be deleted from disk)</div>
              </div>
            </div>
            <div className="members-modal-footer">
              <button type="button" className="members-btn-secondary" onClick={() => setDeleteAttendanceItem(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="members-btn-primary"
                style={{ background: "#dc2626" }}
                disabled={submitting}
                onClick={handleConfirmDeleteAttendance}
              >
                {submitting ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: SUPER ADMIN - EDIT DAILY WORK REPORT
      ========================================================= */}
      {editDailyReportItem && (
        <div className="members-modal-overlay" onClick={() => setEditDailyReportItem(null)}>
          <div className="members-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <div>
                <h3 style={{ margin: 0 }}>Edit Daily Work Report</h3>
                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                  Submitted by: <strong>{editDailyReportItem.user?.name}</strong> ({editDailyReportItem.user?.email})
                </div>
              </div>
              <button type="button" className="members-modal-close" onClick={() => setEditDailyReportItem(null)}>
                ×
              </button>
            </div>
            <form onSubmit={handleSaveDailyReport}>
              <div className="members-modal-body" style={{ maxHeight: "70vh", overflowY: "auto" }}>
                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Report Date *</label>
                    <input
                      type="date"
                      required
                      value={editDailyReportForm.date}
                      onChange={(e) => setEditDailyReportForm({ ...editDailyReportForm, date: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Hours Worked</label>
                    <input
                      type="number"
                      step="0.5"
                      placeholder="e.g. 8.5"
                      value={editDailyReportForm.hoursWorked}
                      onChange={(e) => setEditDailyReportForm({ ...editDailyReportForm, hoursWorked: e.target.value })}
                    />
                  </div>
                </div>

                <div className="members-form-group">
                  <label>Completed Tasks & Activities *</label>
                  <textarea
                    required
                    rows={4}
                    value={editDailyReportForm.tasksCompleted}
                    onChange={(e) => setEditDailyReportForm({ ...editDailyReportForm, tasksCompleted: e.target.value })}
                  />
                </div>

                <div className="members-form-group">
                  <label>Plans for Next Working Day</label>
                  <textarea
                    rows={2}
                    value={editDailyReportForm.tasksPlanned}
                    onChange={(e) => setEditDailyReportForm({ ...editDailyReportForm, tasksPlanned: e.target.value })}
                  />
                </div>

                <div className="members-form-group">
                  <label>Blockers / Challenges Faced</label>
                  <input
                    type="text"
                    value={editDailyReportForm.challenges}
                    onChange={(e) => setEditDailyReportForm({ ...editDailyReportForm, challenges: e.target.value })}
                  />
                </div>

                {/* Attachments Section */}
                <FileAttachmentUpload
                  files={editDailyReportPendingFiles}
                  onFilesChange={setEditDailyReportPendingFiles}
                  existingAttachments={editDailyReportAttachments}
                  onDeleteExisting={handleDeleteDailyReportAttachment}
                  multiple={true}
                  label="Report Attachments & Photos"
                  helperText="Upload additional images or documents (up to 10MB each)"
                  disabled={submitting}
                />
              </div>
              <div className="members-modal-footer">
                <button type="button" className="members-btn-secondary" onClick={() => setEditDailyReportItem(null)}>
                  Cancel
                </button>
                <button type="submit" className="members-btn-primary" disabled={submitting}>
                  {submitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: SUPER ADMIN - DELETE DAILY WORK REPORT
      ========================================================= */}
      {deleteDailyReportItem && (
        <div className="members-modal-overlay" onClick={() => setDeleteDailyReportItem(null)}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <h3 style={{ margin: 0, color: "#dc2626" }}>Delete Daily Work Report</h3>
              <button type="button" className="members-modal-close" onClick={() => setDeleteDailyReportItem(null)}>
                ×
              </button>
            </div>
            <div className="members-modal-body">
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#1f2937" }}>
                Are you sure you want to permanently delete this daily work report submitted by{" "}
                <strong>{deleteDailyReportItem.user?.name}</strong> on <strong>{deleteDailyReportItem.date}</strong>?
              </p>
              <div
                style={{
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  padding: "12px",
                  borderRadius: "6px",
                  fontSize: "12px",
                  color: "#991b1b",
                }}
              >
                <div>• Date: <strong>{deleteDailyReportItem.date}</strong></div>
                <div>• Tasks: <strong>{deleteDailyReportItem.tasksCompleted?.slice(0, 80)}...</strong></div>
                <div>• Attachments: <strong>{deleteDailyReportItem.attachments?.length || 0} file(s)</strong> (will be deleted from disk)</div>
              </div>
            </div>
            <div className="members-modal-footer">
              <button type="button" className="members-btn-secondary" onClick={() => setDeleteDailyReportItem(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="members-btn-primary"
                style={{ background: "#dc2626" }}
                disabled={submitting}
                onClick={handleConfirmDeleteDailyReport}
              >
                {submitting ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: SUPER ADMIN - EDIT CUSTOMER VISIT REPORT
      ========================================================= */}
      {editVisitReportItem && (
        <div className="members-modal-overlay" onClick={() => setEditVisitReportItem(null)}>
          <div className="members-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <div>
                <h3 style={{ margin: 0 }}>Edit Customer Visit Report</h3>
                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                  Submitted by: <strong>{editVisitReportItem.user?.name}</strong> ({editVisitReportItem.user?.email})
                </div>
              </div>
              <button type="button" className="members-modal-close" onClick={() => setEditVisitReportItem(null)}>
                ×
              </button>
            </div>
            <form onSubmit={handleSaveVisitReport}>
              <div className="members-modal-body" style={{ maxHeight: "70vh", overflowY: "auto" }}>
                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Customer / Client Name *</label>
                    <input
                      type="text"
                      required
                      value={editVisitReportForm.customerName}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, customerName: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Company / Factory Name</label>
                    <input
                      type="text"
                      value={editVisitReportForm.companyName}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, companyName: e.target.value })}
                    />
                  </div>
                </div>

                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Visit Date *</label>
                    <input
                      type="date"
                      required
                      value={editVisitReportForm.visitDate}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, visitDate: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Visit Time</label>
                    <input
                      type="text"
                      placeholder="e.g. 11:30 AM"
                      value={editVisitReportForm.visitTime}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, visitTime: e.target.value })}
                    />
                  </div>
                </div>

                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Contact Person</label>
                    <input
                      type="text"
                      value={editVisitReportForm.contactPerson}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, contactPerson: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Designation</label>
                    <input
                      type="text"
                      value={editVisitReportForm.contactDesignation}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, contactDesignation: e.target.value })}
                    />
                  </div>
                </div>

                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Phone Number</label>
                    <input
                      type="text"
                      value={editVisitReportForm.phone}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, phone: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Email Address</label>
                    <input
                      type="email"
                      value={editVisitReportForm.email}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, email: e.target.value })}
                    />
                  </div>
                </div>

                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Location / Address</label>
                    <input
                      type="text"
                      value={editVisitReportForm.location}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, location: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Product / Machine of Interest</label>
                    <input
                      type="text"
                      value={editVisitReportForm.productOfInterest}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, productOfInterest: e.target.value })}
                    />
                  </div>
                </div>

                <div className="members-form-group">
                  <label>Reason / Purpose of Visit *</label>
                  <input
                    type="text"
                    required
                    value={editVisitReportForm.purpose}
                    onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, purpose: e.target.value })}
                  />
                </div>

                <div className="members-form-group">
                  <label>Conversation & Discussion Summary *</label>
                  <textarea
                    required
                    rows={4}
                    value={editVisitReportForm.discussionSummary}
                    onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, discussionSummary: e.target.value })}
                  />
                </div>

                <div className="members-form-row">
                  <div className="members-form-group">
                    <label>Visit Outcome / Next Steps</label>
                    <input
                      type="text"
                      value={editVisitReportForm.outcome}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, outcome: e.target.value })}
                    />
                  </div>
                  <div className="members-form-group">
                    <label>Next Follow-Up Date</label>
                    <input
                      type="date"
                      value={editVisitReportForm.nextFollowUpDate}
                      onChange={(e) => setEditVisitReportForm({ ...editVisitReportForm, nextFollowUpDate: e.target.value })}
                    />
                  </div>
                </div>

                {/* Attachments Section */}
                <FileAttachmentUpload
                  files={editVisitReportPendingFiles}
                  onFilesChange={setEditVisitReportPendingFiles}
                  existingAttachments={editVisitReportAttachments}
                  onDeleteExisting={handleDeleteVisitReportAttachment}
                  multiple={true}
                  label="Visit Attachments, Machine & Site Photos"
                  helperText="Upload customer site photos or machine inspection files"
                  disabled={submitting}
                />
              </div>
              <div className="members-modal-footer">
                <button type="button" className="members-btn-secondary" onClick={() => setEditVisitReportItem(null)}>
                  Cancel
                </button>
                <button type="submit" className="members-btn-primary" disabled={submitting}>
                  {submitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: SUPER ADMIN - DELETE CUSTOMER VISIT REPORT
      ========================================================= */}
      {deleteVisitReportItem && (
        <div className="members-modal-overlay" onClick={() => setDeleteVisitReportItem(null)}>
          <div className="members-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="members-modal-header">
              <h3 style={{ margin: 0, color: "#dc2626" }}>Delete Customer Visit Report</h3>
              <button type="button" className="members-modal-close" onClick={() => setDeleteVisitReportItem(null)}>
                ×
              </button>
            </div>
            <div className="members-modal-body">
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#1f2937" }}>
                Are you sure you want to permanently delete this customer visit report for{" "}
                <strong>{deleteVisitReportItem.customerName}</strong> reported by{" "}
                <strong>{deleteVisitReportItem.user?.name}</strong>?
              </p>
              <div
                style={{
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  padding: "12px",
                  borderRadius: "6px",
                  fontSize: "12px",
                  color: "#991b1b",
                }}
              >
                <div>• Customer: <strong>{deleteVisitReportItem.customerName}</strong> {deleteVisitReportItem.companyName ? `(${deleteVisitReportItem.companyName})` : ""}</div>
                <div>• Date: <strong>{deleteVisitReportItem.visitDate}</strong></div>
                <div>• Attachments: <strong>{deleteVisitReportItem.attachments?.length || 0} file(s)</strong> (will be deleted from disk)</div>
              </div>
            </div>
            <div className="members-modal-footer">
              <button type="button" className="members-btn-secondary" onClick={() => setDeleteVisitReportItem(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="members-btn-primary"
                style={{ background: "#dc2626" }}
                disabled={submitting}
                onClick={handleConfirmDeleteVisitReport}
              >
                {submitting ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {previewModalImg && (
        <div className="attachment-lightbox-overlay" onClick={() => setPreviewModalImg(null)}>
          <div className="attachment-lightbox-content" onClick={(e) => e.stopPropagation()}>
            <div className="attachment-lightbox-header">
              <span className="attachment-lightbox-title">{previewModalImg.name}</span>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {previewModalImg.downloadUrl && (
                  <a
                    href={previewModalImg.downloadUrl}
                    download={previewModalImg.filename || "download"}
                    className="members-btn-secondary"
                    style={{ padding: "4px 10px", fontSize: "11px", textDecoration: "none", color: "#0f172a" }}
                  >
                    ⬇ Download
                  </a>
                )}
                <button
                  type="button"
                  className="attachment-lightbox-close"
                  onClick={() => setPreviewModalImg(null)}
                >
                  ×
                </button>
              </div>
            </div>
            <div className="attachment-lightbox-body">
              <img
                src={previewModalImg.url}
                alt={previewModalImg.name}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = FALLBACK_IMAGE_DATA_URI;
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
