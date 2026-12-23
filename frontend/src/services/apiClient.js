// Ready-to-wire API client for future Python FastAPI + PostgreSQL integration.
// Frontend currently persists prototype user state in LocalStorage via LearningContext.

export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
  isConfigured: Boolean(import.meta.env.VITE_API_BASE_URL),
};

async function request(path, options = {}) {
  const token = localStorage.getItem('anatomy3d_token');
  const res = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${path}`);
  }
  return res.json();
}

export const apiClient = {
  // Expected FastAPI endpoints for backend team:
  getStructures: () => request('/api/structures'),
  getMuscles: () => request('/api/muscles'),
  getBookmarks: () => request('/api/bookmarks'),
  saveBookmark: (structureId) =>
    request('/api/bookmarks', { method: 'POST', body: JSON.stringify({ structure_id: structureId }) }),
  deleteBookmark: (structureId) =>
    request(`/api/bookmarks/${structureId}`, { method: 'DELETE' }),
  submitQuizResult: (payload) =>
    request('/api/quiz/results', { method: 'POST', body: JSON.stringify(payload) }),
  getProgress: () => request('/api/progress'),
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
};
