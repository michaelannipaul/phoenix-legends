"use client";

import React, { useState, useRef, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { formatErrorMessage } from "@/lib/apiClient";
import {
  User,
  Mail,
  Phone,
  Gamepad2,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Flame,
} from "lucide-react";
import { motion } from "framer-motion";
import LoadingSpinner from "@/components/LoadingSpinner";

interface SignupFormProps {
  onSuccess?: () => void;
  onSwitchToLogin?: () => void;
}

interface FormErrors {
  name?: string;
  email?: string;
  whatsapp?: string;
  game_id?: string;
  password?: string;
  otp?: string;
  general?: string;
}

export const SignupForm: React.FC<SignupFormProps> = ({
  onSuccess,
  onSwitchToLogin,
}) => {
  const { signup, verifyOtp } = useAuth();

  // Multi-step state: 1 = Registration Details, 2 = OTP Verification, 3 = Complete
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Step 1 Form Fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [gameId, setGameId] = useState("");
  const [password, setPassword] = useState("");
  const [secretRoleCode, setSecretRoleCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 2 OTP Fields: 6 individual boxes
  const [otpValues, setOtpValues] = useState<string[]>(["", "", "", "", "", ""]);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // UI & Loading States
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpDispatchedMsg, setOtpDispatchedMsg] = useState<string | null>(null);

  // Countdown timer for Resend OTP button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  // Focus first OTP input when transitioning to Step 2
  useEffect(() => {
    if (currentStep === 2) {
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 100);
    }
  }, [currentStep]);

  // =========================================================================
  // Strict Client-Side Validation: Step 1
  // =========================================================================
  const validateStep1 = (): boolean => {
    const newErrors: FormErrors = {};

    // 1. Name validation
    if (!name.trim()) {
      newErrors.name = "Full name is required.";
    } else if (name.trim().length < 2) {
      newErrors.name = "Name must be at least 2 characters.";
    }

    // 2. Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      newErrors.email = "Email address is required.";
    } else if (!emailRegex.test(email.trim())) {
      newErrors.email = "Please enter a valid email address.";
    }

    // 3. WhatsApp number validation (supports international format with + and digits)
    const phoneRegex = /^\+?[0-9\s\-()]{8,20}$/;
    if (!whatsapp.trim()) {
      newErrors.whatsapp = "WhatsApp contact number is required.";
    } else if (!phoneRegex.test(whatsapp.trim().replace(/\s+/g, ""))) {
      newErrors.whatsapp = "Enter a valid phone number (e.g. +1234567890).";
    }

    // 4. Game ID validation
    if (!gameId.trim()) {
      newErrors.game_id = "Game ID / Gamertag is required.";
    } else if (gameId.trim().length < 2) {
      newErrors.game_id = "Game ID must be at least 2 characters.";
    }

    // 5. Password validation
    if (!password) {
      newErrors.password = "Password is required.";
    } else if (password.length < 6) {
      newErrors.password = "Password must be at least 6 characters long.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // =========================================================================
  // Step 1 Submission: Call POST /api/auth/signup
  // =========================================================================
  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) return;

    setIsSubmitting(true);
    setErrors({});
    setOtpDispatchedMsg(null);

    try {
      const res = await signup({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        whatsapp: whatsapp.trim(),
        game_id: gameId.trim(),
        password,
        secret_role_code: secretRoleCode.trim() || undefined,
      });

      setOtpDispatchedMsg(
        res.message || "A 6-digit verification code has been dispatched to your email."
      );
      setResendCooldown(60);
      setCurrentStep(2);
    } catch (err: unknown) {
      const axiosError = err as {
        response?: {
          status?: number;
          data?: { detail?: string; message?: string };
        };
      };

      const statusCode = axiosError.response?.status;
      const detail = formatErrorMessage(
        err,
        "Registration failed. Please check your details and try again."
      );

      if (statusCode === 400) {
        if (detail.toLowerCase().includes("email")) {
          setErrors({ email: detail });
        } else if (detail.toLowerCase().includes("whatsapp")) {
          setErrors({ whatsapp: detail });
        } else {
          setErrors({ general: detail });
        }
      } else if (statusCode === 403) {
        setErrors({
          general: "Access forbidden. Registration is restricted on this network.",
        });
      } else if (statusCode === 401) {
        setErrors({
          general: "Unauthorized session. Please refresh the page and try again.",
        });
      } else {
        setErrors({
          general: detail || "Network error. Please ensure the backend is running.",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // =========================================================================
  // Step 2 OTP Input Handlers (6 discrete inputs with auto-advance & paste)
  // =========================================================================
  const handleOtpChange = (index: number, value: string) => {
    // Only accept numeric digit
    if (value && !/^\d+$/.test(value)) return;

    const newValues = [...otpValues];
    newValues[index] = value.slice(-1); // Take single digit
    setOtpValues(newValues);
    setErrors((prev) => ({ ...prev, otp: undefined, general: undefined }));

    // Auto-advance to next input
    if (value && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpValues[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text").trim();
    if (/^\d{6}$/.test(pastedData)) {
      const digits = pastedData.split("");
      setOtpValues(digits);
      otpInputRefs.current[5]?.focus();
    }
  };

  // =========================================================================
  // Step 2 Submission: Call POST /api/auth/verify-otp
  // =========================================================================
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullOtp = otpValues.join("");

    if (fullOtp.length !== 6) {
      setErrors({ otp: "Please enter all 6 digits of your verification code." });
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      await verifyOtp({
        email: email.trim().toLowerCase(),
        otp: fullOtp,
      });

      setCurrentStep(3);
      if (onSuccess) {
        setTimeout(onSuccess, 1800);
      }
    } catch (err: unknown) {
      const axiosError = err as {
        response?: {
          status?: number;
          data?: { detail?: string };
        };
      };

      const statusCode = axiosError.response?.status;
      const detail = formatErrorMessage(
        err,
        "OTP verification failed. Please try again."
      );

      if (statusCode === 400) {
        setErrors({ otp: detail });
      } else if (statusCode === 401) {
        setErrors({ general: "Session expired. Please request a new OTP code." });
      } else if (statusCode === 403) {
        setErrors({ general: "Verification forbidden for this account." });
      } else if (statusCode === 404) {
        setErrors({ general: "User account not found. Please register again." });
      } else {
        setErrors({ general: detail });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resend OTP code by re-calling signup
  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isSubmitting) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      await signup({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        whatsapp: whatsapp.trim(),
        game_id: gameId.trim(),
        password,
      });
      setResendCooldown(60);
      setOtpValues(["", "", "", "", "", ""]);
      setOtpDispatchedMsg("New 6-digit OTP code has been dispatched to your email.");
      otpInputRefs.current[0]?.focus();
    } catch (err: unknown) {
      setErrors({
        general: formatErrorMessage(
          err,
          "Failed to resend OTP. Please try again."
        ),
      });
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
      {/* Multi-Step Progress Indicator */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-display tracking-widest text-neutral-400 uppercase">
            {currentStep === 1
              ? "Step 1 of 2: Create Account"
              : currentStep === 2
              ? "Step 2 of 2: OTP Verification"
              : "Registration Complete"}
          </span>
          <span className="text-xs font-semibold text-[#ff5500]">
            {currentStep === 1 ? "50%" : "100%"}
          </span>
        </div>
        <div className="w-full bg-[#1e1e24] h-1.5 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#ff5500] to-[#ff2200] transition-all duration-500 rounded-full"
            style={{
              width:
                currentStep === 1 ? "50%" : currentStep === 2 ? "100%" : "100%",
            }}
          />
        </div>
      </div>

      {/* Global Error Banner (Handles 401, 403, and network errors) */}
      {errors.general && (
        <div
          id="signup-error-banner"
          role="alert"
          className="mb-5 p-3.5 rounded-lg bg-red-950/40 border border-red-500/50 flex items-start gap-2.5 text-red-400 text-sm animate-shake"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-500" />
          <span className="leading-snug">{errors.general}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 1: Registration Form                                           */}
      {/* =================================================================== */}
      {currentStep === 1 && (
        <form onSubmit={handleStep1Submit} noValidate className="space-y-4">
          <div className="text-center mb-5">
            <h2 className="text-2xl font-display font-bold text-white tracking-wide">
              JOIN THE <span className="text-[#ff5500]">LEGENDS</span>
            </h2>
            <p className="text-sm text-neutral-400 mt-1">
              Create your competitive esports profile
            </p>
          </div>

          {/* Full Name */}
          <div>
            <label
              htmlFor="signup-name"
              className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5"
            >
              Full Name *
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="Alex Morgan"
                className={`w-full bg-[#121215] text-white pl-10 pr-4 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                  errors.name
                    ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40 focus:shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                    : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40 focus:shadow-[0_0_15px_rgba(255,85,0,0.3)]"
                }`}
              />
            </div>
            {errors.name && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {errors.name}
              </p>
            )}
          </div>

          {/* Email Address */}
          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5"
            >
              Email Address *
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="striker@phoenixlegends.gg"
                className={`w-full bg-[#121215] text-white pl-10 pr-4 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                  errors.email
                    ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40 focus:shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                    : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40 focus:shadow-[0_0_15px_rgba(255,85,0,0.3)]"
                }`}
              />
            </div>
            {errors.email && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {errors.email}
              </p>
            )}
          </div>

          {/* WhatsApp Contact */}
          <div>
            <label
              htmlFor="signup-whatsapp"
              className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5"
            >
              WhatsApp Number *
            </label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input
                id="signup-whatsapp"
                type="tel"
                autoComplete="tel"
                value={whatsapp}
                onChange={(e) => {
                  setWhatsapp(e.target.value);
                  if (errors.whatsapp)
                    setErrors((prev) => ({ ...prev, whatsapp: undefined }));
                }}
                placeholder="+1 555 123 4567"
                className={`w-full bg-[#121215] text-white pl-10 pr-4 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                  errors.whatsapp
                    ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40 focus:shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                    : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40 focus:shadow-[0_0_15px_rgba(255,85,0,0.3)]"
                }`}
              />
            </div>
            <p className="text-[11px] text-neutral-500 mt-1">
              Required for instant match bracket alerts and coordinator check-ins.
            </p>
            {errors.whatsapp && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {errors.whatsapp}
              </p>
            )}
          </div>

          {/* Game ID */}
          <div>
            <label
              htmlFor="signup-game-id"
              className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5"
            >
              Game ID (PSN / Xbox / Steam) *
            </label>
            <div className="relative">
              <Gamepad2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input
                id="signup-game-id"
                type="text"
                value={gameId}
                onChange={(e) => {
                  setGameId(e.target.value);
                  if (errors.game_id)
                    setErrors((prev) => ({ ...prev, game_id: undefined }));
                }}
                placeholder="PSN: PhoenixStriker99"
                className={`w-full bg-[#121215] text-white pl-10 pr-4 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                  errors.game_id
                    ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40 focus:shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                    : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40 focus:shadow-[0_0_15px_rgba(255,85,0,0.3)]"
                }`}
              />
            </div>
            {errors.game_id && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {errors.game_id}
              </p>
            )}
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="signup-password"
              className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5"
            >
              Password *
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password)
                    setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                placeholder="At least 6 characters"
                className={`w-full bg-[#121215] text-white pl-10 pr-11 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                  errors.password
                    ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40 focus:shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                    : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40 focus:shadow-[0_0_15px_rgba(255,85,0,0.3)]"
                }`}
              />
              <button
                type="button"
                id="signup-toggle-password-visibility"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors"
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

          {/* Staff Invite Code (Optional) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="signup-staff-invite-code"
                className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider"
              >
                Staff Invite Code (Optional)
              </label>
              <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">
                Admin / Executive
              </span>
            </div>
            <div className="relative">
              <ShieldCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input
                id="signup-staff-invite-code"
                type="text"
                autoComplete="off"
                value={secretRoleCode}
                onChange={(e) => setSecretRoleCode(e.target.value)}
                placeholder="Enter secret code if assigned staff role"
                className="w-full bg-[#121215] text-white pl-10 pr-4 py-2.5 rounded-lg border border-[#23232a] text-sm transition-all focus:outline-none focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40 focus:shadow-[0_0_15px_rgba(255,85,0,0.3)]"
              />
            </div>
            <p className="text-[11px] text-neutral-500 mt-1">
              Leave blank if registering as an esports competitor/player.
            </p>
          </div>

          {/* Submit Button with Framer Motion Hover Scale & Football Spinner */}
          <motion.button
            type="submit"
            id="signup-step1-submit-btn"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.98 }}
            disabled={isSubmitting}
            className="w-full mt-2 py-3 px-4 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] hover:to-[#ff3311] text-white font-display font-semibold text-sm tracking-wider uppercase transition-all shadow-lg shadow-orange-950/40 hover:shadow-orange-900/60 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <LoadingSpinner size="sm" variant="football" />
                CREATING ACCOUNT...
              </>
            ) : (
              <>
                CONTINUE TO VERIFY
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </motion.button>

          {/* Switch to Login Link */}
          {onSwitchToLogin && (
            <p className="text-center text-xs text-neutral-400 pt-2">
              Already have an account?{" "}
              <button
                type="button"
                id="signup-switch-to-login-btn"
                onClick={onSwitchToLogin}
                className="text-[#ff5500] hover:text-[#ff7722] font-semibold underline underline-offset-2 transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </p>
          )}
        </form>
      )}

      {/* =================================================================== */}
      {/* STEP 2: 6-Digit OTP Verification                                    */}
      {/* =================================================================== */}
      {currentStep === 2 && (
        <form onSubmit={handleVerifyOtp} noValidate className="space-y-5">
          <div className="text-center mb-4">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-orange-500/10 border border-orange-500/30 text-[#ff5500] mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-display font-bold text-white tracking-wide">
              VERIFY YOUR EMAIL
            </h2>
            <p className="text-sm text-neutral-400 mt-1">
              We sent a 6-digit verification code to:
            </p>
            <p className="text-sm font-semibold text-[#ff5500] mt-0.5">{email}</p>
            <p className="text-xs text-amber-300/90 mt-2 bg-amber-950/30 border border-amber-500/30 rounded-lg px-3 py-1.5 inline-block">
              Didn&apos;t see it in Inbox? Please check your <strong>Spam / Junk</strong> folder!
            </p>
          </div>

          {/* Notification Alert */}
          {otpDispatchedMsg && (
            <div className="p-3 rounded-lg bg-orange-950/30 border border-orange-500/30 text-orange-300 text-xs flex items-center gap-2">
              <Flame className="w-4 h-4 flex-shrink-0 text-[#ff5500]" />
              <span>{otpDispatchedMsg}</span>
            </div>
          )}

          {/* 6 Discrete OTP Input Boxes */}
          <div>
            <label
              htmlFor="otp-input-0"
              className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider text-center mb-3"
            >
              Enter 6-Digit Verification Code *
            </label>
            <div className="flex justify-center items-center gap-2 sm:gap-3">
              {otpValues.map((digit, index) => (
                <input
                  key={index}
                  id={`otp-input-${index}`}
                  ref={(el) => {
                    otpInputRefs.current[index] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  onPaste={handleOtpPaste}
                  aria-label={`Digit ${index + 1}`}
                  className={`w-11 h-13 sm:w-12 sm:h-14 text-center font-display font-bold text-xl sm:text-2xl bg-[#121215] text-white rounded-lg border transition-all focus:outline-none ${
                    errors.otp
                      ? "border-red-500 text-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                      : digit
                      ? "border-[#ff5500] text-[#ff5500] shadow-sm shadow-orange-500/30"
                      : "border-[#23232a] focus:border-[#ff5500] focus:ring-1 focus:ring-[#ff5500]"
                  }`}
                />
              ))}
            </div>
            {errors.otp && (
              <p className="text-xs text-red-400 mt-2 text-center flex items-center justify-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {errors.otp}
              </p>
            )}
          </div>

          {/* Verify Button with Framer Motion Hover Scale */}
          <motion.button
            type="submit"
            id="signup-verify-otp-btn"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.98 }}
            disabled={isSubmitting || otpValues.join("").length !== 6}
            className="w-full py-3 px-4 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] hover:to-[#ff3311] text-white font-display font-semibold text-sm tracking-wider uppercase transition-all shadow-lg shadow-orange-950/40 hover:shadow-orange-900/60 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <LoadingSpinner size="sm" variant="football" />
                VERIFYING CODE...
              </>
            ) : (
              <>
                VERIFY & COMPLETE
                <CheckCircle2 className="w-4 h-4" />
              </>
            )}
          </motion.button>

          {/* Resend and Back Actions */}
          <div className="flex items-center justify-between text-xs pt-1 text-neutral-400">
            <button
              type="button"
              id="signup-back-to-step1-btn"
              onClick={() => setCurrentStep(1)}
              className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to edit
            </button>

            <button
              type="button"
              id="signup-resend-otp-btn"
              disabled={resendCooldown > 0 || isSubmitting}
              onClick={handleResendOtp}
              className="text-[#ff5500] hover:text-[#ff7722] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {resendCooldown > 0
                ? `Resend in ${resendCooldown}s`
                : "Resend Code"}
            </button>
          </div>
        </form>
      )}

      {/* =================================================================== */}
      {/* STEP 3: Verification Success                                        */}
      {/* =================================================================== */}
      {currentStep === 3 && (
        <div className="text-center py-6 space-y-4 animate-fade-in">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-500/10 border border-green-500/40 text-green-400 mb-2">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-display font-bold text-white tracking-wide">
            ACCOUNT VERIFIED!
          </h2>
          <p className="text-sm text-neutral-300 max-w-xs mx-auto">
            Welcome to <span className="text-[#ff5500] font-semibold">Phoenix Legends</span>.
            Your esports competitor account is active and verified.
          </p>
          <div className="pt-4">
            {onSwitchToLogin && (
              <motion.button
                type="button"
                id="signup-success-signin-btn"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.98 }}
                onClick={onSwitchToLogin}
                className="w-full py-3 px-4 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white font-display font-semibold text-sm tracking-wider uppercase transition-all cursor-pointer shadow-lg shadow-orange-950/40"
              >
                PROCEED TO SIGN IN
              </motion.button>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default SignupForm;
