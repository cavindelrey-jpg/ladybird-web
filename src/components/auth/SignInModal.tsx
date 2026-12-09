import { useState, type FormEvent } from "react";
import { useAuth } from "../../context/AuthContext";
import { BRAND } from "../../config/brand";
import { AppIcon } from "../icons/NavIcons";

export function SignInModal() {
  const { signInModalOpen, closeSignInModal, signInWithPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!signInModalOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email address and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const err = await signInWithPassword(email, password);
    setSubmitting(false);
    if (err) {
      setError(err);
    } else {
      setEmail("");
      setPassword("");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      onClick={closeSignInModal}
    >
      <div
        className="w-full max-w-[420px] overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-[var(--color-brand-bar)] px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-[8px] bg-white">
              <img
                src={BRAND.logoPath}
                alt={BRAND.appName}
                className="h-9 w-9 object-contain"
              />
            </span>
            <div>
              <h2 id="signin-modal-title" className="text-[16px] font-semibold">
                Sign In to {BRAND.appName}
              </h2>
              <p className="text-[12px] text-white/80">
                Staff, admin, and student portal access
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeSignInModal}
            aria-label="Close sign in dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
          >
            <AppIcon name="x" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-[10px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-3.5 py-2.5 text-[12px] font-medium text-[var(--color-red)]">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="cfpmi-email"
              className="mb-1.5 block text-[12px] font-bold text-[var(--color-txt)]"
            >
              Email Address
            </label>
            <input
              id="cfpmi-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={BRAND.emailPlaceholder}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2.5 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="cfpmi-password"
              className="mb-1.5 block text-[12px] font-bold text-[var(--color-txt)]"
            >
              Password
            </label>
            <input
              id="cfpmi-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2.5 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-[8px] px-4 text-[13px] font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
          >
            <span>{submitting ? "Signing In…" : "Sign In"}</span>
          </button>

          <p className="text-center text-[11px] text-[var(--color-txt-2)]">
            Lecturers unlock Library Management; School Admins &amp; Super
            Admins unlock the Administration Console.
          </p>
        </form>
      </div>
    </div>
  );
}
