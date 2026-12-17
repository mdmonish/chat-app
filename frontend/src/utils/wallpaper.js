// Chat wallpaper presets + a helper that turns the saved setting into CSS for the messages area
export const WALLPAPER_COLORS = ["#EDF2F7", "#E3F2FD", "#E6F4EA", "#FDF3E1", "#F3E8FD", "#FDE8EC", "#1D3557", "#0B1220"];

export const WALLPAPER_GRADIENTS = {
  dawn: "linear-gradient(160deg, #FDE2E4 0%, #E2ECF9 100%)",
  ocean: "linear-gradient(160deg, #A8DADC 0%, #457B9D 100%)",
  mint: "linear-gradient(160deg, #E0F7EF 0%, #B8E1DD 100%)",
  dusk: "linear-gradient(160deg, #5B5F97 0%, #14213D 100%)",
  sand: "linear-gradient(160deg, #FFF4E0 0%, #F2D8B6 100%)",
  night: "linear-gradient(160deg, #1D3557 0%, #08101F 100%)",
};

const isDark = hex => {
  const h = (hex || "").replace("#", "");
  if (h.length !== 6) return false;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 110;
};

// null => use the default themed pattern
export const wallpaperStyle = w => {
  if (!w || !w.kind || w.kind === "default" || !w.value) return null;
  const dim = Math.min(Math.max(Number(w.dim) || 0, 0), 0.7);
  const overlay = dim ? `linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim})), ` : "";
  if (w.kind === "color") return { background: dim ? `${overlay}${w.value}` : w.value, dark: isDark(w.value) || dim > 0.35 };
  if (w.kind === "gradient") {
    const g = WALLPAPER_GRADIENTS[w.value];
    if (!g) return null;
    return { background: `${overlay}${g}`, dark: ["dusk", "night", "ocean"].includes(w.value) || dim > 0.35 };
  }
  if (w.kind === "image") {
    return {
      background: `${overlay}url("${w.value.replace(/"/g, "")}") center / cover no-repeat`,
      dark: dim > 0.35,
    };
  }
  return null;
};
