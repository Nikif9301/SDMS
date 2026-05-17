import axios from "axios";

const api = axios.create({
  baseURL: "http://127.0.0.1:8000/api",
});

function getAccess() {
  return localStorage.getItem("access");
}
function getRefresh() {
  return localStorage.getItem("refresh");
}

api.interceptors.request.use((config) => {
  const token = getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto refresh on 401
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;

    if (err.response?.status === 401 && !original._retry) {
      original._retry = true;

      const refresh = getRefresh();
      if (!refresh) throw err;

      try {
        const r = await axios.post("http://127.0.0.1:8000/api/auth/refresh/", {
          refresh,
        });
        localStorage.setItem("access", r.data.access);
        original.headers.Authorization = `Bearer ${r.data.access}`;
        return api(original);
      } catch (e) {
        // refresh failed -> logout
        localStorage.removeItem("access");
        localStorage.removeItem("refresh");
        localStorage.removeItem("auth");
        window.location.href = "/login";
      }
    }

    throw err;
  }
);

export default api;