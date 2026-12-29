import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen, GraduationCap, CheckCircle2, Search, RefreshCw, Send,
  Loader2, AlertCircle, X, Lock, Calendar, BookMarked, ArrowRight,
  ShieldCheck,
} from "lucide-react";



const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

const getSubjectId = (subject) => subject?.subjectId ?? subject?.subject_id ?? subject?.id ?? subject?._id;
const getSubjectName = (subject) => subject?.subjectName || subject?.name || subject?.title || "Unnamed Subject";
const getSubjectCode = (subject) => subject?.subjectCode || subject?.code || "N/A";
const getCredits = (subject) => Number(subject?.credits ?? subject?.credit ?? 0);
const getAcademicType = (subject) => {
  const value =
    subject?.subjectAcademicType ??
    subject?.subject_academic_type ??
    subject?.academicType ??
    subject?.academic_type ??
    subject?.subjectType ??
    subject?.subject_type ??
    subject?.type ??
    "";

  const normalized = String(value).trim().toLowerCase();
  return ["theory", "practical"].includes(normalized) ? normalized : "—";
};

export default function SubjectRegistration() {
  const [config, setConfig] = useState(null);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [registeredSubjects, setRegisteredSubjects] = useState([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
  const [activeTab, setActiveTab] = useState("registration");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const apiRequest = useCallback(async (endpoint, options = {}) => {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Your session has expired. Please log in again.");
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      throw new Error(data.message || data.error || `Request failed (${response.status})`);
    }
    return data;
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [configData, registeredData] = await Promise.all([
        apiRequest("/subject-registration/student/config"),
        apiRequest("/subject-registration/my-subjects"),
      ]);
      const registrationConfig = { ...(configData.config || {}) };
      registrationConfig.registrationOpenNow = configData.registrationOpenNow === true;
      registrationConfig.registrationMessage = configData.registrationMessage || "";
      setConfig(registrationConfig);

      const rawAvailable = configData.availableSubjects || configData.subjects || [];
      const unique = new Map();
      (Array.isArray(rawAvailable) ? rawAvailable : []).forEach((subject) => {
        const id = getSubjectId(subject);
        if (id !== undefined && id !== null) unique.set(String(id), subject);
      });
      setAvailableSubjects(Array.from(unique.values()));

      const rawRegistered = registeredData.subjects || registeredData.registrations || registeredData.data || [];
      const registered = Array.isArray(rawRegistered) ? rawRegistered : [];
      setRegisteredSubjects(registered);
      const registeredIds = new Set(registered.map((subject) => String(getSubjectId(subject))));
      setSelectedSubjectIds((previous) => previous.filter((id) => !registeredIds.has(String(id))));
    } catch (err) {
      console.error("Subject Registration Error:", err);
      setError(err.message || "Unable to load subject registration information.");
      setAvailableSubjects([]);
      setRegisteredSubjects([]);
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => { loadData(); }, [loadData]);

  const registrationOpen = config?.registrationOpenNow === true || config?.registrationOpen === true;
  const registrationLocked = config?.locked === true || config?.isLocked === true;
  const registrationAvailable = registrationOpen && !registrationLocked;

  const registeredIds = useMemo(() => new Set(
    registeredSubjects.map((subject) => String(getSubjectId(subject)))
  ), [registeredSubjects]);

  const selectableSubjects = useMemo(() => availableSubjects.filter((subject) =>
    !registeredIds.has(String(getSubjectId(subject)))
  ), [availableSubjects, registeredIds]);

  const selectedSubjects = useMemo(() => selectableSubjects.filter((subject) =>
    selectedSubjectIds.includes(String(getSubjectId(subject)))
  ), [selectableSubjects, selectedSubjectIds]);

  const selectedCredits = selectedSubjects.reduce((sum, subject) => sum + getCredits(subject), 0);
  const selectionProgress = selectableSubjects.length
    ? Math.min(100, Math.round((selectedSubjectIds.length / selectableSubjects.length) * 100))
    : 0;

  const filteredSubjects = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return selectableSubjects;
    return selectableSubjects.filter((subject) =>
      getSubjectName(subject).toLowerCase().includes(query) ||
      getSubjectCode(subject).toLowerCase().includes(query) ||
      getAcademicType(subject).toLowerCase().includes(query)
    );
  }, [selectableSubjects, search]);

  const toggleSubject = (subject) => {
    const subjectId = getSubjectId(subject);
    if (subjectId === undefined || subjectId === null) return;
    const id = String(subjectId);
    setError("");
    setMessage("");
    setSelectedSubjectIds((previous) => previous.includes(id)
      ? previous.filter((item) => item !== id)
      : [...previous, id]
    );
  };

  const submitRegistration = async () => {
    setError("");
    setMessage("");
    if (!registrationAvailable) {
      setError(registrationLocked ? "Registration is locked by the administrator." : "Subject registration is currently closed.");
      return;
    }
    if (!selectedSubjectIds.length) {
      setError("Please select at least one subject.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await apiRequest("/subject-registration/student/submit", {
        method: "POST",
        body: JSON.stringify({ subjectIds: selectedSubjectIds }),
      });
      setMessage(response.message || "Your subject registration was submitted successfully.");
      setSelectedSubjectIds([]);
      await loadData();
      setActiveTab("registered");
    } catch (err) {
      console.error("Registration Submission Error:", err);
      setError(err.message || "Unable to submit your subject registration.");
    } finally {
      setSubmitting(false);
    }
  };

  const registrationStatus = registrationLocked
    ? { label: "Registration Locked", description: "Your registration has been locked by the administrator.", className: "locked" }
    : registrationAvailable
      ? { label: "Registration Open", description: "Select and submit the subjects allocated by your administrator.", className: "open" }
      : { label: "Registration Closed", description: "Subject registration is not currently available.", className: "closed" };

  const SubjectCard = ({ subject, selected = false, alreadyRegistered = false }) => (
    <div className={`sr-subject-card ${selected ? "selected" : ""}`}>
      <div className="sr-card-top">
        <span className="sr-subject-code">{getSubjectCode(subject)}</span>
        {selected && <CheckCircle2 size={20} className="sr-selected-icon" />}
      </div>
      <h3>{getSubjectName(subject)}</h3>
      <div className="sr-subject-details">
        <span><BookMarked size={14} />{getCredits(subject)} Credits</span>
        {subject.semesterName && <span><Calendar size={14} />{subject.semesterName}</span>}
        <span>{getAcademicType(subject)}</span>
      </div>
      <button
        className={`sr-select-button ${alreadyRegistered ? "registered" : selected ? "selected" : ""}`}
        onClick={() => !alreadyRegistered && toggleSubject(subject)}
        disabled={alreadyRegistered || !registrationAvailable}
      >
        {alreadyRegistered ? <><CheckCircle2 size={16} />Already Registered</> : selected ? <>Remove Selection<X size={16} /></> : <>Select Subject<BookMarked size={16} /></>}
      </button>
    </div>
  );

  return (
    <div className="subject-registration-page">
      <div className="sr-header">
        <div className="sr-title-row">
          <div className="sr-title-icon"><BookOpen size={25} /></div>
          <div><div className="sr-eyebrow">ACADEMIC MANAGEMENT</div><h1>Subject Registration</h1><p>Choose your subjects and plan your academic journey.</p></div>
        </div>
        <button className="sr-refresh-button" onClick={loadData} disabled={loading}><RefreshCw size={16} className={loading ? "sr-spin" : ""} />Refresh</button>
      </div>

      <div className="sr-summary-grid">
        <div className="sr-summary-card"><div className="sr-summary-icon blue"><BookOpen size={21} /></div><div><span>Available Subjects</span><h2>{availableSubjects.length}</h2></div></div>
        <div className="sr-summary-card"><div className="sr-summary-icon purple"><GraduationCap size={21} /></div><div><span>Selected Subjects</span><h2>{selectedSubjectIds.length}</h2></div></div>
        <div className="sr-summary-card"><div className="sr-summary-icon green"><CheckCircle2 size={21} /></div><div><span>Registered Subjects</span><h2>{registeredSubjects.length}</h2></div></div>
        <div className="sr-summary-card"><div className="sr-summary-icon orange"><BookMarked size={21} /></div><div><span>Selected Credits</span><h2>{selectedCredits}</h2></div></div>
      </div>

      {!loading && <div className={`sr-registration-banner ${registrationStatus.className}`}>
        <div className="sr-registration-banner-icon">{registrationAvailable ? <ShieldCheck size={23} /> : <Lock size={23} />}</div>
        <div className="sr-status-content"><strong>{registrationStatus.label}</strong><p>{config?.registrationMessage || registrationStatus.description}</p>
          {(config?.registrationStartDate || config?.registrationEndDate) && <div className="sr-registration-dates"><Calendar size={15} /><span>{config.registrationStartDate || "Start date unavailable"}</span><span>—</span><span>{config.registrationEndDate || "End date unavailable"}</span></div>}
        </div>
      </div>}

      {message && <div className="sr-alert success"><CheckCircle2 size={18} /><span>{message}</span><button onClick={() => setMessage("")}><X size={16} /></button></div>}
      {error && <div className="sr-alert error"><AlertCircle size={18} /><span>{error}</span><button onClick={() => setError("")}><X size={16} /></button></div>}

      <div className="sr-tabs-container"><div className="sr-tabs">
        <button className={`sr-tab ${activeTab === "registration" ? "active" : ""}`} onClick={() => setActiveTab("registration")}><BookOpen size={17} />Course Registration</button>
        <button className={`sr-tab ${activeTab === "registered" ? "active" : ""}`} onClick={() => setActiveTab("registered")}><GraduationCap size={17} />My Registered Subjects</button>
      </div></div>

      <div className="sr-content">
        {loading ? <div className="sr-loading"><Loader2 size={28} className="sr-spin" /><p>Loading subject registration...</p></div> : <>
          {activeTab === "registration" && <div className="sr-registration-layout" style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: "24px" }}>
            <main className="sr-subject-main">
              <section className="sr-section">
                <div className="sr-section-header"><div><div className="sr-section-label">AVAILABLE FOR REGISTRATION</div><h2>Available Subjects</h2><p>Choose from the subjects allocated by your administrator.</p></div><div className="sr-section-count">{selectableSubjects.length} Subjects</div></div>
                <div className="sr-search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search subject name or code..." /></div>
                {filteredSubjects.length === 0 ? <div className="sr-empty"><BookOpen size={35} /><h3>{search ? "No matching subjects" : "No subjects available"}</h3><p>{search ? "Try another search term." : "Subjects allocated by your administrator will appear here."}</p></div> : <div className="sr-subject-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", width: "100%" }}>{filteredSubjects.map((subject) => <SubjectCard key={getSubjectId(subject)} subject={subject} selected={selectedSubjectIds.includes(String(getSubjectId(subject)))} />)}</div>}
              </section>
              {registeredSubjects.length > 0 && <section className="sr-section"><div className="sr-section-header"><div><div className="sr-section-label">ALREADY COMPLETED</div><h2>Registered Subjects</h2><p>These subjects are already part of your academic record.</p></div><div className="sr-section-count">{registeredSubjects.length} Subjects</div></div><div className="sr-subject-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", width: "100%" }}>{registeredSubjects.map((subject, index) => <SubjectCard key={getSubjectId(subject) || subject.registrationId || index} subject={subject} alreadyRegistered />)}</div></section>}
              <div className="sr-submit-row"><button className="sr-submit-button" onClick={submitRegistration} disabled={submitting || !registrationAvailable || selectedSubjectIds.length === 0}>{submitting ? <><Loader2 size={17} className="sr-spin" />Submitting...</> : <>Submit Registration<ArrowRight size={17} /></>}</button></div>
            </main>

            <aside className="sr-summary-panel" style={{ width: "100%", maxWidth: "none", boxSizing: "border-box" }}>
              <div className="sr-summary-panel-header"><div className="sr-summary-panel-icon"><BookMarked size={20} /></div><div><h3>Selection Summary</h3><p>Your current subject selection</p></div></div>
              <div className="sr-summary-panel-count"><div><span>Selected Subjects</span><strong>{selectedSubjectIds.length}</strong></div><div className="sr-summary-panel-circle">{selectionProgress}%</div></div>
              <div className="sr-summary-panel-progress"><div><span style={{ width: `${selectionProgress}%` }} /></div></div>
              <div className="sr-summary-panel-credits total"><span>Selected Credits</span><strong>{selectedCredits}</strong></div>
              <div className="sr-selected-list-header"><strong>Selected Subjects</strong></div>
              {selectedSubjects.length === 0 ? <div className="sr-selected-empty"><BookOpen size={23} /><p>Select subjects to see them here.</p></div> : <div className="sr-selected-list">{selectedSubjects.map((subject) => <div key={getSubjectId(subject)} className="sr-selected-item"><div className="sr-selected-item-icon"><CheckCircle2 size={16} /></div><div className="sr-selected-item-info"><strong>{getSubjectName(subject)}</strong><span>{getSubjectCode(subject)} · {getCredits(subject)} Credits</span></div><button onClick={() => toggleSubject(subject)} title="Remove subject"><X size={15} /></button></div>)}</div>}
              <div className="sr-summary-requirement">{selectedSubjectIds.length ? <><CheckCircle2 size={16} /><span>{selectedSubjectIds.length} subject(s) selected.</span></> : <><BookOpen size={16} /><span>Select subjects to continue.</span></>}</div>
              <button className="sr-summary-submit" onClick={submitRegistration} disabled={submitting || !registrationAvailable || selectedSubjectIds.length === 0}>{submitting ? <><Loader2 size={17} className="sr-spin" />Submitting</> : <>Submit Registration<Send size={17} /></>}</button>
              <div className="sr-summary-secure"><ShieldCheck size={15} />Secure Academic Registration</div>
            </aside>
          </div>}

          {activeTab === "registered" && <div className="sr-registered-page">
            <div className="sr-section-header"><div><div className="sr-section-label">ACADEMIC RECORD</div><h2>My Registered Subjects</h2><p>Your subjects registered under your academic profile.</p></div><div className="sr-section-count">{registeredSubjects.length} Subjects</div></div>
            {registeredSubjects.length === 0 ? <div className="sr-empty"><GraduationCap size={35} /><h3>No registered subjects</h3><p>Your registered subjects will appear here after registration.</p><button className="sr-empty-action" onClick={() => setActiveTab("registration")}>Explore Subjects<ArrowRight size={16} /></button></div> : <div className="sr-registered-grid">{registeredSubjects.map((subject, index) => {
              const status = String(subject?.registrationStatus || subject?.status || "registered").toLowerCase().replaceAll("_", " ");
              return <div key={getSubjectId(subject) || subject.registrationId || index} className="sr-registered-card"><div className="sr-registered-icon"><BookOpen size={21} /></div><div className="sr-registered-info"><h3>{getSubjectName(subject)}</h3><p>{getSubjectCode(subject)}</p><div className="sr-subject-details"><span>{getCredits(subject)} Credits</span><span>{getAcademicType(subject)}</span></div></div><span className="sr-status approved"><CheckCircle2 size={14} />{status}</span></div>;
            })}</div>}
          </div>}
        </>}
      </div>
    </div>
  );
}
