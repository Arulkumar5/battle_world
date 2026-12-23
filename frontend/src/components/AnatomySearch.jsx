import React, { useState } from "react";
import { Search, Box, BookOpen } from "lucide-react";
import { anatomyApi } from "../api/anatomyApi.js";

const SYSTEMS = [
  "",
  "Muscular System",
  "Skeletal System",
  "Nervous System",
  "Cardiovascular System",
  "Respiratory System",
  "Digestive System",
  "Urinary System",
  "Endocrine System",
];

const CATEGORIES = ["", "Muscle", "Bone", "Organ", "Nerve", "Vessel"];

export function AnatomySearch({ onSelectStructure }) {
  const [query, setQuery] = useState("biceps brachii");
  const [system, setSystem] = useState("");
  const [category, setCategory] = useState("");
  const [data, setData] = useState(null);
  const [explained, setExplained] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSearch = async (e, overrideQuery) => {
    e?.preventDefault();
    const q = (overrideQuery ?? query).trim();
    if (!q) return;
    setError("");
    setLoading(true);
    setExplained(null);
    try {
      const res = await anatomyApi.search({
        query: q,
        system: system || null,
        category: category || null,
        limit: 6,
      });
      setData(res);
      if (res.viewer_action?.action === "highlight" && onSelectStructure) {
        onSelectStructure(res.viewer_action);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleInspect = async (structureId) => {
    setError("");
    try {
      const exp = await anatomyApi.explain({
        structure_or_query: structureId,
        detail_level: "detailed",
      });
      setExplained(exp);
      if (exp.viewer_action?.action && exp.viewer_action.action !== "none" && onSelectStructure) {
        onSelectStructure(exp.viewer_action);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Search size={18} color="#0f766e" />
            Smart Anatomy Search
          </h2>
          <p className="subtitle">
            Search scientific names, common terms, synonyms, or spelling variations (e.g., collarbone, biseps, thigh bone)
          </p>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <form onSubmit={handleSearch}>
        <div className="form-grid">
          <div className="field" style={{ gridColumn: "span 2" }}>
            <label htmlFor="search-query">Structure Name or Synonym</label>
            <input
              id="search-query"
              className="input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., biceps brachii, collarbone, windpipe, femure..."
            />
          </div>
          <div className="field">
            <label htmlFor="search-system">Body System</label>
            <select id="search-system" className="select" value={system} onChange={(e) => setSystem(e.target.value)}>
              {SYSTEMS.map((s) => (
                <option key={s || "all"} value={s}>
                  {s || "All Systems"}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="search-cat">Category</label>
            <select id="search-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c || "all"} value={c}>
                  {c || "All Categories"}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <button className="btn btn-primary" type="submit" disabled={loading || !query.trim()}>
            <Search size={15} /> {loading ? "Searching..." : "Search Structures"}
          </button>
          {["collarbone", "biseps", "thigh bone", "windpipe", "heart"].map((sample) => (
            <button
              key={sample}
              type="button"
              className="btn btn-outline"
              style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}
              onClick={() => {
                setQuery(sample);
                handleSearch(null, sample);
              }}
            >
              {sample}
            </button>
          ))}
        </div>
      </form>

      {data && data.total_results === 0 && (
        <div className="result-card" style={{ background: "#fff5e5", borderColor: "#f7d59c" }}>
          <strong>No matches found.</strong> {data.suggestion}
        </div>
      )}

      {data?.results?.map((item) => (
        <div key={item.structure_id} className="result-card">
          <div className="result-top">
            <div>
              <h3 style={{ margin: 0, fontSize: "1rem" }}>
                {item.name}{" "}
                <span style={{ fontWeight: 400, color: "#5a6b80", fontStyle: "italic", fontSize: "0.86rem" }}>
                  ({item.scientific_name})
                </span>
              </h3>
              <div className="chips-row" style={{ marginTop: "0.35rem" }}>
                <span className="badge badge-teal">{item.category}</span>
                <span className="badge badge-blue">{item.system}</span>
                <span className="badge" style={{ background: "#f0f5f9", color: "#475569" }}>
                  Score: {(item.match_score * 100).toFixed(0)}% · {item.match_reason}
                </span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn-chip"
                onClick={() =>
                  onSelectStructure &&
                  onSelectStructure({
                    action: "highlight",
                    structure_id: item.structure_id,
                    name: item.name,
                    category: item.category,
                    system: item.system,
                    mesh_key: item.mesh_key,
                    related_ids: item.related_structures.map((r) => r.structure_id),
                  })
                }
              >
                <Box size={12} /> {item.structure_id}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: "0.28rem 0.65rem", fontSize: "0.76rem" }}
                onClick={() => handleInspect(item.structure_id)}
              >
                <BookOpen size={12} /> Full Details
              </button>
            </div>
          </div>

          <p style={{ margin: "0.6rem 0 0", fontSize: "0.86rem" }}>{item.summary}</p>
          <div style={{ fontSize: "0.78rem", color: "#5a6b80", marginTop: "0.4rem" }}>
            <strong>Region:</strong> {item.region}
            {item.common_names?.length > 0 && ` · Also known as: ${item.common_names.join(", ")}`}
          </div>

          {item.related_structures?.length > 0 && (
            <div className="chips-row">
              <span style={{ fontSize: "0.75rem", color: "#5a6b80", alignSelf: "center" }}>Related:</span>
              {item.related_structures.map((rel) => (
                <button
                  key={rel.structure_id}
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: "0.2rem 0.55rem", fontSize: "0.74rem" }}
                  onClick={() => handleInspect(rel.structure_id)}
                >
                  {rel.name}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {explained && (
        <div className="result-card" style={{ borderColor: "#0f766e", background: "#f8fdfc" }}>
          <div className="result-top">
            <h3 style={{ margin: 0, fontSize: "1rem", color: "#0f766e" }}>
              Structured Explanation: {explained.name}
            </h3>
            <span className="badge badge-teal">{explained.structure_id}</span>
          </div>
          <p style={{ fontSize: "0.86rem", margin: "0.5rem 0 0" }}>{explained.summary}</p>
          <div className="explain-grid">
            {explained.location && (
              <div className="explain-box">
                <strong>Location</strong>
                {explained.location}
              </div>
            )}
            {explained.origin && (
              <div className="explain-box">
                <strong>Origin</strong>
                {explained.origin}
              </div>
            )}
            {explained.insertion && (
              <div className="explain-box">
                <strong>Insertion</strong>
                {explained.insertion}
              </div>
            )}
            {explained.action && (
              <div className="explain-box">
                <strong>Action / Function</strong>
                {explained.action}
              </div>
            )}
            {explained.innervation && (
              <div className="explain-box">
                <strong>Innervation</strong>
                {explained.innervation}
              </div>
            )}
            {explained.blood_supply && (
              <div className="explain-box">
                <strong>Blood Supply</strong>
                {explained.blood_supply}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
