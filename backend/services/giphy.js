// GIF & sticker search through GIPHY (https://developers.giphy.com).
// Calls go through our server so the API key stays secret and results can be cached:
// free GIPHY keys allow only ~100 requests per hour.
const isEnabled = () => Boolean(process.env.GIPHY_API_KEY);

const cache = new Map(); // key -> { at, data }
const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 300;

const pickGif = (item, kind) => {
  const imgs = item.images || {};
  const fw = imgs.fixed_width || {};
  const small = imgs.downsized_small || {};
  return {
    id: item.id,
    kind: kind === "stickers" ? "sticker" : "gif",
    title: item.title || "",
    mp4: kind === "stickers" ? "" : small.mp4 || fw.mp4 || "",
    webp: fw.webp || fw.url || "",
    preview: (imgs.fixed_width_small && imgs.fixed_width_small.webp) || fw.webp || fw.url || "",
    width: Number(fw.width) || 200,
    height: Number(fw.height) || 200,
  };
};

const search = async ({ q = "", kind = "gifs", offset = 0 }) => {
  const type = kind === "stickers" ? "stickers" : "gifs";
  const term = String(q).trim().slice(0, 50);
  const key = `${type}|${term.toLowerCase()}|${offset}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;

  const params = new URLSearchParams({ api_key: process.env.GIPHY_API_KEY, limit: "24", offset: String(offset), rating: "pg-13" });
  if (term) params.set("q", term);
  const url = `https://api.giphy.com/v1/${type}/${term ? "search" : "trending"}?${params}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GIPHY error ${res.status}`);
  const json = await res.json();
  const data = {
    results: (json.data || []).map(item => pickGif(item, type)).filter(g => g.webp || g.mp4),
    next: json.pagination && json.pagination.count ? offset + json.pagination.count : null,
  };
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), data });
  return data;
};

module.exports = { isEnabled, search, pickGif };
