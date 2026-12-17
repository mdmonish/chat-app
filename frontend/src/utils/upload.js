import axios from "axios";
import { CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET } from "../config";

// Uploads always work: through Cloudinary when it's configured, otherwise into the
// app's own storage on the server (MongoDB GridFS).
export const cloudinaryEnabled = Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET);
export const uploadsEnabled = true;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const authToken = () => {
  try {
    return (JSON.parse(localStorage.getItem("userInfo")) || {}).token;
  } catch (e) {
    return null;
  }
};

// Turn upload failures into something a person can act on
const uploadErrorMessage = err => {
  const res = err && err.response;
  if (!res) return err && err.message && !/network/i.test(err.message) ? err.message : "Can't reach the server. Check that the backend is running.";
  if (res.status === 404) return "Your backend is running an older version without uploads. In the project folder run npm install, then stop and restart the backend.";
  if (res.status === 413) return "That file is too big (25 MB max).";
  if (res.status === 401) return "Your session expired. Please log in again.";
  if (res.status === 429) return "Too many uploads this hour. Try again later.";
  return (res.data && res.data.message) || `Upload failed (error ${res.status})`;
};

const uploadToCloudinary = async (file, resourceType, onProgress) => {
  const data = new FormData();
  data.append("file", file);
  data.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  const res = await axios.post(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`, data, {
    baseURL: "",
    onUploadProgress: e => onProgress && e.total && onProgress(e.loaded / e.total),
  });
  if (!res.data || !res.data.secure_url) throw new Error("Upload failed");
  return res.data.secure_url;
};

const uploadToServer = async (file, onProgress) => {
  const data = new FormData();
  // blobs (voice notes) need a file name
  data.append("file", file, file.name || `voice-${Date.now()}.${(file.type || "audio/webm").split("/")[1].split(";")[0]}`);
  try {
    const { data: out } = await axios.post("/api/upload", data, {
      headers: { Authorization: `Bearer ${authToken()}` },
      onUploadProgress: e => onProgress && e.total && onProgress(e.loaded / e.total),
    });
    if (!out || !out.url) throw new Error("The server didn't return a file link");
    return out.url;
  } catch (err) {
    throw new Error(uploadErrorMessage(err));
  }
};

// kind: "image" | "video" | "audio" | "file"  ->  returns the file's URL
export const uploadFile = async (file, kind = "file", onProgress) => {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Files can be up to 25 MB");
  if (cloudinaryEnabled) {
    // Cloudinary files audio under "video"; documents under "raw"
    const resourceType = kind === "image" ? "image" : kind === "video" || kind === "audio" ? "video" : "raw";
    return uploadToCloudinary(file, resourceType, onProgress);
  }
  return uploadToServer(file, onProgress);
};

// kept for older call sites
export const uploadToCloudinaryOrServer = uploadFile;

// Cloudinary converts audio on the fly when the extension changes: .mp3 plays everywhere (incl. iPhone)
export const playableAudioUrl = url =>
  url && url.includes("res.cloudinary.com") ? url.replace(/\.(webm|ogg|oga|m4a|mp4|wav|weba)(\?.*)?$/i, ".mp3") : url;
