import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { API_BASE_URL, apiFetch } from "../services/api";
import "./ClientAssignments.css";

const TASK_TYPES = [
  ["FOLLOW_UP_ESTIMATE", "Follow up on estimate"],
  ["DISCUSS_REQUIREMENT", "Discuss machine requirement"],
  ["VISIT_CLIENT", "Visit client"],
  ["COLLECT_PAYMENT", "Collect payment"],
  ["DISCUSS_DELIVERY_INSTALLATION", "Discuss delivery or installation"],
  ["OTHER", "Other"],
];
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const inputDate = (date) => date ? new Date(date).toISOString().slice(0, 10) : "";

async function readJson(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || fallback);
  return data;
}

export default function ClientAssignmentForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditing = Boolean(id);
  const [clientId, setClientId] = useState(searchParams.get("clientId") || "");
  const [clientSearch, setClientSearch] = useState("");
  const [clients, setClients] = useState([]);
  const [selectedClient, setSelectedClient] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [reasons, setReasons] = useState([]);
  const [clientOptions, setClientOptions] = useState(null);
  const [assignment, setAssignment] = useState(null);
  const [form, setForm] = useState({
    assignedToId: "",
    reasonId: "",
    assignedDate: today(),
    dueDate: "",
    instructions: "",
    tasks: [],
    machines: [],
    machineAttachments: {},
    externalEstimateIds: [],
  });
  const [newReason, setNewReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [employeeResponse, reasonResponse, assignmentResponse] = await Promise.all([
          apiFetch(`${API_BASE_URL}/assignments/employees`),
          apiFetch(`${API_BASE_URL}/assignments/reasons`),
          isEditing ? apiFetch(`${API_BASE_URL}/assignments/${id}`) : Promise.resolve(null),
        ]);
        const [employeeData, reasonData, assignmentData] = await Promise.all([
          readJson(employeeResponse, "Unable to load active employees."),
          readJson(reasonResponse, "Unable to load assignment reasons."),
          assignmentResponse ? readJson(assignmentResponse, "Unable to load assignment.") : null,
        ]);
        if (!active) return;
        setEmployees(employeeData.users || []);
        const availableReasons = [...(reasonData.reasons || [])];
        if (assignmentData?.assignment) {
          const current = assignmentData.assignment;
          if (current.reason && !availableReasons.some((reason) => reason.id === current.reason.id)) {
            availableReasons.push(current.reason);
          }
          setAssignment(current);
          setClientId(String(current.client.id));
          setSelectedClient(current.client);
          setClientSearch(current.client.company || current.client.name);
          setForm({
            assignedToId: String(current.assignedTo?.id || ""),
            reasonId: String(current.reason?.id || ""),
            assignedDate: inputDate(current.assignedDate),
            dueDate: inputDate(current.dueDate),
            instructions: current.instructions || "",
            tasks: current.tasks.map((task) => ({ taskType: task.taskType, description: task.description })),
            machines: current.machines.flatMap((machine) => [
              ...(machine.clientMachineId ? [`cm-${machine.clientMachineId}`] : []),
              ...(machine.quotationItemId ? [`qi-${machine.quotationItemId}`] : []),
            ]),
            machineAttachments: Object.fromEntries(current.machines
              .filter((machine) => machine.quotationItemId)
              .map((machine) => [
                `qi-${machine.quotationItemId}`,
                (machine.attachments || []).map((attachment) => String(attachment.id)),
              ])),
            externalEstimateIds: current.estimates.map((estimate) => estimate.id).filter(Boolean).map(String),
          });
        } else if (searchParams.get("clientId")) {
          setClientId(searchParams.get("clientId"));
        }
        setReasons(availableReasons);
      } catch (loadError) {
        if (active) setError(loadError.message || "Unable to load assignment form.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [id, isEditing, searchParams]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const query = clientSearch.trim()
          ? `?search=${encodeURIComponent(clientSearch.trim())}`
          : "";
        const response = await apiFetch(`${API_BASE_URL}/assignments/clients${query}`);
        const data = await readJson(response, "Unable to search clients.");
        if (active) {
          setClients(data.clients || []);
          if (selectedClient && !data.clients?.some((client) => client.id === selectedClient.id)) {
            setClients((current) => [selectedClient, ...current]);
          }
        }
      } catch (loadError) {
        if (active) setError(loadError.message || "Unable to search clients.");
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [clientSearch, selectedClient]);

  useEffect(() => {
    let active = true;
    if (!clientId) {
      setClientOptions(null);
      return () => { active = false; };
    }
    apiFetch(`${API_BASE_URL}/assignments/clients/${encodeURIComponent(clientId)}/options`)
      .then((response) => readJson(response, "Unable to load selected client machines."))
      .then((data) => {
        if (!active) return;
        setClientOptions(data);
        setSelectedClient(data.client);
        setClientSearch(data.client.company || data.client.name);
      })
      .catch((loadError) => {
        if (active) {
          setClientOptions(null);
          setError(loadError.message || "Unable to load selected client machines.");
        }
      });
    return () => { active = false; };
  }, [clientId]);

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const toggleMachine = (key) => {
    setForm((current) => {
      const selected = current.machines.includes(key);
      const machineAttachments = { ...current.machineAttachments };
      if (selected) delete machineAttachments[key];
      return {
        ...current,
        machines: selected
          ? current.machines.filter((item) => item !== key)
          : [...current.machines, key],
        machineAttachments,
      };
    });
  };

  const toggleMachineAttachment = (machineKey, attachmentId) => {
    setForm((current) => {
      const selected = current.machineAttachments[machineKey] || [];
      return {
        ...current,
        machineAttachments: {
          ...current.machineAttachments,
          [machineKey]: selected.includes(String(attachmentId))
            ? selected.filter((item) => item !== String(attachmentId))
            : [...selected, String(attachmentId)],
        },
      };
    });
  };

  const toggleTask = (taskType) => {
    setForm((current) => ({
      ...current,
      tasks: current.tasks.some((task) => task.taskType === taskType)
        ? current.tasks.filter((task) => task.taskType !== taskType)
        : [...current.tasks, { taskType, description: "" }],
    }));
  };

  const addReason = async () => {
    const name = newReason.trim();
    if (!name) return;
    setError("");
    try {
      const response = await apiFetch(`${API_BASE_URL}/assignments/reasons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await readJson(response, "Unable to add assignment reason.");
      setReasons((current) => [...current, data.reason].sort((a, b) => a.name.localeCompare(b.name)));
      updateForm("reasonId", String(data.reason.id));
      setNewReason("");
    } catch (reasonError) {
      setError(reasonError.message || "Unable to add assignment reason.");
    }
  };

  const submit = async (event, status = null) => {
    event?.preventDefault();
    if (!clientId) return setError("Select a client.");
    if (!form.machines.length) return setError("Select at least one client machine or estimate machine.");
    if (!form.tasks.length) return setError("Select at least one task.");
    if (form.tasks.some((task) => task.taskType === "OTHER" && !task.description.trim())) {
      return setError("Enter a description for the Other task.");
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        clientId: Number(clientId),
        assignedToId: Number(form.assignedToId),
        reasonId: Number(form.reasonId),
        assignedDate: form.assignedDate,
        dueDate: form.dueDate || null,
        instructions: form.instructions,
        tasks: form.tasks,
        machines: form.machines,
        machineAttachments: form.machineAttachments,
        externalEstimateIds: form.externalEstimateIds.map(Number),
        ...(status ? { status } : {}),
      };
      const response = await apiFetch(`${API_BASE_URL}/assignments${isEditing ? `/${id}` : ""}`, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await readJson(response, "Unable to save assignment.");
      navigate(`/assignments/${data.assignment.id}`, {
        replace: true,
        state: { notice: isEditing ? "Assignment updated." : "Assignment created." },
      });
    } catch (saveError) {
      setError(saveError.message || "Unable to save assignment.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <main className="clients-page assignment-page"><div className="clients-panel clients-message">Loading assignment form…</div></main>;
  }

  return (
    <main className="clients-page assignment-page">
      <header className="clients-heading assignment-heading">
        <div>
          <span className="clients-eyebrow">ESTIMATES &amp; SALES</span>
          <h2>{isEditing ? "Edit Assignment" : "Assign Client"}</h2>
          <p>Choose only the machines, estimates, attachments, and tasks this employee needs.</p>
        </div>
        <Link className="clients-secondary-button" to={assignment ? `/assignments/${assignment.id}` : "/assignments"}>Cancel</Link>
      </header>

      {error && <div className="clients-alert" role="alert">{error}</div>}

      <form className="assignment-form" onSubmit={(event) => submit(event)}>
        <section className="clients-panel assignment-form-section">
          <div className="client-section-heading"><div><h3>Assignment details</h3><p>Assign to an active Member or Estimator.</p></div></div>
          <div className="assignment-form-grid">
            <label>
              <span>Search client / company</span>
              <input value={clientSearch} onChange={(event) => {
                setClientSearch(event.target.value);
                setClientId("");
                setSelectedClient(null);
                setClientOptions(null);
                setForm((current) => ({ ...current, machines: [], machineAttachments: {}, externalEstimateIds: [] }));
              }} placeholder="Type a client or company name" />
            </label>
            <label>
              <span>Select client</span>
              <select value={clientId} onChange={(event) => {
                const nextId = event.target.value;
                setClientId(nextId);
                const nextClient = clients.find((client) => String(client.id) === nextId);
                if (nextClient) setSelectedClient(nextClient);
                setForm((current) => ({ ...current, machines: [], machineAttachments: {}, externalEstimateIds: [] }));
              }} required>
                <option value="">Choose a client</option>
                {clients.map((client) => (
                  <option value={client.id} key={client.id}>{client.company || client.name}{client.company ? ` · ${client.name}` : ""}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Assigned employee</span>
              <select value={form.assignedToId} onChange={(event) => updateForm("assignedToId", event.target.value)} required>
                <option value="">Choose an active employee</option>
                {employees.map((employee) => (
                  <option value={employee.id} key={employee.id}>{employee.name} · {employee.role}{employee.designation ? ` · ${employee.designation}` : ""}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Assignment reason</span>
              <select value={form.reasonId} onChange={(event) => updateForm("reasonId", event.target.value)} required>
                <option value="">Choose a reason</option>
                {reasons.map((reason) => <option value={reason.id} key={reason.id}>{reason.name}</option>)}
              </select>
            </label>
            <label><span>Assigned date</span><input type="date" value={form.assignedDate} onChange={(event) => updateForm("assignedDate", event.target.value)} required /></label>
            <label><span>Due date / planned visit <small>(optional)</small></span><input type="date" value={form.dueDate} onChange={(event) => updateForm("dueDate", event.target.value)} /></label>
            <label className="assignment-form-wide">
              <span>Additional instructions <small>(optional)</small></span>
              <textarea rows={3} maxLength={5000} value={form.instructions} onChange={(event) => updateForm("instructions", event.target.value)} placeholder="Share task-specific context and instructions" />
            </label>
          </div>
          <div className="assignment-add-reason">
            <label><span>Add a new reason</span><input value={newReason} maxLength={160} onChange={(event) => setNewReason(event.target.value)} placeholder="Enter a reason name" /></label>
            <button type="button" className="clients-secondary-button" onClick={addReason} disabled={!newReason.trim()}>Add reason</button>
          </div>
        </section>

        <section className="clients-panel assignment-form-section">
          <div className="client-section-heading">
            <div><h3>Select machines</h3><p>Only selected machines and their related estimate information will be shared.</p></div>
            <span className="client-count">{form.machines.length} selected</span>
          </div>
          {!clientId ? (
            <p className="client-empty-inline">Select a client first to load saved machine and quotation entries.</p>
          ) : !clientOptions?.machines?.length ? (
            <p className="client-empty-inline">This client has no saved machines or quotation line items to assign.</p>
          ) : (
            <div className="assignment-machine-options">
              {clientOptions.machines.map((machine) => (
                <div className={`assignment-machine-option ${form.machines.includes(machine.key) ? "selected" : ""}`} key={machine.key}>
                  <input type="checkbox" aria-label={`Assign ${machine.machineName}`} checked={form.machines.includes(machine.key)} onChange={() => toggleMachine(machine.key)} />
                  <div className="assignment-option-content">
                    <strong>{machine.machineName}</strong>
                    <small>{[machine.categoryName, machine.model ? `Model ${machine.model}` : null, `Qty ${machine.quantity}`].filter(Boolean).join(" · ")}</small>
                    {machine.quotationNumber && <small>Estimate {machine.quotationNumber} · {new Date(machine.estimateDate).toLocaleDateString("en-IN")}</small>}
                    {machine.requirements && <small>Requirements: {machine.requirements}</small>}
                    {machine.machineNotes && <small>Notes: {machine.machineNotes}</small>}
                    {machine.quotedAmount !== null && machine.quotedAmount !== undefined && <small>Quoted amount: ₹ {Number(machine.quotedAmount).toLocaleString("en-IN")}</small>}
                    {machine.estimateReferences?.length > 0 && !machine.quotationNumber && <small>Related estimate: {machine.estimateReferences.map((estimate) => estimate.quotationNumber).join(", ")}</small>}
                    {form.machines.includes(machine.key) && machine.attachments?.length > 0 && (
                      <div className="assignment-machine-attachments">
                        <strong>Select machine attachments to share</strong>
                        {machine.attachments.map((attachment) => (
                          <label key={attachment.id}>
                            <input
                              type="checkbox"
                              checked={(form.machineAttachments[machine.key] || []).includes(String(attachment.id))}
                              onChange={() => toggleMachineAttachment(machine.key, attachment.id)}
                            />
                            <span>{attachment.productName}{attachment.model ? ` · ${attachment.model}` : ""}{attachment.description ? ` — ${attachment.description}` : ""}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="clients-panel assignment-form-section">
          <div className="client-section-heading"><div><h3>Tasks and selected external estimates</h3><p>Multiple tasks and files can be included in one assignment.</p></div></div>
          <div className="assignment-task-grid">
            {TASK_TYPES.map(([type, label]) => {
              const task = form.tasks.find((item) => item.taskType === type);
              return (
                <div className={`assignment-task-option ${task ? "selected" : ""}`} key={type}>
                  <label><input type="checkbox" checked={Boolean(task)} onChange={() => toggleTask(type)} /><span>{label}</span></label>
                  {type === "OTHER" && task && (
                    <input
                      aria-label="Custom task description"
                      value={task.description}
                      maxLength={300}
                      onChange={(event) => updateForm("tasks", form.tasks.map((item) =>
                        item.taskType === type ? { ...item, description: event.target.value } : item
                      ))}
                      placeholder="Describe the task"
                    />
                  )}
                </div>
              );
            })}
          </div>
          {clientOptions?.externalEstimates?.length > 0 && (
            <div className="assignment-files-selection">
              <h4>External estimate PDFs</h4>
              {clientOptions.externalEstimates.map((estimate) => (
                <label key={estimate.id}>
                  <input
                    type="checkbox"
                    checked={form.externalEstimateIds.includes(String(estimate.id))}
                    onChange={() => updateForm("externalEstimateIds", form.externalEstimateIds.includes(String(estimate.id))
                      ? form.externalEstimateIds.filter((item) => item !== String(estimate.id))
                      : [...form.externalEstimateIds, String(estimate.id)])}
                  />
                  <span>{estimate.estimateNumber || estimate.originalName}{estimate.estimateDate ? ` · ${new Date(estimate.estimateDate).toLocaleDateString("en-IN")}` : ""}</span>
                </label>
              ))}
            </div>
          )}
          {form.machines.some((key) => key.startsWith("qi-")) && (
            <p className="assignment-pdf-scope-note">
              A quotation PDF is available only when every machine line from that quotation is selected. Partial selections share only the selected machine details.
            </p>
          )}
        </section>

        <div className="assignment-form-actions">
          <button type="submit" className="clients-primary-button" disabled={saving || !clientOptions}>
            {saving ? "Saving…" : isEditing ? "Save assignment changes" : "Create assignment"}
          </button>
          {isEditing && assignment?.status !== "CANCELLED" && (
            <button type="button" className="assignment-cancel-button" disabled={saving} onClick={(event) => {
              if (window.confirm("Cancel this assignment? The assigned employee will lose access.")) submit(event, "CANCELLED");
            }}>Cancel assignment</button>
          )}
        </div>
      </form>
    </main>
  );
}
