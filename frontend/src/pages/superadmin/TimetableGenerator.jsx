import { useEffect, useState } from "react";
import {
  WandSparkles,
  X,
  Clock,
  CalendarDays,
  Coffee,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

import api from "../../services/api";


const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const INITIAL_CONFIG = {
  academicYearId: "",
  semesterId: "",
  workingDays: [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ],
  collegeStartTime: "09:00",
  collegeEndTime: "16:00",
  periodMinutes: 60,
  breaks: [
    {
      name: "Lunch Break",
      startTime: "13:00",
      endTime: "14:00",
    },
  ],
};

function getResponseData(response) {
  const body = response?.data || {};

  if (Array.isArray(body)) return body;

  return body.data || body.items || body.academicYears || body.semesters || [];
}

function TimetableGenerator({ onGenerated }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [academicYears, setAcademicYears] = useState([]);
  const [semesters, setSemesters] = useState([]);

  const [config, setConfig] = useState(INITIAL_CONFIG);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [generationResult, setGenerationResult] = useState(null);

  useEffect(() => {
    if (open) {
      loadOptions();
    }
  }, [open]);

  // ==========================================
  // LOAD ACADEMIC OPTIONS
  // ==========================================

  const loadOptions = async () => {
    try {
      setLoadingOptions(true);
      setError("");

      const [yearsResponse, semestersResponse] = await Promise.all([
        api.get("/superadmin/academic-years"),
        api.get("/superadmin/semesters"),
      ]);

      if (yearsResponse.data?.success === false) {
        throw new Error(
          yearsResponse.data.message || "Unable to load academic years.",
        );
      }

      if (semestersResponse.data?.success === false) {
        throw new Error(
          semestersResponse.data.message || "Unable to load semesters.",
        );
      }

      setAcademicYears(getResponseData(yearsResponse));
      setSemesters(getResponseData(semestersResponse));
    } catch (err) {
      console.error("ACADEMIC OPTIONS ERROR:", err);

      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          err.message ||
          "Unable to load academic information.",
      );
    } finally {
      setLoadingOptions(false);
    }
  };

  // ==========================================
  // INPUT HANDLING
  // ==========================================

  const updateConfig = (name, value) => {
    setConfig((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const toggleDay = (day) => {
    setConfig((previous) => {
      const exists = previous.workingDays.includes(day);

      return {
        ...previous,
        workingDays: exists
          ? previous.workingDays.filter((item) => item !== day)
          : [...previous.workingDays, day],
      };
    });
  };

  // ==========================================
  // BREAK HANDLING
  // ==========================================

  const addBreak = () => {
    setConfig((previous) => ({
      ...previous,
      breaks: [
        ...previous.breaks,
        {
          name: "Short Break",
          startTime: "11:00",
          endTime: "11:15",
        },
      ],
    }));
  };

  const updateBreak = (index, field, value) => {
    setConfig((previous) => ({
      ...previous,
      breaks: previous.breaks.map((item, i) =>
        i === index
          ? {
              ...item,
              [field]: value,
            }
          : item,
      ),
    }));
  };

  const removeBreak = (index) => {
    setConfig((previous) => ({
      ...previous,
      breaks: previous.breaks.filter((_, i) => i !== index),
    }));
  };

  // ==========================================
  // VALIDATION
  // ==========================================

  const validateConfig = () => {
    if (!config.academicYearId) {
      return "Please select an academic year.";
    }

    if (!config.semesterId) {
      return "Please select a semester.";
    }

    if (config.workingDays.length === 0) {
      return "Select at least one working day.";
    }

    if (!config.collegeStartTime || !config.collegeEndTime) {
      return "College opening and closing times are required.";
    }

    if (config.collegeStartTime >= config.collegeEndTime) {
      return "College closing time must be later than opening time.";
    }

    for (const item of config.breaks) {
      if (!item.name.trim()) {
        return "Every break must have a name.";
      }

      if (!item.startTime || !item.endTime) {
        return "Enter both start and end times for every break.";
      }

      if (item.startTime >= item.endTime) {
        return `${item.name}: end time must be later than start time.`;
      }

      if (
        item.startTime < config.collegeStartTime ||
        item.endTime > config.collegeEndTime
      ) {
        return `${item.name} must be within college working hours.`;
      }
    }

    return "";
  };

  // ==========================================
  // GENERATE TIMETABLE
  // ==========================================

  const generateTimetable = async () => {
    setError("");
    setSuccess("");
    setGenerationResult(null);

    const validationError = validateConfig();

    if (validationError) {
      setError(validationError);
      return;
    }

    const payload = {
      academicYearId: config.academicYearId,
      semesterId: config.semesterId,
      workingDays: config.workingDays,
      collegeStartTime: config.collegeStartTime,
      collegeEndTime: config.collegeEndTime,
      periodMinutes: 60,
      breaks: config.breaks,
    };

    try {
      setLoading(true);

      console.log("TIMETABLE GENERATION REQUEST:", payload);

      const response = await api.post(
        "/superadmin/timetable/generate",
        payload,
      );

      console.log("TIMETABLE GENERATION RESPONSE:", response.data);

      const result = response.data || {};

      if (result.success === false) {
        throw new Error(
          result.message ||
            result.error ||
            "The backend rejected the timetable generation request.",
        );
      }

      const generatedEntries = Array.isArray(result.data)
        ? result.data
        : Array.isArray(result.timetable)
          ? result.timetable
          : [];

      if (generatedEntries.length === 0) {
        throw new Error(
          "Generation completed, but no timetable entries were returned.",
        );
      }

      setGenerationResult({
        ...result,
        data: generatedEntries,
      });

      if (typeof onGenerated === "function") {
        await onGenerated({
          ...result,
          data: generatedEntries,
        });
      }

      setSuccess("Timetable preview generated successfully.");

      // Close generator so the preview is visible on the main page.
      setOpen(false);
    } catch (err) {
      console.error("TIMETABLE GENERATION FAILED:", {
        status: err.response?.status,
        response: err.response?.data,
        message: err.message,
      });

      const responseData = err.response?.data;

      let message =
        responseData?.message ||
        responseData?.error ||
        responseData?.details ||
        err.message ||
        "Unknown timetable generation error.";

      if (err.response?.status === 404) {
        message =
          "Generation API not found. Check that POST /superadmin/timetable/generate is registered in Flask.";
      } else if (err.response?.status === 401) {
        message = "Your session has expired. Please log in again.";
      } else if (err.response?.status === 403) {
        message = "You do not have permission to generate timetables.";
      } else if (err.response?.status === 400) {
        message = responseData?.message || "Invalid generation configuration.";
      } else if (err.response?.status >= 500) {
        message =
          responseData?.message ||
          responseData?.error ||
          "The Flask backend encountered an internal error. Check the backend terminal.";
      }

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // CLOSE
  // ==========================================

  const closeModal = () => {
    if (loading) return;

    setOpen(false);
    setError("");
    setSuccess("");
    setGenerationResult(null);
  };

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <>
      <button
        type="button"
        className="att-btn att-btn-secondary timetable-generate-trigger"
        onClick={() => setOpen(true)}
      >
        <WandSparkles size={17} />
        Generate Timetable
      </button>

      {open && (
        <div className="timetable-generator-overlay" onClick={closeModal}>
          <div
            className="timetable-generator-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="timetable-generator-header">
              <div className="timetable-generator-heading">
                <div className="timetable-generator-heading-icon">
                  <WandSparkles size={22} />
                </div>

                <div>
                  <h2>Automatic Timetable Generator</h2>
                  <p>
                    Configure academic and working hours to generate a
                    timetable.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="timetable-generator-close"
                onClick={closeModal}
                disabled={loading}
              >
                <X size={20} />
              </button>
            </div>

            <div className="timetable-generator-body">
              {error && (
                <div className="timetable-generator-error">
                  <AlertCircle size={19} />
                  <div>
                    <strong>Generation failed</strong>
                    <p>{error}</p>
                  </div>
                </div>
              )}

              {success && (
                <div className="timetable-generator-success">
                  <CheckCircle2 size={19} />
                  <div>
                    <strong>Success</strong>
                    <p>{success}</p>
                  </div>
                </div>
              )}

              {loadingOptions ? (
                <div className="timetable-generator-loading">
                  <RefreshCw size={22} className="timetable-spin" />
                  <p>Loading academic information...</p>
                </div>
              ) : (
                <>
                  {/* ACADEMIC CONFIGURATION */}

                  <section className="timetable-generator-section">
                    <div className="timetable-generator-section-heading">
                      <CalendarDays size={18} />
                      <div>
                        <h3>Academic Configuration</h3>
                        <p>Select the academic year and semester.</p>
                      </div>
                    </div>

                    <div className="timetable-generator-grid">
                      <div className="att-form-group">
                        <label className="att-label">
                          Academic Year <span>*</span>
                        </label>

                        <select
                          className="att-input"
                          value={config.academicYearId}
                          onChange={(e) =>
                            updateConfig("academicYearId", e.target.value)
                          }
                        >
                          <option value="">Select Academic Year</option>

                          {academicYears.map((year) => (
                            <option
                              key={year.academicYearId || year.id}
                              value={year.academicYearId || year.id}
                            >
                              {year.name ||
                                year.year ||
                                year.academicYear ||
                                year.academicYearId}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="att-form-group">
                        <label className="att-label">
                          Semester <span>*</span>
                        </label>

                        <select
                          className="att-input"
                          value={config.semesterId}
                          onChange={(e) =>
                            updateConfig("semesterId", e.target.value)
                          }
                        >
                          <option value="">Select Semester</option>

                          {semesters.map((semester) => (
                            <option
                              key={semester.semesterId || semester.id}
                              value={semester.semesterId || semester.id}
                            >
                              {semester.name ||
                                semester.semesterNumber ||
                                semester.semester ||
                                semester.semesterId}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </section>

                  {/* WORKING DAYS */}

                  <section className="timetable-generator-section">
                    <div className="timetable-generator-section-heading">
                      <CalendarDays size={18} />
                      <div>
                        <h3>Working Days</h3>
                        <p>Select the days on which classes are held.</p>
                      </div>
                    </div>

                    <div className="timetable-generator-days">
                      {DAYS.map((day) => {
                        const selected = config.workingDays.includes(day);

                        return (
                          <button
                            key={day}
                            type="button"
                            className={
                              selected
                                ? "timetable-generator-day selected"
                                : "timetable-generator-day"
                            }
                            onClick={() => toggleDay(day)}
                          >
                            {selected && <CheckCircle2 size={14} />}
                            {day.slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* WORKING HOURS */}

                  <section className="timetable-generator-section">
                    <div className="timetable-generator-section-heading">
                      <Clock size={18} />
                      <div>
                        <h3>College Working Hours</h3>
                        <p>
                          Theory periods are fixed at 60 minutes. Practical
                          sessions require two continuous hours.
                        </p>
                      </div>
                    </div>

                    <div className="timetable-generator-grid">
                      <div className="att-form-group">
                        <label className="att-label">
                          College Opening Time
                        </label>

                        <input
                          type="time"
                          className="att-input"
                          value={config.collegeStartTime}
                          onChange={(e) =>
                            updateConfig("collegeStartTime", e.target.value)
                          }
                        />
                      </div>

                      <div className="att-form-group">
                        <label className="att-label">
                          College Closing Time
                        </label>

                        <input
                          type="time"
                          className="att-input"
                          value={config.collegeEndTime}
                          onChange={(e) =>
                            updateConfig("collegeEndTime", e.target.value)
                          }
                        />
                      </div>
                    </div>

                    <div className="timetable-generator-duration-info">
                      <div>
                        <Clock size={16} />
                        <span>Theory: 1 hour</span>
                      </div>

                      <div>
                        <Clock size={16} />
                        <span>Practical: 2 continuous hours</span>
                      </div>
                    </div>
                  </section>

                  {/* BREAKS */}

                  <section className="timetable-generator-section">
                    <div className="timetable-generator-section-heading">
                      <Coffee size={18} />
                      <div>
                        <h3>Break Configuration</h3>
                        <p>Break times are excluded from class scheduling.</p>
                      </div>
                    </div>

                    <div className="timetable-generator-breaks">
                      {config.breaks.map((item, index) => (
                        <div className="timetable-generator-break" key={index}>
                          <div className="att-form-group">
                            <label className="att-label">Break Name</label>

                            <input
                              className="att-input"
                              value={item.name}
                              onChange={(e) =>
                                updateBreak(index, "name", e.target.value)
                              }
                            />
                          </div>

                          <div className="att-form-group">
                            <label className="att-label">Start</label>

                            <input
                              type="time"
                              className="att-input"
                              value={item.startTime}
                              onChange={(e) =>
                                updateBreak(index, "startTime", e.target.value)
                              }
                            />
                          </div>

                          <div className="att-form-group">
                            <label className="att-label">End</label>

                            <input
                              type="time"
                              className="att-input"
                              value={item.endTime}
                              onChange={(e) =>
                                updateBreak(index, "endTime", e.target.value)
                              }
                            />
                          </div>

                          <button
                            type="button"
                            className="timetable-generator-remove-break"
                            onClick={() => removeBreak(index)}
                            title="Remove break"
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        className="timetable-generator-add-break"
                        onClick={addBreak}
                      >
                        <Plus size={16} />
                        Add Break
                      </button>
                    </div>
                  </section>

                  {/* RESULT */}

                  {generationResult && (
                    <section className="timetable-generator-result">
                      <CheckCircle2 size={19} />

                      <div>
                        <strong>Generation result</strong>

                        <p>
                          {generationResult.count ??
                            generationResult.generatedCount ??
                            generationResult.data?.length ??
                            generationResult.timetable?.length ??
                            "Completed"}{" "}
                          timetable entries returned by the backend.
                        </p>
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>

            <div className="timetable-generator-footer">
              <button
                type="button"
                className="att-btn att-btn-secondary"
                onClick={closeModal}
                disabled={loading}
              >
                Cancel
              </button>

              <button
                type="button"
                className="att-btn att-btn-primary"
                onClick={generateTimetable}
                disabled={loading || loadingOptions}
              >
                {loading ? (
                  <>
                    <RefreshCw size={16} className="timetable-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <WandSparkles size={17} />
                    Generate Timetable
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default TimetableGenerator;
