export const activityDateTime = (value) => {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
};

export const activityTime = (value) => {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
};

export const todayInOfficeTimeZone = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

export const roleLabel = (role) => role === "ESTIMATOR" ? "Estimator" : "Member";

export const shortText = (value, limit = 180) => {
  if (!value) return "—";
  return value.length > limit ? `${value.slice(0, limit)}…` : value;
};
