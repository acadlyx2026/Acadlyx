import { useEffect, useMemo, useState } from "react";
import { BookOpen, Plus, Pencil, Trash2, Search, RefreshCw, X, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import api from "../../services/api";

const emptyForm = { name: "", durationYears: 4 };

export default function Courses() {
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyForm });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true); setError("");
    try {
      const cr = await api.get("/superadmin/courses");
      setCourses(Array.isArray(cr.data?.data) ? cr.data.data : []);
    } catch (e) { setError(e.response?.data?.message || "Unable to load courses."); }
    finally { setLoading(false); }
  }

  const filtered = useMemo(() => courses.filter(c => {
    const q = search.trim().toLowerCase();
    return (!q || String(c.name || "").toLowerCase().includes(q))
      && (!statusFilter || c.status === statusFilter);
  }), [courses, search, statusFilter]);

  function openCreate() { setEditingId(null); setForm({ ...emptyForm }); setError(""); setShowModal(true); }
  function openEdit(c) {
    setEditingId(c.courseId || c.id);
    setForm({ name: c.name || "", durationYears: c.durationYears ?? 4 });
    setError(""); setShowModal(true);
  }

  async function submit(e) {
    e.preventDefault(); setError(""); setSuccess("");
    const payload = { name: form.name.trim(), durationYears: Number(form.durationYears) };
    if (!payload.name) return setError("Course name is required.");
    if (!Number.isInteger(payload.durationYears) || payload.durationYears < 1 || payload.durationYears > 10) return setError("Duration must be between 1 and 10 years.");
    setSaving(true);
    try {
      if (editingId) await api.put(`/superadmin/courses/${editingId}`, payload);
      else await api.post("/superadmin/courses", payload);
      setSuccess(editingId ? "Course updated successfully." : "Course created successfully.");
      setShowModal(false); await loadData();
    } catch (err) { setError(err.response?.data?.message || "Unable to save course."); }
    finally { setSaving(false); }
  }

  async function changeStatus(c) {
    const id = c.courseId || c.id, status = c.status === "active" ? "inactive" : "active";
    if (!confirm(`Change course status to ${status}?`)) return;
    try { await api.patch(`/superadmin/courses/${id}/status`, { status }); setSuccess("Course status updated."); await loadData(); }
    catch (e) { setError(e.response?.data?.message || "Unable to update status."); }
  }

  async function removeCourse(c) {
    const id = c.courseId || c.id;
    if (!confirm(`Delete ${c.name}? Courses in use cannot be deleted.`)) return;
    try { await api.delete(`/superadmin/courses/${id}`); setSuccess("Course deleted."); await loadData(); }
    catch (e) { setError(e.response?.data?.message || "Unable to delete course."); }
  }

  return <div style={{ padding: 24, maxWidth: 1400, margin: "0 auto" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
      <div><div style={{ color: "#8b1538", fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>ACADEMIC MANAGEMENT</div><h1 style={{ margin: "5px 0", fontSize: 28 }}>Course Management</h1><p style={{ margin: 0, color: "#777" }}>Create and manage academic courses and their duration.</p></div>
      <div style={{ display: "flex", gap: 10 }}><button className="att-btn att-btn-secondary" onClick={loadData}><RefreshCw size={16}/> Refresh</button><button className="att-btn att-btn-primary" onClick={openCreate}><Plus size={17}/> Add Course</button></div>
    </header>
    {error && <div className="att-alert att-alert-error" style={{ marginBottom: 14 }}><AlertCircle size={17}/>{error}</div>}
    {success && <div className="att-alert att-alert-success" style={{ marginBottom: 14 }}><CheckCircle2 size={17}/>{success}</div>}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 14, marginBottom: 20 }}>
      {[["Total Courses", courses.length, BookOpen], ["Active Courses", courses.filter(c=>c.status==="active").length, CheckCircle2]].map(([label,value,Icon])=><div key={label} style={{ border:"1px solid #eadde3", borderRadius:14, padding:18, background:"#fff", display:"flex", alignItems:"center", gap:14 }}><div style={{ background:"#fbedf1", color:"#8b1538", borderRadius:12, padding:12 }}><Icon size={22}/></div><div><div style={{color:"#777",fontSize:13}}>{label}</div><strong style={{fontSize:24}}>{value}</strong></div></div>)}
    </div>
    <section style={{ border:"1px solid #eadde3", borderRadius:14, background:"#fff", overflow:"hidden" }}>
      <div style={{ padding:16, display:"flex", gap:12, flexWrap:"wrap", borderBottom:"1px solid #eee" }}>
        <div style={{ position:"relative", flex:"1 1 240px" }}><Search size={17} style={{position:"absolute",left:12,top:13,color:"#888"}}/><input className="att-input" style={{paddingLeft:38}} placeholder="Search course name..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <select className="att-input" style={{maxWidth:170}} value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All Status</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
      </div>
      {loading ? <p style={{padding:36,textAlign:"center"}}>Loading courses...</p> : <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:620}}>
        <thead style={{background:"#fbedf1",color:"#5e1730"}}><tr>{["Course Name","Duration","Status","Actions"].map(x=><th key={x} style={{padding:14,textAlign:"left",fontSize:13}}>{x}</th>)}</tr></thead>
        <tbody>{filtered.map(c=><tr key={c.courseId||c.id} style={{borderTop:"1px solid #eee"}}>
          <td style={{padding:14,fontWeight:700}}>{c.name}</td><td style={{padding:14}}><span style={{display:"inline-flex",gap:6,alignItems:"center"}}><Clock size={15}/>{c.durationYears || "—"} years</span></td>
          <td style={{padding:14}}><button type="button" onClick={()=>changeStatus(c)} style={{border:0,borderRadius:20,padding:"6px 12px",cursor:"pointer",color:c.status==="active"?"#087443":"#a33",background:c.status==="active"?"#e5f7ed":"#fdecec"}}>{c.status}</button></td>
          <td style={{padding:14}}><div style={{display:"flex",gap:8}}><button className="att-btn att-btn-secondary" onClick={()=>openEdit(c)}><Pencil size={15}/> Edit</button><button className="att-btn att-btn-danger" onClick={()=>removeCourse(c)}><Trash2 size={15}/> Delete</button></div></td>
        </tr>)}{!filtered.length&&<tr><td colSpan="4" style={{padding:32,textAlign:"center",color:"#777"}}>No courses found. Add a course to get started.</td></tr>}</tbody>
      </table></div>}
    </section>
    {showModal&&<div onMouseDown={e=>{if(e.target===e.currentTarget)setShowModal(false)}} style={{position:"fixed",inset:0,background:"rgba(25,10,18,.45)",zIndex:1000,display:"grid",placeItems:"center",padding:16}}>
      <div role="dialog" aria-modal="true" style={{width:"min(560px,100%)",background:"#fff",borderRadius:16,overflow:"hidden"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:18,background:"#fbedf1",color:"#74152f"}}><div><h2 style={{margin:0}}>{editingId?"Edit Course":"Add New Course"}</h2><small>Enter the course details below.</small></div><button type="button" onClick={()=>setShowModal(false)}><X/></button></div>
        <form onSubmit={submit} style={{padding:20,display:"grid",gap:15}}>
          {error&&<div className="att-alert att-alert-error"><AlertCircle size={17}/>{error}</div>}
          <label className="att-form-group"><span className="att-label">Course Name *</span><input className="att-input" value={form.name} onChange={e=>setForm(p=>({...p,name:e.target.value}))} placeholder="e.g. Bachelor of Technology" required/></label>
          <label className="att-form-group"><span className="att-label">Duration (Years) *</span><input className="att-input" type="number" min="1" max="10" step="1" value={form.durationYears} onChange={e=>setForm(p=>({...p,durationYears:e.target.value}))} required/></label>
          <div style={{display:"flex",justifyContent:"flex-end",gap:10}}><button type="button" className="att-btn att-btn-secondary" onClick={()=>setShowModal(false)}>Cancel</button><button type="submit" className="att-btn att-btn-primary" disabled={saving}>{saving?"Saving...":editingId?"Update Course":"Create Course"}</button></div>
        </form>
      </div>
    </div>}
  </div>;
}
