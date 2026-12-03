import { useEffect, useMemo, useState } from "react";
import { apiFetch as fetch, API_BASE_URL } from "../services/api";
import { useAuth } from "../contexts/useAuth";

const CATEGORY_API = `${API_BASE_URL}/categories`;

function Category() {
  const { isSuperAdmin } = useAuth();
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [search, setSearch] =
    useState("");

  const [showForm, setShowForm] =
    useState(false);

  const [editingId, setEditingId] =
    useState(null);

  const [form, setForm] = useState({
    name: "",
    description: "",
    models: [],
  });

  const [modelInput, setModelInput] =
    useState("");

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  /* =========================================================
     FETCH CATEGORIES
  ========================================================= */

  const fetchCategories = async () => {
    try {
      setLoading(true);
      setError("");

      const response =
        await fetch(CATEGORY_API);

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ||
            "Failed to fetch categories"
        );
      }

      setCategories(
        Array.isArray(data)
          ? data
          : []
      );
    } catch (error) {
      console.error(
        "Fetch categories error:",
        error
      );

      setError(
        error.message ||
          "Failed to fetch categories."
      );
    } finally {
      setLoading(false);
    }
  };

  /* =========================================================
     INITIAL LOAD
  ========================================================= */

  useEffect(() => {
    fetchCategories();
  }, []);

  /* =========================================================
     FILTER
  ========================================================= */

  const filteredCategories =
    useMemo(() => {
      const value =
        search
          .trim()
          .toLowerCase();

      if (!value) {
        return categories;
      }

      return categories.filter(
        (category) => {
          const name =
            String(
              category.name || ""
            ).toLowerCase();

          const description =
            String(
              category.description ||
                ""
            ).toLowerCase();

          const models =
            Array.isArray(
              category.models
            )
              ? category.models.join(" ")
              : "";

          return (
            name.includes(value) ||
            description.includes(value) ||
            models
              .toLowerCase()
              .includes(value)
          );
        }
      );
    }, [categories, search]);

  /* =========================================================
     BASIC FORM CHANGE
  ========================================================= */

  const handleChange = (e) => {
    const {
      name,
      value,
    } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  /* =========================================================
     ADD MODEL
  ========================================================= */

  const handleAddModel = () => {
    const model =
      modelInput.trim();

    if (!model) {
      return;
    }

    const exists =
      form.models.some(
        (item) =>
          String(item)
            .toLowerCase() ===
          model.toLowerCase()
      );

    if (exists) {
      setError(
        "This model number already exists in this category."
      );

      return;
    }

    setForm((prev) => ({
      ...prev,

      models: [
        ...prev.models,
        model,
      ],
    }));

    setModelInput("");
    setError("");
  };

  /* =========================================================
     REMOVE MODEL
  ========================================================= */

  const handleRemoveModel = (
    index
  ) => {
    setForm((prev) => ({
      ...prev,

      models:
        prev.models.filter(
          (_, i) =>
            i !== index
        ),
    }));
  };

  /* =========================================================
     EDIT MODEL
  ========================================================= */

  const handleEditModel = (
    index
  ) => {
    const currentModel =
      form.models[index];

    const updated =
      window.prompt(
        "Edit model number:",
        currentModel
      );

    if (
      updated === null
    ) {
      return;
    }

    const nextModel =
      updated.trim();

    if (!nextModel) {
      return;
    }

    const duplicate =
      form.models.some(
        (model, i) =>
          i !== index &&
          String(model)
            .toLowerCase() ===
            nextModel.toLowerCase()
      );

    if (duplicate) {
      setError(
        "This model number already exists."
      );

      return;
    }

    setForm((prev) => ({
      ...prev,

      models:
        prev.models.map(
          (model, i) =>
            i === index
              ? nextModel
              : model
        ),
    }));

    setError("");
  };

  /* =========================================================
     RESET FORM
  ========================================================= */

  const resetForm = () => {
    setForm({
      name: "",
      description: "",
      models: [],
    });

    setModelInput("");
    setEditingId(null);
    setShowForm(false);
  };

  /* =========================================================
     OPEN CREATE FORM
  ========================================================= */

  const handleAddCategory = () => {
    setEditingId(null);

    setForm({
      name: "",
      description: "",
      models: [],
    });

    setModelInput("");
    setError("");
    setSuccess("");
    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  /* =========================================================
     SAVE / UPDATE CATEGORY
  ========================================================= */

  const handleSubmit = async (
    e
  ) => {
    e.preventDefault();

    if (!form.name.trim()) {
      setError(
        "Category name is required."
      );

      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        name:
          form.name.trim(),

        description:
          form.description.trim(),

        models:
          form.models.map(
            (model) =>
              String(model).trim()
          ),
      };

      const url =
        editingId
          ? `${CATEGORY_API}/${editingId}`
          : CATEGORY_API;

      const response =
        await fetch(url, {
          method:
            editingId
              ? "PUT"
              : "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify(
              payload
            ),
        });

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ||
            "Failed to save category"
        );
      }

      setSuccess(
        editingId
          ? "Category updated successfully."
          : "Category created successfully."
      );

      resetForm();

      await fetchCategories();
    } catch (error) {
      console.error(
        "Save category error:",
        error
      );

      setError(
        error.message ||
          "Failed to save category."
      );
    } finally {
      setSaving(false);
    }
  };

  /* =========================================================
     EDIT CATEGORY
  ========================================================= */

  const handleEdit = (
    category
  ) => {
    setEditingId(
      category.id
    );

    setForm({
      name:
        category.name || "",

      description:
        category.description ||
        "",

      models:
        Array.isArray(
          category.models
        )
          ? category.models
          : [],
    });

    setModelInput("");
    setShowForm(true);

    setError("");
    setSuccess("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  /* =========================================================
     DELETE CATEGORY
  ========================================================= */

  const handleDelete = async (
    id
  ) => {
    const confirmed =
      window.confirm(
        "Are you sure you want to delete this category?"
      );

    if (!confirmed) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      const response =
        await fetch(
          `${CATEGORY_API}/${id}`,
          {
            method: "DELETE",
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ||
            "Failed to delete category"
        );
      }

      setSuccess(
        "Category deleted successfully."
      );

      await fetchCategories();
    } catch (error) {
      console.error(
        "Delete category error:",
        error
      );

      setError(
        error.message ||
          "Failed to delete category."
      );
    }
  };

  return (
    <div className="category-page">

      <style>{`
        .category-page {
          width: 100%;
          max-width: 1400px;
          margin: 0 auto;
        }

        .category-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 24px;
        }

        .category-eyebrow {
          display: block;
          margin-bottom: 7px;
          color: #c90000;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.5px;
        }

        .category-header h2 {
          margin: 0;
          color: #18191d;
          font-size: 26px;
          font-weight: 750;
        }

        .category-header p {
          margin: 6px 0 0;
          color: #929292;
          font-size: 12px;
        }

        .category-add-btn {
          border: 0;
          border-radius: 10px;
          padding: 12px 18px;
          background: #c90000;
          color: #fff;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          box-shadow:
            0 8px 20px rgba(201, 0, 0, 0.18);
        }

        .category-add-btn:hover {
          background: #ae0000;
        }

        .category-alert {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 15px;
          margin-bottom: 18px;
          border-radius: 9px;
          font-size: 12px;
        }

        .category-alert button {
          border: 0;
          background: transparent;
          cursor: pointer;
          font-size: 18px;
        }

        .category-alert.error {
          background: #fff1f1;
          color: #b00000;
          border: 1px solid #ffd2d2;
        }

        .category-alert.success {
          background: #effaf2;
          color: #16803c;
          border: 1px solid #ccefd7;
        }

        .category-form-card,
        .category-list-card {
          background: #fff;
          border: 1px solid #e9e9e9;
          border-radius: 14px;
          box-shadow:
            0 8px 25px rgba(0, 0, 0, 0.035);
        }

        .category-form-card {
          padding: 22px;
          margin-bottom: 20px;
        }

        .category-form-title {
          margin-bottom: 18px;
        }

        .category-form-title h3 {
          margin: 0;
          font-size: 16px;
          color: #202124;
        }

        .category-form-title p {
          margin: 5px 0 0;
          color: #999;
          font-size: 11px;
        }

        .category-form-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
        }

        .category-field {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }

        .category-field label {
          color: #555;
          font-size: 11px;
          font-weight: 700;
        }

        .category-field label span {
          color: #c90000;
        }

        .category-field input,
        .category-field textarea {
          width: 100%;
          box-sizing: border-box;
          border: 1px solid #dedede;
          border-radius: 8px;
          padding: 11px 12px;
          outline: none;
          background: #fff;
          color: #222;
          font-family: inherit;
          font-size: 13px;
        }

        .category-field textarea {
          min-height: 88px;
          resize: vertical;
        }

        .category-field input:focus,
        .category-field textarea:focus {
          border-color: #c90000;
          box-shadow:
            0 0 0 3px rgba(201, 0, 0, 0.06);
        }

        .model-manager {
          grid-column: 1 / -1;
          margin-top: 3px;
        }

        .model-add-row {
          display: flex;
          gap: 9px;
        }

        .model-add-row input {
          flex: 1;
        }

        .model-add-btn {
          border: 0;
          border-radius: 8px;
          padding: 10px 16px;
          background: #202124;
          color: #fff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }

        .model-list-editor {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 12px;
        }

        .model-editor-item {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 7px 9px;
          border: 1px solid #e4e4e4;
          border-radius: 8px;
          background: #fafafa;
        }

        .model-editor-number {
          color: #222;
          font-size: 12px;
          font-weight: 700;
        }

        .model-editor-edit,
        .model-editor-delete {
          width: 23px;
          height: 23px;
          padding: 0;
          border-radius: 6px;
          cursor: pointer;
          font-size: 11px;
        }

        .model-editor-edit {
          border: 1px solid #ddd;
          background: #fff;
          color: #555;
        }

        .model-editor-delete {
          border: 1px solid #ffd0d0;
          background: #fff5f5;
          color: #c90000;
        }

        .model-empty {
          margin-top: 10px;
          color: #aaa;
          font-size: 11px;
        }

        .category-form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 9px;
          margin-top: 18px;
        }

        .category-cancel-btn,
        .category-save-btn {
          border-radius: 8px;
          padding: 10px 17px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }

        .category-cancel-btn {
          border: 1px solid #ddd;
          background: #fff;
          color: #555;
        }

        .category-save-btn {
          border: 0;
          background: #c90000;
          color: #fff;
        }

        .category-save-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .category-list-header {
          padding: 20px 22px;
          border-bottom: 1px solid #eeeeee;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
        }

        .category-list-header h3 {
          margin: 0;
          font-size: 16px;
          color: #222;
        }

        .category-list-header p {
          margin: 5px 0 0;
          color: #999;
          font-size: 11px;
        }

        .category-tools {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .category-search input {
          width: 280px;
          border: 1px solid #ddd;
          border-radius: 8px;
          padding: 10px 12px;
          outline: none;
          font-size: 12px;
        }

        .category-search input:focus {
          border-color: #c90000;
        }

        .category-count {
          min-width: 45px;
          padding: 9px 11px;
          border-radius: 8px;
          background: #fff1f1;
          color: #c90000;
          text-align: center;
          font-size: 12px;
          font-weight: 800;
        }

        .category-table-wrapper {
          width: 100%;
          overflow-x: auto;
        }

        .category-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 900px;
        }

        .category-table th {
          padding: 13px 16px;
          background: #fafafa;
          border-bottom: 1px solid #eeeeee;
          color: #888;
          font-size: 10px;
          text-align: left;
          text-transform: uppercase;
          letter-spacing: 0.6px;
        }

        .category-table td {
          padding: 15px 16px;
          border-bottom: 1px solid #f0f0f0;
          color: #333;
          font-size: 12px;
          vertical-align: middle;
        }

        .category-table tbody tr:hover {
          background: #fffafa;
        }

        .category-index {
          color: #999;
          font-weight: 700;
        }

        .category-name {
          color: #222;
          font-weight: 700;
        }

        .category-description {
          max-width: 300px;
          color: #888;
          line-height: 1.5;
        }

        .category-model-list {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          max-width: 420px;
        }

        .category-model-badge {
          display: inline-flex;
          align-items: center;
          padding: 5px 8px;
          border-radius: 6px;
          background: #f5f5f5;
          border: 1px solid #e5e5e5;
          color: #333;
          font-size: 10px;
          font-weight: 700;
        }

        .category-model-empty {
          color: #aaa;
          font-size: 11px;
        }

        .category-actions {
          display: flex;
          gap: 7px;
        }

        .category-edit-btn,
        .category-delete-btn {
          border-radius: 7px;
          padding: 7px 11px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }

        .category-edit-btn {
          border: 1px solid #dedede;
          background: #fff;
          color: #444;
        }

        .category-delete-btn {
          border: 1px solid #ffd0d0;
          background: #fff5f5;
          color: #c90000;
        }

        .category-empty {
          padding: 60px 20px;
          text-align: center;
        }

        .category-empty-icon {
          width: 48px;
          height: 48px;
          margin: 0 auto 12px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #fff1f1;
          color: #c90000;
          font-weight: 800;
        }

        .category-empty h3 {
          margin: 0;
          font-size: 15px;
        }

        .category-empty p {
          margin: 6px 0 0;
          color: #999;
          font-size: 11px;
        }

        @media (max-width: 700px) {
          .category-header {
            align-items: flex-start;
            flex-direction: column;
          }

          .category-form-grid {
            grid-template-columns: 1fr;
          }

          .model-manager {
            grid-column: auto;
          }

          .model-add-row {
            flex-direction: column;
          }

          .category-list-header {
            align-items: flex-start;
            flex-direction: column;
          }

          .category-tools,
          .category-search,
          .category-search input {
            width: 100%;
          }
        }
      `}</style>

      {/* =====================================================
          HEADER
      ===================================================== */}

      <div className="category-header">

        <div>
          <span className="category-eyebrow">
            PRODUCT MASTER
          </span>

          <h2>
            Categories
          </h2>

          <p>
            Manage categories and their model numbers.
          </p>
        </div>

        {isSuperAdmin && <button
          type="button"
          className="category-add-btn"
          onClick={
            handleAddCategory
          }
        >
          + Add Category
        </button>}

      </div>

      {/* =====================================================
          ALERTS
      ===================================================== */}

      {error && (
        <div className="category-alert error">

          <span>
            {error}
          </span>

          <button
            type="button"
            onClick={() =>
              setError("")
            }
          >
            ×
          </button>

        </div>
      )}

      {success && (
        <div className="category-alert success">

          <span>
            {success}
          </span>

          <button
            type="button"
            onClick={() =>
              setSuccess("")
            }
          >
            ×
          </button>

        </div>
      )}

      {/* =====================================================
          FORM
      ===================================================== */}

      {isSuperAdmin && showForm && (
        <form
          className="category-form-card"
          onSubmit={
            handleSubmit
          }
        >

          <div className="category-form-title">

            <h3>
              {editingId
                ? "Edit Category"
                : "Create New Category"}
            </h3>

            <p>
              Add category and all model numbers
              belonging to that category.
            </p>

          </div>

          <div className="category-form-grid">

            {/* CATEGORY NAME */}

            <div className="category-field">

              <label>
                Category Name{" "}
                <span>*</span>
              </label>

              <input
                type="text"
                name="name"
                value={
                  form.name
                }
                onChange={
                  handleChange
                }
                placeholder="Please Fill Name "
              />

            </div>

            {/* DESCRIPTION */}

            <div className="category-field">

              <label>
                Description
              </label>

              <textarea
                name="description"
                value={
                  form.description
                }
                onChange={
                  handleChange
                }
                placeholder="Please Fill Description "
              />

            </div>

            {/* MODEL MANAGER */}

            <div className="category-field model-manager">

              <label>
                Model Numbers
              </label>

              <div className="model-add-row">

                <input
                  type="text"
                  value={
                    modelInput
                  }
                  onChange={(e) =>
                    setModelInput(
                      e.target.value
                    )
                  }
                  onKeyDown={(e) => {
                    if (
                      e.key ===
                      "Enter"
                    ) {
                      e.preventDefault();
                      handleAddModel();
                    }
                  }}
                  placeholder="Example: 1530"
                />

                <button
                  type="button"
                  className="model-add-btn"
                  onClick={
                    handleAddModel
                  }
                >
                  + Add Model
                </button>

              </div>

              {form.models.length >
              0 ? (
                <div className="model-list-editor">

                  {form.models.map(
                    (
                      model,
                      index
                    ) => (
                      <div
                        className="model-editor-item"
                        key={`${model}-${index}`}
                      >

                        <span className="model-editor-number">
                          {model}
                        </span>

                        <button
                          type="button"
                          className="model-editor-edit"
                          title="Edit model"
                          onClick={() =>
                            handleEditModel(
                              index
                            )
                          }
                        >
                          ✎
                        </button>

                        <button
                          type="button"
                          className="model-editor-delete"
                          title="Delete model"
                          onClick={() =>
                            handleRemoveModel(
                              index
                            )
                          }
                        >
                          ×
                        </button>

                      </div>
                    )
                  )}

                </div>
              ) : (
                <div className="model-empty">
                  No model numbers added yet.
                </div>
              )}

            </div>

          </div>

          {/* FORM ACTIONS */}

          <div className="category-form-actions">

            <button
              type="button"
              className="category-cancel-btn"
              onClick={
                resetForm
              }
            >
              Cancel
            </button>

            <button
              type="submit"
              className="category-save-btn"
              disabled={
                saving
              }
            >
              {saving
                ? "Saving..."
                : editingId
                ? "Update Category"
                : "Save Category"}
            </button>

          </div>

        </form>
      )}

      {/* =====================================================
          CATEGORY LIST
      ===================================================== */}

      <div className="category-list-card">

        <div className="category-list-header">

          <div>
            <h3>
              Category List
            </h3>

            <p>
              Categories and their available model numbers
            </p>
          </div>

          <div className="category-tools">

            <div className="category-search">

              <input
                type="text"
                value={
                  search
                }
                onChange={(e) =>
                  setSearch(
                    e.target.value
                  )
                }
                placeholder="Search category or model..."
              />

            </div>

            <div className="category-count">
              {
                filteredCategories.length
              }
            </div>

          </div>

        </div>

        {/* LOADING */}

        {loading ? (
          <div className="category-empty">

            <div className="category-empty-icon">
              ...
            </div>

            <h3>
              Loading Categories...
            </h3>

            <p>
              Please wait.
            </p>

          </div>

        ) : filteredCategories.length ===
          0 ? (
          <div className="category-empty">

            <div className="category-empty-icon">
              C
            </div>

            <h3>
              {search
                ? "No Categories Found"
                : "No Categories Yet"}
            </h3>

            <p>
              {search
                ? "Try another search."
                : "Create your first category."}
            </p>

          </div>

        ) : (
          <div className="category-table-wrapper">

            <table className="category-table">

              <thead>

                <tr>
                  <th>#</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Model Numbers</th>
                  <th>Products</th>
                  {isSuperAdmin && <th>Actions</th>}
                </tr>

              </thead>

              <tbody>

                {filteredCategories.map(
                  (
                    category,
                    index
                  ) => {

                    const models =
                      Array.isArray(
                        category.models
                      )
                        ? category.models
                        : [];

                    return (
                      <tr
                        key={
                          category.id
                        }
                      >

                        <td className="category-index">
                          {String(
                            index + 1
                          ).padStart(
                            2,
                            "0"
                          )}
                        </td>

                        <td>
                          <div className="category-name">
                            {
                              category.name
                            }
                          </div>
                        </td>

                        <td>
                          <div className="category-description">
                            {
                              category.description ||
                              "—"
                            }
                          </div>
                        </td>

                        <td>

                          {models.length >
                          0 ? (
                            <div className="category-model-list">

                              {models.map(
                                (
                                  model,
                                  modelIndex
                                ) => (
                                  <span
                                    className="category-model-badge"
                                    key={`${model}-${modelIndex}`}
                                  >
                                    {model}
                                  </span>
                                )
                              )}

                            </div>
                          ) : (
                            <span className="category-model-empty">
                              No models
                            </span>
                          )}

                        </td>

                        <td>
                          {
                            category
                              ._count
                              ?.products ??
                            0
                          }
                        </td>

                        {isSuperAdmin && <td>

                          <div className="category-actions">

                            <button
                              type="button"
                              className="category-edit-btn"
                              onClick={() =>
                                handleEdit(
                                  category
                                )
                              }
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              className="category-delete-btn"
                              onClick={() =>
                                handleDelete(
                                  category.id
                                )
                              }
                            >
                              Delete
                            </button>

                          </div>

                        </td>}

                      </tr>
                    );
                  }
                )}

              </tbody>

            </table>

          </div>
        )}

      </div>

    </div>
  );
}

export default Category;