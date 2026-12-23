/**
 * Anatomy360 Member 4 REST API client.
 * Never stores or sends Gemini API keys — all AI calls go through FastAPI.
 */

const API_BASE = import.meta.env?.VITE_API_BASE_URL || "";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      message = errBody.message || errBody.detail || message;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(message);
  }
  return res.json();
}

export const anatomyApi = {
  health: () => request("/api/health"),

  listStructures: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    return request(`/api/structures${qs ? `?${qs}` : ""}`);
  },

  chat: (payload) =>
    request("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  explain: (payload) =>
    request("/api/ai/explain", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  search: (payload) =>
    request("/api/ai/search", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateQuiz: (payload) =>
    request("/api/ai/generate-quiz", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  evaluateQuiz: (payload) =>
    request("/api/ai/evaluate-quiz", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getProgress: (studentId) =>
    request(`/api/learning/progress?student_id=${encodeURIComponent(studentId)}`),

  getRecommendations: (studentId, includeAiTips = true) =>
    request(
      `/api/learning/recommendations?student_id=${encodeURIComponent(studentId)}&include_ai_tips=${includeAiTips}`
    ),

  saveResult: (payload) =>
    request("/api/learning/save-result", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
