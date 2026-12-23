/**
 * Anatomy360 Member 4 REST API client.
 * Never stores or sends Gemini API keys — all AI calls go through FastAPI.
 * Forwards the Supabase Auth access token as Authorization: Bearer <token>
 * for all protected endpoints (/api/ai/* and /api/learning/*).
 */
import { supabase } from "../lib/supabaseClient.js";

const API_BASE = import.meta.env?.VITE_API_BASE_URL || "";

async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

async function request(path, options = {}, { requireAuth = false } = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (requireAuth) {
    const token = await getAccessToken();
    if (!token) {
      throw new Error("Please sign in to access this feature.");
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      message = errBody.message || errBody.detail || message;
    } catch {
      // ignore non-JSON error
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const anatomyApi = {
  // Public endpoints
  health: () => request("/api/health"),

  listStructures: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    return request(`/api/structures${qs ? `?${qs}` : ""}`);
  },

  // Protected AI endpoints
  chat: (payload) =>
    request(
      "/api/ai/chat",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { requireAuth: true }
    ),

  explain: (payload) =>
    request(
      "/api/ai/explain",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { requireAuth: true }
    ),

  search: (payload) =>
    request(
      "/api/ai/search",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { requireAuth: true }
    ),

  generateQuiz: (payload) =>
    request(
      "/api/ai/generate-quiz",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { requireAuth: true }
    ),

  evaluateQuiz: (payload) =>
    request(
      "/api/ai/evaluate-quiz",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { requireAuth: true }
    ),

  // Protected Personalized Learning endpoints
  getProgress: (studentId) => {
    const qs = studentId ? `?student_id=${encodeURIComponent(studentId)}` : "";
    return request(`/api/learning/progress${qs}`, {}, { requireAuth: true });
  },

  getRecommendations: (studentId, includeAiTips = true) => {
    const params = new URLSearchParams({ include_ai_tips: String(includeAiTips) });
    if (studentId) params.set("student_id", studentId);
    return request(`/api/learning/recommendations?${params.toString()}`, {}, { requireAuth: true });
  },

  saveResult: (payload) =>
    request(
      "/api/learning/save-result",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { requireAuth: true }
    ),
};
