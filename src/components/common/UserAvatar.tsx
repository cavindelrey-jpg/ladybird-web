import { useState } from "react";

interface UserAvatarProps {
  name?: string | null;
  photoUrl?: string | null;
  size?: number;
  className?: string;
  bg?: string;
  fg?: string;
}

export function UserAvatar({
  name,
  photoUrl,
  size = 32,
  className = "",
  bg = "var(--color-shell-accent)",
  fg = "var(--color-shell-accent-ink)",
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const initials =
    (name ?? "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U";

  const cleanUrl = photoUrl?.trim() || "";
  const showImage = Boolean(cleanUrl && !imgFailed);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold select-none ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: showImage ? "#0F172A" : bg,
        color: fg,
        fontSize: Math.max(10, Math.round(size * 0.36)),
      }}
    >
      {showImage ? (
        <img
          src={cleanUrl}
          alt={name || "Profile picture"}
          className="h-full w-full object-cover"
          onError={() => setImgFailed(true)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
