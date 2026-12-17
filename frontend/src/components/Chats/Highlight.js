import React from "react";

const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Shows text with every match of `query` highlighted, trimmed around the first match
const Highlight = ({ text = "", query = "", context = 60 }) => {
  const q = query.trim();
  if (!q) return <>{text}</>;
  let shown = text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx > context) shown = "…" + text.slice(idx - context + 10);
  const parts = shown.split(new RegExp(`(${escapeRegex(q)})`, "ig"));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark key={i} className="search-hit">
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  );
};

export const searchText = m =>
  (m && (m.transcript || (m.attachment && (m.attachment.caption || m.attachment.name)) || (m.poll && m.poll.question) || m.content)) || "";

export default Highlight;
