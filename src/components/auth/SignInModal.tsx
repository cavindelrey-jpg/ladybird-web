import { useEffect, useState, type FormEvent } from "react";
import { useAuth, type VerifiedVoucherInfo } from "../../context/AuthContext";
import { BRAND } from "../../config/brand";
import { DEFAULT_INSTITUTION_ID } from "../../lib/schoolId";
import { fetchSchoolClasses } from "../../api/schoolApi";
import { AppIcon } from "../icons/NavIcons";

const FALLBACK_CLASSES = [
  "Form 1",
  "Form 2",
  "Form 3",
  "Form 4",
  "Form 5",
  "Lower Sixth",
  "Upper Sixth",
];

function formatVoucherRole(role: string): string {
  const r = role.toLowerCase();
  if (r === "school_admin" || r === "admin" || r === "principal") {
    return "School Admin";
  }
  if (r === "teacher" || r === "lecturer" || r === "staff") return "Teacher";
  if (r === "parent" || r === "guardian") return "Parent";
  if (r === "super_admin" || r === "superadmin") return "Super Admin";
  return "Student";
}

export function SignInModal() {
  const {
    signInModalOpen,
    signInModalMode,
    closeSignInModal,
    signInWithPassword,
    validateVoucherCode,
    signUpWithPassword,
  } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">(signInModalMode);
  // Progressive 2-step onboarding: Step 1 = Choose path (Access Code or Free) -> Step 2 = Quick details
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [voucherInput, setVoucherInput] = useState("");
  const [verifiedVoucher, setVerifiedVoucher] =
    useState<VerifiedVoucherInfo | null>(null);
  const [verifyingCode, setVerifyingCode] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [classLevel, setClassLevel] = useState("");
  const [availableClasses, setAvailableClasses] =
    useState<string[]>(FALLBACK_CLASSES);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (signInModalOpen) {
      setMode(signInModalMode);
      setSignupStep(1);
      setVerifiedVoucher(null);
      setError(null);
      setNotice(null);
    }
  }, [signInModalOpen, signInModalMode]);

  // Load real school classes once when entering Step 2 of account creation
  useEffect(() => {
    if (!signInModalOpen || mode !== "signup" || signupStep !== 2) return;
    let active = true;
    const schoolId = verifiedVoucher?.schoolId || DEFAULT_INSTITUTION_ID;
    void fetchSchoolClasses(schoolId)
      .then((list) => {
        if (!active || list.length === 0) return;
        setAvailableClasses(list.map((c) => c.name));
      })
      .catch(() => {
        // Keep standard fallback classes
      });
    return () => {
      active = false;
    };
  }, [signInModalOpen, mode, signupStep, verifiedVoucher?.schoolId]);

  if (!signInModalOpen) return null;

  const switchMode = (next: "signin" | "signup") => {
    setMode(next);
    if (next === "signup") {
      setSignupStep(1);
      setVerifiedVoucher(null);
    }
    setError(null);
    setNotice(null);
  };

  const resetFields = () => {
    setName("");
    setEmail("");
    setPassword("");
    setClassLevel("");
    setVoucherInput("");
    setVerifiedVoucher(null);
    setSignupStep(1);
    setShowPassword(false);
  };

  const handleVerifyVoucher = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = voucherInput.trim().toUpperCase();
    if (!clean) {
      setError("Enter the access code provided by your school.");
      return;
    }
    setVerifyingCode(true);
    const res = await validateVoucherCode(clean);
    setVerifyingCode(false);
    if (res.error || !res.info) {
      setError(
        res.error ||
          "We could not find that access code. Double-check the characters or join free below.",
      );
      return;
    }
    setVerifiedVoucher(res.info);
    setSignupStep(2);
  };

  const handleStartFreeSignup = () => {
    setError(null);
    setVerifiedVoucher(null);
    setVoucherInput("");
    setSignupStep(2);
  };

  const handleSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setError("Enter your email address and password.");
      return;
    }
    setSubmitting(true);
    const err = await signInWithPassword(email, password);
    setSubmitting(false);
    if (err) {
      setError(err);
    } else {
      resetFields();
    }
  };

  const handleSignUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (name.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Choose a password with at least 6 characters.");
      return;
    }

    setSubmitting(true);
    const res = await signUpWithPassword({
      name,
      email,
      password,
      classLevel: classLevel || undefined,
      voucherCode: verifiedVoucher?.code,
      verifiedVoucher,
    });
    setSubmitting(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    if (res.requiresEmailConfirmation) {
      setNotice(
        `Account created! Check ${email.trim()} to confirm your email, then sign in below.`,
      );
      setPassword("");
      setMode("signin");
      setSignupStep(1);
      return;
    }

    resetFields();
  };

  const showClassPicker =
    !verifiedVoucher ||
    verifiedVoucher.role.toLowerCase() === "student" ||
    verifiedVoucher.role.toLowerCase() === "user";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      onClick={closeSignInModal}
    >
      <div
        className="max-h-[92vh] w-full max-w-[450px] overflow-y-auto rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[var(--color-brand-bar)] px-6 py-5 text-white">
          <div>
            <h2
              id="signin-modal-title"
              className="text-[17px] font-bold tracking-[-0.015em]"
            >
              {mode === "signin"
                ? `Welcome back to ${BRAND.appName}`
                : signupStep === 1
                  ? `Join ${BRAND.appName}`
                  : verifiedVoucher
                    ? "Activate Your Account"
                    : "Create Your Account"}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-white/75">
              {mode === "signin"
                ? "Sign in to your student, parent, teacher, or admin portal"
                : signupStep === 1
                  ? "Step 1 of 2 · Choose how you want to get started"
                  : "Step 2 of 2 · Just 3 quick details and you're in"}
            </p>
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

        <div className="space-y-4 p-6">
          {/* Segmented Mode Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1 rounded-[10px] bg-[var(--color-surf-2)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              onClick={() => switchMode("signin")}
              className={`h-9 rounded-[8px] text-[13px] font-semibold transition-all ${
                mode === "signin"
                  ? "bg-[var(--color-surf)] text-[var(--color-txt)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--color-muted)] hover:text-[var(--color-txt)]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => switchMode("signup")}
              className={`h-9 rounded-[8px] text-[13px] font-semibold transition-all ${
                mode === "signup"
                  ? "bg-[var(--color-surf)] text-[var(--color-txt)] shadow-[var(--shadow-sm)]"
                  : "text-[var(--color-muted)] hover:text-[var(--color-txt)]"
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--color-red)]">
              <AppIcon
                name="alertCircle"
                size={16}
                className="mt-0.5 shrink-0"
              />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[var(--color-green)]/30 bg-[var(--color-green-bg)] px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--color-green)]">
              <AppIcon
                name="checkCircle"
                size={16}
                className="mt-0.5 shrink-0"
              />
              <span>{notice}</span>
            </div>
          )}

          {/* ==================== MODE 1: FAST SIGN IN ==================== */}
          {mode === "signin" && (
            <form onSubmit={handleSignInSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="cfpmi-email"
                  className="mb-1.5 block text-[12px] font-semibold text-[var(--color-txt)]"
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
                  className="mb-1.5 block text-[12px] font-semibold text-[var(--color-txt)]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="cfpmi-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] py-2.5 pr-16 pl-3.5 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded px-2 py-1 text-[11.5px] font-semibold text-[var(--color-muted)] hover:text-[var(--color-txt)]"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-[8px] px-4 text-[13.5px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{
                  backgroundColor: "var(--color-btn-primary)",
                  color: "var(--color-btn-primary-ink)",
                }}
              >
                <span>{submitting ? "Signing In…" : "Sign In"}</span>
              </button>

              <p className="text-center text-[12px] text-[var(--color-muted)]">
                New to {BRAND.appName}?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Create an account in 30 seconds
                </button>
              </p>
            </form>
          )}

          {/* ============ MODE 2, STEP 1: CHOOSE HOW TO JOIN ============ */}
          {mode === "signup" && signupStep === 1 && (
            <div className="space-y-3.5">
              {/* Path A: School Access Code (Primary for school onboarding) */}
              <form
                onSubmit={handleVerifyVoucher}
                className="rounded-[12px] border border-[var(--color-primary)]/35 bg-[var(--color-primary-bg)]/45 p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[var(--color-primary)] text-white">
                    <AppIcon name="key" size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[var(--color-txt)]">
                      I have a {BRAND.appName} Access Code
                    </div>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--color-txt-2)]">
                      Automatically links your Student, Parent, Teacher, or Admin
                      role and unlocks full school access.
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    aria-label="School activation code"
                    value={voucherInput}
                    onChange={(e) =>
                      setVoucherInput(e.target.value.toUpperCase())
                    }
                    placeholder={`e.g. ${BRAND.voucherPrefix}-S-7K492X-G`}
                    className="min-w-0 flex-1 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[13px] font-semibold uppercase tracking-wider text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={verifyingCode}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[8px] px-4 text-[12.5px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{
                      backgroundColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }}
                  >
                    <span>{verifyingCode ? "Checking…" : "Verify"}</span>
                    {!verifyingCode && <AppIcon name="chevronRight" size={14} />}
                  </button>
                </div>
              </form>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-[var(--color-border)]" />
                <span className="text-[11.5px] font-medium text-[var(--color-muted)]">
                  or
                </span>
                <div className="h-px flex-1 bg-[var(--color-border)]" />
              </div>

              {/* Path B: Free Standard Account (Zero barrier to entry) */}
              <button
                type="button"
                onClick={handleStartFreeSignup}
                className="flex w-full items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 text-left transition-colors hover:border-[var(--color-primary)]/45 hover:bg-[var(--color-surf-2)]/50"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[var(--color-surf-2)] text-[var(--color-primary)]">
                    <AppIcon name="user" size={17} />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-[var(--color-txt)]">
                        Join Free (No Code Yet)
                      </span>
                      <span className="rounded-full bg-[var(--color-green-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-green)]">
                        Free
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--color-txt-2)]">
                      Start browsing notes, quizzes, and notices right away. You
                      can add a school code later in Settings.
                    </p>
                  </div>
                </div>
                <AppIcon
                  name="chevronRight"
                  size={16}
                  className="shrink-0 text-[var(--color-muted)]"
                />
              </button>

              <div className="flex items-center justify-between pt-1 text-[12px]">
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Already have an account?
                </button>
                <button
                  type="button"
                  onClick={closeSignInModal}
                  className="font-medium text-[var(--color-muted)] hover:text-[var(--color-txt)]"
                >
                  Browse as guest →
                </button>
              </div>
            </div>
          )}

          {/* ============ MODE 2, STEP 2: 3 QUICK DETAILS ============ */}
          {mode === "signup" && signupStep === 2 && (
            <form onSubmit={handleSignUpSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSignupStep(1);
                  }}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
                >
                  <AppIcon name="chevronLeft" size={14} />
                  <span>Back</span>
                </button>

                {verifiedVoucher ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-green-bg)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--color-green)]">
                    <AppIcon name="checkCircle" size={13} />
                    <span>
                      {formatVoucherRole(verifiedVoucher.role)} ·{" "}
                      {verifiedVoucher.code}
                    </span>
                  </span>
                ) : (
                  <span className="rounded-full bg-[var(--color-surf-2)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--color-txt-2)]">
                    Free Account
                  </span>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-fullname"
                  className="mb-1.5 block text-[12px] font-semibold text-[var(--color-txt)]"
                >
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Amina Bello"
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2.5 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="auth-signup-email"
                  className="mb-1.5 block text-[12px] font-semibold text-[var(--color-txt)]"
                >
                  Email Address
                </label>
                <input
                  id="auth-signup-email"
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
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="auth-signup-password"
                    className="text-[12px] font-semibold text-[var(--color-txt)]"
                  >
                    Create Password
                  </label>
                  <span
                    className={`text-[11px] font-medium ${
                      password.length >= 6
                        ? "text-[var(--color-green)]"
                        : "text-[var(--color-muted)]"
                    }`}
                  >
                    {password.length >= 6
                      ? "Looks good"
                      : "At least 6 characters"}
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="auth-signup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose a password"
                    minLength={6}
                    className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] py-2.5 pr-16 pl-3.5 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded px-2 py-1 text-[11.5px] font-semibold text-[var(--color-muted)] hover:text-[var(--color-txt)]"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {showClassPicker && (
                <div>
                  <label
                    htmlFor="auth-class-level"
                    className="mb-1.5 flex items-center justify-between text-[12px] font-semibold text-[var(--color-txt)]"
                  >
                    <span>Your Class</span>
                    <span className="font-normal text-[var(--color-muted)]">
                      Optional
                    </span>
                  </label>
                  <select
                    id="auth-class-level"
                    value={classLevel}
                    onChange={(e) => setClassLevel(e.target.value)}
                    className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2.5 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                  >
                    <option value="">Select your class (optional)</option>
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-[8px] px-4 text-[13.5px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{
                  backgroundColor: "var(--color-btn-primary)",
                  color: "var(--color-btn-primary-ink)",
                }}
              >
                <span>
                  {submitting
                    ? "Setting Up Account…"
                    : verifiedVoucher
                      ? "Activate Account & Enter"
                      : "Create Account & Enter"}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
