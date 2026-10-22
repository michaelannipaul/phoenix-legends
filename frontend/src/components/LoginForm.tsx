"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { formatErrorMessage } from "@/lib/apiClient";
import {
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  LogIn,
  ShieldCheck,
  Flame,
  ArrowRight,
  ShieldAlert,
} from "lucide-react";
import { motion } from "framer-motion";
import LoadingSpinner from "@/components/LoadingSpinner";

interface LoginFormProps {
  onSuccess?: () => void;
  onSwitchToSignup?: () => void;
}

interface FormErrors {
  identifier?: string;
  password?: string;
  general?: string;
  authErrorType?: "401" | "403" | "general";
}

export const LoginForm: React.FC<LoginFormProps> = ({
  onSuccess,
  onSwitchToSignup,
}) => {
  const { login } = useAuth();

  // Form Fields
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Status and UI States
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);

  // Determine whether input looks like an email or a WhatsApp/phone number
  const isEmailInput = identifier.includes("@");
  const isPhoneInput = /^\+?[0-9\s\-()]+$/.test(identifier.trim());

  // =========================================================================
  // Strict Client-Side Validation
  // =========================================================================
  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};
    const trimmedId = identifier.trim();

    // 1. Validate Username / Identifier (Email OR WhatsApp Number)
    if (!trimmedId) {
      newErrors.identifier =
        "Email address or WhatsApp phone number is required.";
    } else if (trimmedId.includes("@")) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedId)) {
        newErrors.identifier = "Please enter a valid email address.";
      }
    } else {
      // Must be a valid phone/WhatsApp number
      const phoneRegex = /^\+?[0-9\s\-()]{8,20}$/;
      if (!phoneRegex.test(trimmedId.replace(/\s+/g, ""))) {
        newErrors.identifier =
          "Please enter a valid WhatsApp number (e.g., +1234567890) or email.";
      }
    }

    // 2. Validate Password
    if (!password) {
      newErrors.password = "Password is required.";
    } else if (password.length < 6) {
      newErrors.password = "Password must be at least 6 characters.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // =========================================================================
  // Form Submission & Error Handling (401 / 403 / 500)
  // =========================================================================
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      const trimmedId = identifier.trim();
      const isEmail = trimmedId.includes("@");

      // Dispatch login with identifier mapped appropriately
      const payload = {
        email_or_whatsapp: trimmedId,
        email: isEmail ? trimmedId.toLowerCase() : undefined,
        whatsapp: !isEmail ? trimmedId : undefined,
        password,
      };

      await login(payload);

      setLoginSuccess(true);
      if (onSuccess) {
        setTimeout(onSuccess, 600);
      }
    } catch (err: unknown) {
      const axiosError = err as {
        response?: {
          status?: number;
          data?: { detail?: any; message?: any };
        };
      };

      const statusCode = axiosError.response?.status;
      const detail = formatErrorMessage(err, "");

      if (statusCode === 401) {
        // Dedicated 401 Unauthorized handling
        setErrors({
          authErrorType: "401",
          general:
            detail ||
            "Invalid credentials. Please verify your Email or WhatsApp number and password.",
        });
      } else if (statusCode === 403) {
        // Dedicated 403 Forbidden handling
        setErrors({
          authErrorType: "403",
          general:
            detail ||
            "Access restricted or account unverified. Please verify your email via OTP or contact the administrator.",
        });
      } else if (statusCode === 400 || statusCode === 422) {
        setErrors({
          authErrorType: "general",
          general:
            detail ||
            "Please check that your Email or WhatsApp number and password are valid.",
        });
      } else if (statusCode === 404) {
        setErrors({
          authErrorType: "general",
          general:
            "No account found matching this Email or WhatsApp number. Please sign up first.",
        });
      } else {
        setErrors({
          authErrorType: "general",
          general:
            detail ||
            "Connection failed. Please check your internet connection and verify backend is running.",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
      className="w-full max-w-md mx-auto"
    >
      {/* Header */}
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-[#ff5500]/20 to-[#ff2200]/10 border border-[#ff5500]/30 text-[#ff5500] mb-3 shadow-[0_0_20px_rgba(255,85,0,0.25)]">
          <Flame className="w-6 h-6 animate-pulse" />
        </div>
        <h2 className="text-2xl font-display font-bold text-white tracking-wide">
          WELCOME <span className="text-[#ff5500]">BACK</span>
        </h2>
        <p className="text-xs sm:text-sm text-neutral-400 mt-1">
          Sign in to enter tournament brackets and track your rating
        </p>
      </div>

      {/* Success Banner */}
      {loginSuccess && (
        <div
          id="login-success-banner"
          role="status"
          className="mb-5 p-3.5 rounded-lg bg-green-950/40 border border-green-500/50 flex items-center gap-3 text-green-400 text-sm animate-fade-in"
        >
          <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-green-400" />
          <div>
            <p className="font-semibold">Authentication Successful</p>
            <p className="text-xs text-green-300">
              Welcome back! Loading your tournament passport...
            </p>
          </div>
        </div>
      )}

      {/* Dedicated 401 Unauthorized Error Banner */}
      {errors.authErrorType === "401" && errors.general && (
        <div
          id="login-error-banner-401"
          role="alert"
          className="mb-5 p-3.5 rounded-lg bg-red-950/50 border border-red-500/60 flex items-start gap-3 text-red-300 text-sm animate-shake shadow-lg shadow-red-950/30"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-400" />
          <div className="space-y-1">
            <p className="font-semibold text-red-200">
              Invalid Credentials (401 Unauthorized)
            </p>
            <p className="text-xs leading-relaxed text-red-300/90">
              {errors.general}
            </p>
          </div>
        </div>
      )}

      {/* Dedicated 403 Forbidden Error Banner */}
      {errors.authErrorType === "403" && errors.general && (
        <div
          id="login-error-banner-403"
          role="alert"
          className="mb-5 p-3.5 rounded-lg bg-amber-950/50 border border-amber-500/60 flex items-start gap-3 text-amber-300 text-sm animate-shake shadow-lg shadow-amber-950/30"
        >
          <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-400" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-200">
              Access Restricted (403 Forbidden)
            </p>
            <p className="text-xs leading-relaxed text-amber-300/90">
              {errors.general}
            </p>
          </div>
        </div>
      )}

      {/* General / Network Error Banner */}
      {errors.authErrorType === "general" && errors.general && (
        <div
          id="login-error-banner"
          role="alert"
          className="mb-5 p-3.5 rounded-lg bg-red-950/40 border border-red-500/50 flex items-start gap-2.5 text-red-400 text-sm animate-shake"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-500" />
          <span className="leading-snug">{errors.general}</span>
        </div>
      )}

      {/* Login Form */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Username / Identifier: Email OR WhatsApp Number */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-identifier"
              className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider"
            >
              Email or WhatsApp Number *
            </label>
            <span className="text-[11px] text-neutral-500">
              {isEmailInput
                ? "Format: Email"
                : isPhoneInput && identifier.length > 3
                ? "Format: WhatsApp"
                : "Either Accepted"}
            </span>
          </div>

          <div className="relative">
            {isEmailInput ? (
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#ff5500] transition-colors" />
            ) : isPhoneInput && identifier.length > 3 ? (
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400 transition-colors" />
            ) : (
              <LogIn className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 transition-colors" />
            )}

            <input
              id="login-identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (errors.identifier || errors.general) {
                  setErrors((prev) => ({
                    ...prev,
                    identifier: undefined,
                    general: undefined,
                    authErrorType: undefined,
                  }));
                }
              }}
              placeholder="player@phoenixlegends.gg or +1234567890"
              className={`w-full bg-[#121215] text-white pl-10 pr-4 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                errors.identifier
                  ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40 focus:shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                  : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40 focus:shadow-[0_0_15px_rgba(255,85,0,0.3)]"
              }`}
            />
          </div>
          {errors.identifier && (
            <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.identifier}
            </p>
          )}
        </div>

        {/* Password */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider"
            >
              Password *
            </label>
          </div>

          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password || errors.general) {
                  setErrors((prev) => ({
                    ...prev,
                    password: undefined,
                    general: undefined,
                    authErrorType: undefined,
                  }));
                }
              }}
              placeholder="••••••••••••"
              className={`w-full bg-[#121215] text-white pl-10 pr-11 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                errors.password
                  ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40 focus:shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                  : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40 focus:shadow-[0_0_15px_rgba(255,85,0,0.3)]"
              }`}
            />
            <button
              type="button"
              id="login-toggle-password-visibility"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors cursor-pointer"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.password}
            </p>
          )}
        </div>

        {/* Remember Me & Security Note */}
        <div className="flex items-center justify-between text-xs pt-1">
          <label className="flex items-center gap-2 cursor-pointer text-neutral-400 hover:text-neutral-200">
            <input
              type="checkbox"
              id="login-remember-me"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-3.5 h-3.5 rounded bg-[#121215] border-[#2a2a32] text-[#ff5500] focus:ring-[#ff5500] focus:ring-offset-0"
            />
            <span>Remember session</span>
          </label>

          <span className="text-neutral-500 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#ff5500]" />
            JWT Encrypted
          </span>
        </div>

        {/* Submit Button with Framer Motion Hover Scale & Football Spinner */}
        <motion.button
          type="submit"
          id="login-submit-btn"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.98 }}
          disabled={isSubmitting || loginSuccess}
          className="w-full mt-3 py-3 px-4 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] hover:to-[#ff3311] text-white font-display font-semibold text-sm tracking-wider uppercase transition-all shadow-lg shadow-orange-950/40 hover:shadow-orange-900/60 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isSubmitting ? (
            <>
              <LoadingSpinner size="sm" variant="football" />
              SIGNING IN...
            </>
          ) : loginSuccess ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-white" />
              AUTHENTICATED
            </>
          ) : (
            <>
              ENTER ARENA
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </motion.button>

        {/* Switch to Signup Link */}
        {onSwitchToSignup && (
          <p className="text-center text-xs text-neutral-400 pt-3">
            Don&apos;t have a competitor account?{" "}
            <button
              type="button"
              id="login-switch-to-signup-btn"
              onClick={onSwitchToSignup}
              className="text-[#ff5500] hover:text-[#ff7722] font-semibold underline underline-offset-2 transition-colors cursor-pointer"
            >
              Register Now
            </button>
          </p>
        )}
      </form>
    </motion.div>
  );
};

export default LoginForm;
