// All deployment-specific values come from environment variables.
// Local dev: leave REACT_APP_API_URL empty -> requests go to "/api/..." and the
// CRA "proxy" in package.json forwards them to http://127.0.0.1:5000.
// Production (Netlify): set REACT_APP_API_URL to your backend URL, e.g.
// https://my-chat-api.onrender.com
export const API_URL = (process.env.REACT_APP_API_URL || "").replace(/\/$/, "");

export const SOCKET_URL =
  (process.env.REACT_APP_SOCKET_URL || "").replace(/\/$/, "") ||
  API_URL ||
  "http://localhost:5001";

export const CLOUDINARY_CLOUD_NAME =
  process.env.REACT_APP_CLOUDINARY_CLOUD_NAME || "";
export const CLOUDINARY_UPLOAD_PRESET =
  process.env.REACT_APP_CLOUDINARY_UPLOAD_PRESET || "";

export const authHeader = user => ({
  headers: { Authorization: `Bearer ${user && user.token}` },
});
