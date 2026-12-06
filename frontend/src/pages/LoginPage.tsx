import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { ChronosLogo } from "@/components/ChronosLogo";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/services/api";

interface LoginPageProps {
  initialMode?: "login" | "register";
}

export function LoginPage({ initialMode = "login" }: LoginPageProps) {
  const { login, register, devLogin } = useAuth();
  const [mode, setMode] = useState<"login" | "register">(initialMode);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setNotice(null);
  }, [initialMode]);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (next: "login" | "register") => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === "register") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setError("Password must include at least one letter and one number.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(fullName, email, password, "Asia/Colombo");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoAccess = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await devLogin("alex.mercer@example.com", "Alex Mercer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo sign-in is disabled");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ mode: string; authorization_url: string | null; message?: string }>(
        "/auth/google"
      );
      if (res.authorization_url) {
        window.location.href = res.authorization_url;
      } else {
        setNotice(res.message || "Google OAuth is not configured on this server.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start Google sign-in");
    }
  };

  const inputCls =
    "h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-violet-500 focus:outline-none focus:ring-3 focus:ring-violet-500/15";

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 sm:p-6"
      style={{
        background:
          "linear-gradient(135deg, #ebe6ff 0%, #e4ecff 45%, #d6e4ff 100%)",
      }}
    >
      {/* Flowing Lavender & Periwinkle Wave Backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="waveLeft" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#818cf8" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id="waveRight" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#818cf8" stopOpacity="0.32" />
          </linearGradient>
        </defs>
        <path
          d="M0,540 C260,420 420,620 690,740 C920,840 1180,820 1440,700 L1440,900 L0,900 Z"
          fill="url(#waveLeft)"
        />
        <path
          d="M780,900 C920,620 1120,420 1440,340 L1440,900 Z"
          fill="url(#waveRight)"
        />
        <path
          d="M950,0 C1060,180 1240,260 1440,210 L1440,0 Z"
          fill="#c4b5fd"
          fillOpacity="0.35"
        />
      </svg>

      {/* Back to Landing Page */}
      <Link
        to="/"
        className="absolute left-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:bg-white hover:text-violet-700 sm:left-6 sm:top-6"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Home
      </Link>

      {/* Centered Pure White Auth Card */}
      <div className="relative z-10 w-full max-w-[440px] rounded-[24px] bg-white px-7 py-9 sm:px-10 sm:py-10 shadow-[0_24px_70px_rgba(91,71,219,0.16)] border border-white/80 text-slate-900">
        {/* Custom Chronos AI Logo */}
        <div className="flex justify-center mb-6">
          <ChronosLogo size="md" />
        </div>

        {/* Heading */}
        <div className="text-center mb-7">
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
            {mode === "login" ? "Log In to Your Account" : "Create Your Account"}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {mode === "login"
              ? "Welcome back! Please enter your details to continue."
              : "Join Chronos AI and get started today."}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-4 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-xs font-medium text-violet-700">
            {notice}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === "register" && (
            <div>
              <label htmlFor="auth-fullname" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="auth-fullname"
                  type="text"
                  className={inputCls}
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-xs font-semibold text-slate-700">
              {mode === "login" ? "Email" : "Email Address"}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                id="auth-email"
                type="email"
                className={inputCls}
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                className={inputCls}
                placeholder={mode === "login" ? "Enter your password" : "Create a password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === "login" ? (
            <div className="flex justify-end -mt-1">
              <button
                type="button"
                onClick={() =>
                  setNotice(
                    "For local workspaces, create a new account or use Demo Quick Access below."
                  )
                }
                className="text-xs font-medium text-violet-600 hover:text-violet-700 hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
          ) : (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="auth-confirm-password"
                  type={showConfirm ? "text" : "password"}
                  className={inputCls}
                  placeholder="Confirm your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((s) => !s)}
                  aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 h-11 w-full rounded-xl font-semibold text-sm text-white shadow-md shadow-indigo-500/25 transition-all hover:opacity-95 disabled:opacity-60 cursor-pointer"
            style={{
              background: "linear-gradient(90deg, #5b47db 0%, #6d4aff 50%, #7c3aed 100%)",
            }}
          >
            {loading
              ? mode === "login"
                ? "Logging In..."
                : "Creating Account..."
              : mode === "login"
                ? "Log In"
                : "Create Account"}
          </button>
        </form>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-xs text-slate-400">or</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        {/* Bottom Switch Link */}
        <p className="text-center text-sm text-slate-600">
          {mode === "login" ? (
            <>
              Don&apos;t have an account?{" "}
              <button
                type="button"
                onClick={() => switchMode("register")}
                className="font-semibold text-violet-600 underline-offset-2 hover:text-violet-700 underline cursor-pointer"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="font-semibold text-violet-600 underline-offset-2 hover:text-violet-700 underline cursor-pointer"
              >
                Log In
              </button>
            </>
          )}
        </p>

        {/* Subtle Secondary Options (Google OAuth + Local Demo) */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Continue with Google
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleDemoAccess()}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Demo Workspace
          </button>
        </div>
      </div>
    </div>
  );
}
