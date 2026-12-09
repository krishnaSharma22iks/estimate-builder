import { useEffect, useState } from "react";
import { apiFetch as fetch, API_BASE_URL } from "../services/api";
import { useAuth } from "../contexts/useAuth";
import {
  readMimiEnabledPreference,
  writeMimiEnabledPreference,
} from "../utils/mimiPreference.js";

const API_URL = `${API_BASE_URL}/company-settings`;

function Settings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [message, setMessage] = useState("");
  const [mimiEnabled, setMimiEnabled] = useState(() =>
    readMimiEnabledPreference(user?.id)
  );
  const [mimiPreferenceError, setMimiPreferenceError] = useState("");

  // ========================================
  // FORM STATE
  // ========================================

  const [form, setForm] = useState({
    dashboardLogo: "",
    dashboardCompanyName: "",
    dashboardAddress: "",
    dashboardPhone: "",
    dashboardEmail: "",
    dashboardWebsite: "",

    estimateLogo: "",
    estimateCompanyName: "",
    estimateAddress: "",
    estimatePhone: "",
    estimateEmail: "",
    estimateWebsite: "",
    estimateGstin: "",
    estimateCin: "",
  });

  // ========================================
  // FETCH SETTINGS
  // ========================================

  const fetchSettings = async () => {
    try {
      setLoading(true);

      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error("Failed to fetch settings");
      }

      const data = await response.json();

      setSettings(data);

      setForm({
        dashboardLogo: data.dashboardLogo || "",
        dashboardCompanyName:
          data.dashboardCompanyName || "",
        dashboardAddress:
          data.dashboardAddress || "",
        dashboardPhone:
          data.dashboardPhone || "",
        dashboardEmail:
          data.dashboardEmail || "",
        dashboardWebsite:
          data.dashboardWebsite || "",

        estimateLogo: data.estimateLogo || "",
        estimateCompanyName:
          data.estimateCompanyName || "",
        estimateAddress:
          data.estimateAddress || "",
        estimatePhone:
          data.estimatePhone || "",
        estimateEmail:
          data.estimateEmail || "",
        estimateWebsite:
          data.estimateWebsite || "",
        estimateGstin:
          data.estimateGstin || "",
        estimateCin:
          data.estimateCin || "",
      });
    } catch (error) {
      console.error(
        "Settings fetch error:",
        error
      );

      setMessage(
        "Unable to load company settings."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  useEffect(() => {
    setMimiEnabled(readMimiEnabledPreference(user?.id));
  }, [user?.id]);

  const handleMimiPreferenceChange = (event) => {
    const enabled = event.target.checked;
    try {
      writeMimiEnabledPreference(user?.id, enabled);
      setMimiEnabled(enabled);
      setMimiPreferenceError("");
    } catch (error) {
      console.error("Save Mimi preference failed:", error);
      setMimiPreferenceError("Unable to save the Mimi AI preference in this browser.");
    }
  };

  // ========================================
  // INPUT CHANGE
  // ========================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ========================================
  // LOGO UPLOAD
  // ========================================

  const handleLogoUpload = (e, fieldName) => {
    const file = e.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      alert("Please select an image file.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setForm((previous) => ({
        ...previous,
        [fieldName]: reader.result,
      }));
    };

    reader.readAsDataURL(file);
  };

  // ========================================
  // SAVE SETTINGS
  // ========================================

  const handleSave = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      setMessage("");

      const response = await fetch(API_URL, {
        method: "PUT",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Failed to save settings"
        );
      }

      setSettings(data.settings);

      setMessage(
        "Company details saved successfully."
      );

      setTimeout(() => {
        setMessage("");
      }, 3000);
    } catch (error) {
      console.error(
        "Save settings error:",
        error
      );

      setMessage(
        error.message ||
          "Failed to save company details."
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // LOADING
  // ========================================

  if (loading) {
    return (
      <div style={styles.loadingPage}>
        <div style={styles.loadingCard}>
          <div style={styles.spinner}></div>

          <p>Loading settings...</p>
        </div>
      </div>
    );
  }

  // ========================================
  // RENDER
  // ========================================

  const isDashboard =
    activeTab === "dashboard";
  const isUsers = activeTab === "users";

  return (
    <div style={styles.page}>
      {/* ==================================
          HEADER
      ================================== */}

      <div style={styles.header}>
        <div>
          <p style={styles.eyebrow}>
            SETTINGS
          </p>

          <h1 style={styles.title}>
            Company Settings
          </h1>

          <p style={styles.subtitle}>
            Manage your dashboard and estimate
            company information separately.
          </p>
        </div>
      </div>

      {/* ==================================
          SUCCESS / ERROR MESSAGE
      ================================== */}

      {message && (
        <div style={styles.message}>
          <span>✓</span>
          {message}
        </div>
      )}

      <section style={styles.mimiSettingsCard} aria-labelledby="mimi-settings-title">
        <div>
          <h2 id="mimi-settings-title" style={styles.cardTitle}>Mimi AI</h2>
          <p style={styles.cardDescription}>
            Show the floating Mimi assistant for your account in this browser.
          </p>
          {mimiPreferenceError && (
            <p role="alert" style={styles.mimiPreferenceError}>{mimiPreferenceError}</p>
          )}
        </div>
        <label style={styles.mimiSettingControl}>
          <input
            type="checkbox"
            checked={mimiEnabled}
            onChange={handleMimiPreferenceChange}
            aria-label="Enable Mimi AI"
            style={styles.mimiCheckbox}
          />
          <span>{mimiEnabled ? "Enabled" : "Disabled"}</span>
        </label>
      </section>

      {/* ==================================
          TABS
      ================================== */}

      <div style={styles.tabsWrapper}>
        <button
          type="button"
          onClick={() =>
            setActiveTab("dashboard")
          }
          style={{
            ...styles.tab,
            ...(isDashboard
              ? styles.activeTab
              : {}),
          }}
        >
          <span style={styles.tabIcon}>
            ▣
          </span>

          Dashboard Details

          <span style={styles.tabSmall}>
            Sidebar & Dashboard
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveTab("estimate")
          }
          style={{
            ...styles.tab,
            ...(activeTab === "estimate"
              ? styles.activeTab
              : {}),
          }}
        >
          <span style={styles.tabIcon}>
            ₹
          </span>

          Estimate Details

          <span style={styles.tabSmall}>
            PDF & Estimate
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("users")}
          style={{
            ...styles.tab,
            ...(isUsers ? styles.activeTab : {}),
          }}
        >
          <span style={styles.tabIcon}>♙</span>
          User Accounts
          <span style={styles.tabSmall}>Manage Estimators</span>
        </button>
      </div>

      {/* ==================================
          FORM
      ================================== */}

      {isUsers ? (
        <UserAccounts />
      ) : (
      <form
        onSubmit={handleSave}
        style={styles.form}
      >
        {isDashboard ? (
          <>
            {/* DASHBOARD LOGO */}

            <section style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h2 style={styles.cardTitle}>
                    Dashboard Branding
                  </h2>

                  <p style={styles.cardDescription}>
                    This information will be
                    displayed inside your
                    software dashboard.
                  </p>
                </div>
              </div>

              <div style={styles.logoSection}>
                <div style={styles.logoPreview}>
                  {form.dashboardLogo ? (
                    <img
                      src={form.dashboardLogo}
                      alt="Dashboard Logo"
                      style={styles.logoImage}
                    />
                  ) : (
                    <span style={styles.logoPlaceholder}>
                      LOGO
                    </span>
                  )}
                </div>

                <div>
                  <label style={styles.uploadButton}>
                    Upload Logo

                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) =>
                        handleLogoUpload(
                          e,
                          "dashboardLogo"
                        )
                      }
                    />
                  </label>

                  <p style={styles.helpText}>
                    PNG, JPG or WEBP
                  </p>
                </div>
              </div>
            </section>

            {/* DASHBOARD DETAILS */}

            <section style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h2 style={styles.cardTitle}>
                    Dashboard Company Details
                  </h2>

                  <p style={styles.cardDescription}>
                    Used for your dashboard
                    branding.
                  </p>
                </div>
              </div>

              <div style={styles.grid}>
                <Input
                  label="Company Name"
                  name="dashboardCompanyName"
                  value={
                    form.dashboardCompanyName
                  }
                  onChange={handleChange}
                  placeholder="Your Company Name"
                />

                <Input
                  label="Phone Number"
                  name="dashboardPhone"
                  value={
                    form.dashboardPhone
                  }
                  onChange={handleChange}
                  placeholder="+91 XXXXX XXXXX"
                />

                <Input
                  label="Email"
                  name="dashboardEmail"
                  value={
                    form.dashboardEmail
                  }
                  onChange={handleChange}
                  placeholder="company@example.com"
                />

                <Input
                  label="Website"
                  name="dashboardWebsite"
                  value={
                    form.dashboardWebsite
                  }
                  onChange={handleChange}
                  placeholder="www.example.com"
                />
              </div>

              <Textarea
                label="Company Address"
                name="dashboardAddress"
                value={
                  form.dashboardAddress
                }
                onChange={handleChange}
                placeholder="Enter company address"
              />
            </section>
          </>
        ) : (
          <>
            {/* ESTIMATE LOGO */}

            <section style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h2 style={styles.cardTitle}>
                    Estimate Branding
                  </h2>

                  <p style={styles.cardDescription}>
                    These details will be used
                    when generating estimate PDFs.
                  </p>
                </div>
              </div>

              <div style={styles.logoSection}>
                <div style={styles.logoPreview}>
                  {form.estimateLogo ? (
                    <img
                      src={form.estimateLogo}
                      alt="Estimate Logo"
                      style={styles.logoImage}
                    />
                  ) : (
                    <span style={styles.logoPlaceholder}>
                      LOGO
                    </span>
                  )}
                </div>

                <div>
                  <label style={styles.uploadButton}>
                    Upload Logo

                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) =>
                        handleLogoUpload(
                          e,
                          "estimateLogo"
                        )
                      }
                    />
                  </label>

                  <p style={styles.helpText}>
                    PNG, JPG or WEBP
                  </p>
                </div>
              </div>
            </section>

            {/* ESTIMATE DETAILS */}

            <section style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h2 style={styles.cardTitle}>
                    Estimate Company Details
                  </h2>

                  <p style={styles.cardDescription}>
                    These details appear on the
                    generated estimate PDF.
                  </p>
                </div>
              </div>

              <div style={styles.grid}>
                <Input
                  label="Company Name"
                  name="estimateCompanyName"
                  value={
                    form.estimateCompanyName
                  }
                  onChange={handleChange}
                  placeholder="Your Company Name"
                />

                <Input
                  label="Phone Number"
                  name="estimatePhone"
                  value={
                    form.estimatePhone
                  }
                  onChange={handleChange}
                  placeholder="+91 XXXXX XXXXX"
                />

                <Input
                  label="Email"
                  name="estimateEmail"
                  value={
                    form.estimateEmail
                  }
                  onChange={handleChange}
                  placeholder="sales@example.com"
                />

                <Input
                  label="Website"
                  name="estimateWebsite"
                  value={
                    form.estimateWebsite
                  }
                  onChange={handleChange}
                  placeholder="www.example.com"
                />

                <Input
                  label="GSTIN"
                  name="estimateGstin"
                  value={
                    form.estimateGstin
                  }
                  onChange={handleChange}
                  placeholder="GSTIN"
                />

                <Input
                  label="CIN"
                  name="estimateCin"
                  value={
                    form.estimateCin
                  }
                  onChange={handleChange}
                  placeholder="CIN"
                />
              </div>

              <Textarea
                label="Estimate Company Address"
                name="estimateAddress"
                value={
                  form.estimateAddress
                }
                onChange={handleChange}
                placeholder="Enter address to show on estimate"
              />
            </section>
          </>
        )}

        {/* ==================================
            SAVE BAR
        ================================== */}

        <div style={styles.saveBar}>
          <div>
            <strong style={styles.saveTitle}>
              {isDashboard
                ? "Dashboard Details"
                : "Estimate Details"}
            </strong>

            <span style={styles.saveText}>
              {" "}
              will be saved separately.
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            style={{
              ...styles.saveButton,
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving
              ? "Saving..."
              : "Save Changes"}
          </button>
        </div>
      </form>
      )}
    </div>
  );
}

function UserAccounts() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleCreate = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`${API_BASE_URL}/auth/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to create Estimator account");
      }
      setName("");
      setEmail("");
      setPassword("");
      setMessage("Estimator account created. Share the initial password securely.");
    } catch (requestError) {
      setError(requestError.message || "Unable to create Estimator account");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleCreate} style={styles.form}>
      {error && <p role="alert" style={{ ...styles.message, color: "#b42318" }}>{error}</p>}
      {message && <p role="status" style={styles.message}>{message}</p>}
      <section style={styles.card}>
        <div style={styles.cardHeader}>
          <div>
            <h2 style={styles.cardTitle}>Create Estimator Account</h2>
            <p style={styles.cardDescription}>
              New accounts receive the Estimator role. Passwords must contain at least 12 characters.
            </p>
          </div>
        </div>
        <div style={styles.grid}>
          <Input label="Full name" name="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Estimator name" />
          <Input label="Email address" name="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" />
          <div style={styles.field}>
            <label style={styles.label}>Initial password</label>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              required
              style={styles.input}
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Role</label>
            <input value="Estimator" readOnly style={styles.input} />
          </div>
        </div>
      </section>
      <div style={styles.saveBar}>
        <strong style={styles.saveTitle}>Only Super Admin can create accounts.</strong>
        <button type="submit" disabled={busy} style={styles.saveButton}>
          {busy ? "Creating..." : "Create Estimator"}
        </button>
      </div>
    </form>
  );
}

// ========================================
// INPUT COMPONENT
// ========================================

function Input({
  label,
  name,
  value,
  onChange,
  placeholder,
}) {
  return (
    <div style={styles.field}>
      <label style={styles.label}>
        {label}
      </label>

      <input
        type="text"
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={styles.input}
      />
    </div>
  );
}

// ========================================
// TEXTAREA COMPONENT
// ========================================

function Textarea({
  label,
  name,
  value,
  onChange,
  placeholder,
}) {
  return (
    <div style={styles.fieldFull}>
      <label style={styles.label}>
        {label}
      </label>

      <textarea
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        rows="4"
        style={styles.textarea}
      />
    </div>
  );
}

// ========================================
// STYLES
// ========================================

const styles = {
  page: {
    minHeight: "100%",
    padding: "32px",
    background: "#f7f8fa",
    color: "#171717",
    boxSizing: "border-box",
  },

  header: {
    marginBottom: "26px",
  },

  eyebrow: {
    margin: 0,
    color: "#b91c1c",
    fontSize: "12px",
    fontWeight: 800,
    letterSpacing: "1.5px",
  },

  title: {
    margin: "6px 0 8px",
    fontSize: "30px",
    fontWeight: 800,
    letterSpacing: "-0.6px",
  },

  subtitle: {
    margin: 0,
    color: "#6b7280",
    fontSize: "14px",
  },

  message: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "13px 16px",
    marginBottom: "20px",
    borderRadius: "12px",
    background: "#f0fdf4",
    border: "1px solid #bbf7d0",
    color: "#166534",
    fontSize: "14px",
    fontWeight: 600,
  },

  mimiSettingsCard: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "20px",
    maxWidth: "1050px",
    marginBottom: "20px",
    padding: "20px 24px",
    border: "1px solid #2b323b",
    borderRadius: "16px",
    background: "#14181e",
    boxShadow: "0 10px 28px rgba(0,0,0,0.18)",
  },

  mimiSettingControl: {
    display: "flex",
    flex: "0 0 auto",
    alignItems: "center",
    gap: "9px",
    color: "#374151",
    fontSize: "13px",
    fontWeight: 700,
    cursor: "pointer",
  },

  mimiCheckbox: {
    width: "18px",
    height: "18px",
    margin: 0,
    accentColor: "#b91c1c",
    cursor: "pointer",
  },

  mimiPreferenceError: {
    margin: "8px 0 0",
    color: "#b42318",
    fontSize: "12px",
  },

  tabsWrapper: {
    display: "flex",
    gap: "10px",
    marginBottom: "20px",
    padding: "6px",
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "16px",
    width: "fit-content",
    maxWidth: "100%",
    boxSizing: "border-box",
  },

  tab: {
    border: "none",
    background: "transparent",
    borderRadius: "11px",
    padding: "12px 18px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: 700,
    color: "#6b7280",
    display: "flex",
    alignItems: "center",
    gap: "9px",
  },

  activeTab: {
    background: "#111827",
    color: "#ffffff",
  },

  tabIcon: {
    fontSize: "16px",
  },

  tabSmall: {
    fontSize: "11px",
    fontWeight: 500,
    opacity: 0.65,
  },

  form: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    maxWidth: "1050px",
  },

  card: {
    background: "#14181e",
    border: "1px solid #2b323b",
    borderRadius: "18px",
    padding: "24px",
    boxSizing: "border-box",
    boxShadow: "0 10px 28px rgba(0,0,0,0.18)",
  },

  cardHeader: {
    marginBottom: "22px",
  },

  cardTitle: {
    margin: 0,
    fontSize: "18px",
    fontWeight: 800,
  },

  cardDescription: {
    margin: "6px 0 0",
    color: "#aeb7c2",
    fontSize: "13px",
    lineHeight: 1.5,
  },

  logoSection: {
    display: "flex",
    alignItems: "center",
    gap: "18px",
  },

  logoPreview: {
    width: "90px",
    height: "90px",
    borderRadius: "14px",
    border: "1px dashed #d1d5db",
    background: "#f9fafb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0,
  },

  logoImage: {
    width: "100%",
    height: "100%",
    objectFit: "contain",
  },

  logoPlaceholder: {
    color: "#9ca3af",
    fontSize: "12px",
    fontWeight: 800,
  },

  uploadButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "10px 16px",
    borderRadius: "9px",
    background: "#111827",
    color: "#ffffff",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 700,
  },

  helpText: {
    margin: "7px 0 0",
    color: "#9ca3af",
    fontSize: "11px",
  },

  grid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(2, minmax(0, 1fr))",
    gap: "18px",
  },

  field: {
    display: "flex",
    flexDirection: "column",
    gap: "7px",
  },

  fieldFull: {
    display: "flex",
    flexDirection: "column",
    gap: "7px",
    marginTop: "18px",
  },

  label: {
    fontSize: "12px",
    fontWeight: 700,
    color: "#c2cad3",
  },

  input: {
    width: "100%",
    height: "44px",
    padding: "0 13px",
    border: "1px solid #dfe3e8",
    borderRadius: "9px",
    outline: "none",
    background: "#ffffff",
    color: "#111827",
    fontSize: "14px",
    boxSizing: "border-box",
  },

  textarea: {
    width: "100%",
    padding: "12px 13px",
    border: "1px solid #dfe3e8",
    borderRadius: "9px",
    outline: "none",
    background: "#ffffff",
    color: "#111827",
    fontSize: "14px",
    resize: "vertical",
    boxSizing: "border-box",
    fontFamily: "inherit",
  },

  saveBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "20px",
    padding: "16px 18px",
    background: "#111827",
    borderRadius: "15px",
    color: "#ffffff",
  },

  saveTitle: {
    fontSize: "13px",
  },

  saveText: {
    color: "#9ca3af",
    fontSize: "12px",
  },

  saveButton: {
    border: "none",
    borderRadius: "9px",
    padding: "11px 20px",
    background: "#dc2626",
    color: "#ffffff",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 800,
    whiteSpace: "nowrap",
  },

  loadingPage: {
    minHeight: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#f7f8fa",
  },

  loadingCard: {
    textAlign: "center",
    color: "#6b7280",
  },

  spinner: {
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    border: "3px solid #e5e7eb",
    borderTopColor: "#dc2626",
    margin: "0 auto 12px",
  },
};

export default Settings;