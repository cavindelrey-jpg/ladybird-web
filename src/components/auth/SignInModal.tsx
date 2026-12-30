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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      onClick={closeSignInModal}
    >
      <div
        className="w-full max-w-[420px] overflow-hidden rounded-[2px] border border-[var(--color-txt)]/25 bg-[var(--color-surf)] shadow-[var(--shadow-lg)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b-2 border-[var(--color-txt)] bg-[var(--color-bg)] px-6 py-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="press-detent press-detent-solid" aria-hidden="true" />
              <span className="press-index-label">{BRAND.fullName}</span>
            </div>
            <h2
              id="signin-modal-title"
              className="mt-1.5 font-display text-[21px] font-semibold text-[var(--color-txt)]"
            >
              Sign In to {BRAND.appName}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--color-txt-2)]">
              Staff, admin, parent, and student portal access
            </p>
          </div>
          <button
            type="button"
            onClick={closeSignInModal}
            aria-label="Close sign in dialog"
            className="flex h-8 w-8 items-center justify-center border border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="border border-[var(--color-red)]/40 bg-[var(--color-red-bg)] px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--color-red)]">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="ladybird-email"
              className="press-index-label mb-1.5 block"
            >
              Email Address
            </label>
            <input
              id="ladybird-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={BRAND.emailPlaceholder}
              className="w-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-[13.5px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="ladybird-password"
              className="press-index-label mb-1.5 block"
            >
              Password
            </label>
            <input
              id="ladybird-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-[13.5px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-[13.5px] font-semibold transition-colors hover:bg-[var(--color-primary)] disabled:opacity-50"
            style={{
              backgroundColor: "var(--color-btn-primary)",
              color: "var(--color-btn-primary-ink)",
            }}
          >
            {submitting ? "Signing in…" : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
