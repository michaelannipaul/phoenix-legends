"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { authApi, formatErrorMessage } from "@/lib/apiClient";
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
  ShieldCheck,
  RotateCw,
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
  captcha?: string;
  general?: string;
}

export const SignupForm: React.FC<SignupFormProps> = ({
  onSuccess,
  onSwitchToLogin,
}) => {
  const { signup } = useAuth();

  // State: 1 = Registration + Captcha, 3 = Complete
  const [currentStep, setCurrentStep] = useState<1 | 3>(1);

  // Form Fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [primaryGame, setPrimaryGame] = useState<"fc" | "pes" | "both">("fc");
  const [fcGameId, setFcGameId] = useState("");
  const [pesGameId, setPesGameId] = useState("");
  const [password, setPassword] = useState("");
  const [secretRoleCode, setSecretRoleCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Captcha State
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaSvg, setCaptchaSvg] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);

  // UI & Loading States
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadCaptcha = useCallback(async () => {
    setLoadingCaptcha(true);
    try {
      const challenge = await authApi.getCaptcha();
      setCaptchaToken(challenge.captcha_token);
      setCaptchaSvg(challenge.captcha_svg);
      setCaptchaAnswer("");
    } catch {
      setErrors((prev) => ({ ...prev, captcha: "Could not load Captcha. Please retry." }));
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  useEffect(() => {
    loadCaptcha();
  }, [loadCaptcha]);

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
    if (primaryGame === "fc" && !fcGameId.trim()) {
      newErrors.game_id = "EA Sports FC ID / UID is required.";
    } else if (primaryGame === "pes" && !pesGameId.trim()) {
      newErrors.game_id = "eFootball (PES) Konami / Owner ID is required.";
    } else if (primaryGame === "both" && (!fcGameId.trim() || !pesGameId.trim())) {
      newErrors.game_id = "Please enter both your EA FC ID and eFootball Konami ID.";
    }

    // 5. Password validation
    if (!password) {
      newErrors.password = "Password is required.";
    } else if (password.length < 6) {
      newErrors.password = "Password must be at least 6 characters long.";
    }

    // 6. Captcha validation
    if (!captchaAnswer.trim()) {
      newErrors.captcha = "Please enter the Captcha code shown above.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // =========================================================================
  // Submission: Call POST /api/auth/signup with Captcha
  // =========================================================================
  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      const gameProfilesPayload: Record<string, { game_id: string }> = {};
      if ((primaryGame === "fc" || primaryGame === "both") && fcGameId.trim()) {
        gameProfilesPayload.fc = { game_id: fcGameId.trim() };
      }
      if ((primaryGame === "pes" || primaryGame === "both") && pesGameId.trim()) {
        gameProfilesPayload.pes = { game_id: pesGameId.trim() };
      }
      const primaryId =
        primaryGame === "pes"
          ? pesGameId.trim()
          : fcGameId.trim() || pesGameId.trim();

      await signup({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        whatsapp: whatsapp.trim(),
        game_id: primaryId,
        primary_game: primaryGame,
        game_profiles: gameProfilesPayload,
        password,
        secret_role_code: secretRoleCode.trim() || undefined,
        captcha_token: captchaToken,
        captcha_answer: captchaAnswer.trim(),
      });

      setCurrentStep(3);
      if (onSuccess) {
        setTimeout(() => {
          onSuccess();
        }, 1200);
      }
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
        if (detail.toLowerCase().includes("captcha")) {
          setErrors({ captcha: detail });
        } else if (detail.toLowerCase().includes("email")) {
          setErrors({ email: detail });
        } else if (detail.toLowerCase().includes("whatsapp") || detail.toLowerCase().includes("phone")) {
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
      loadCaptcha();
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
              ? "Human Verification & Registration"
              : "Registration Complete"}
          </span>
          <span className="text-xs font-semibold text-[#ff5500]">
            {currentStep === 1 ? "Ready" : "100%"}
          </span>
        </div>
        <div className="w-full bg-[#1e1e24] h-1.5 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#ff5500] to-[#ff2200] transition-all duration-500 rounded-full"
            style={{
              width: currentStep === 1 ? "65%" : "100%",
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

          {/* Games & Game IDs */}
          <div className="space-y-3 rounded-xl border border-[#23232a] bg-[#101014] p-3.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                Which Game(s) Do You Play? *
              </label>
              <span className="text-[10px] text-neutral-500">You can add more later</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "fc", label: "EA Sports FC" },
                  { key: "pes", label: "eFootball (PES)" },
                  { key: "both", label: "Both FC & PES" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setPrimaryGame(opt.key);
                    if (errors.game_id) setErrors((prev) => ({ ...prev, game_id: undefined }));
                  }}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                    primaryGame === opt.key
                      ? "bg-[#ff5500]/20 border-[#ff5500] text-white shadow-[0_0_12px_rgba(255,85,0,0.25)]"
                      : "bg-[#16161d] border-[#262632] text-neutral-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {(primaryGame === "fc" || primaryGame === "both") && (
              <div>
                <label
                  htmlFor="signup-fc-game-id"
                  className="block text-[11px] font-semibold text-cyan-300 uppercase tracking-wider mb-1"
                >
                  EA Sports FC ID / UID *
                </label>
                <div className="relative">
                  <Gamepad2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    id="signup-fc-game-id"
                    type="text"
                    value={fcGameId}
                    onChange={(e) => {
                      setFcGameId(e.target.value);
                      if (errors.game_id) setErrors((prev) => ({ ...prev, game_id: undefined }));
                    }}
                    placeholder="e.g. PhoenixFC99 or 53755882867"
                    className={`w-full bg-[#121215] text-white pl-10 pr-4 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                      errors.game_id
                        ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40"
                        : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40"
                    }`}
                  />
                </div>
              </div>
            )}

            {(primaryGame === "pes" || primaryGame === "both") && (
              <div>
                <label
                  htmlFor="signup-pes-game-id"
                  className="block text-[11px] font-semibold text-amber-300 uppercase tracking-wider mb-1"
                >
                  eFootball (PES) Konami / Owner ID *
                </label>
                <div className="relative">
                  <Gamepad2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    id="signup-pes-game-id"
                    type="text"
                    value={pesGameId}
                    onChange={(e) => {
                      setPesGameId(e.target.value);
                      if (errors.game_id) setErrors((prev) => ({ ...prev, game_id: undefined }));
                    }}
                    placeholder="e.g. ASAA-123-456-789"
                    className={`w-full bg-[#121215] text-white pl-10 pr-4 py-2.5 rounded-lg border text-sm transition-all focus:outline-none ${
                      errors.game_id
                        ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/40"
                        : "border-[#23232a] focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/40"
                    }`}
                  />
                </div>
              </div>
            )}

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

          {/* Human Verification (Captcha) */}
          <div className="p-3.5 rounded-xl bg-[#101016] border border-[#252532] space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="signup-captcha-input"
                className="text-xs font-semibold text-neutral-300 uppercase tracking-wider flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#ff5500]" />
                <span>Human Verification (Captcha) *</span>
              </label>
              <button
                type="button"
                onClick={loadCaptcha}
                disabled={loadingCaptcha}
                className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RotateCw className={`w-3 h-3 ${loadingCaptcha ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="rounded-lg border border-[#2b2b3a] bg-[#0d0d14] p-1 flex items-center justify-center min-w-[196px] min-h-[58px]">
                {captchaSvg ? (
                  <div
                    dangerouslySetInnerHTML={{ __html: captchaSvg }}
                    aria-label="Captcha challenge image"
                  />
                ) : (
                  <span className="text-xs text-neutral-500">Loading Captcha...</span>
                )}
              </div>

              <input
                id="signup-captcha-input"
                type="text"
                required
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={10}
                value={captchaAnswer}
                onChange={(e) => {
                  setCaptchaAnswer(e.target.value);
                  if (errors.captcha) setErrors((prev) => ({ ...prev, captcha: undefined }));
                }}
                placeholder="Case-sensitive code"
                className={`w-full bg-[#121215] text-white px-3.5 py-2.5 rounded-lg border text-sm font-mono font-bold tracking-widest transition-all focus:outline-none focus:ring-2 ${
                  errors.captcha
                    ? "border-red-500/70 focus:ring-red-500/30"
                    : "border-[#23232a] focus:border-[#ff5500] focus:ring-[#ff5500]/40"
                }`}
              />
            </div>

            {errors.captcha && (
              <p className="text-xs text-red-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {errors.captcha}
              </p>
            )}
          </div>

          {/* Submit Button */}
          <motion.button
            type="submit"
            id="signup-step1-submit-btn"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.98 }}
            disabled={isSubmitting || loadingCaptcha}
            className="w-full mt-2 py-3 px-4 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] hover:to-[#ff3311] text-white font-display font-semibold text-sm tracking-wider uppercase transition-all shadow-lg shadow-orange-950/40 hover:shadow-orange-900/60 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <LoadingSpinner size="sm" variant="football" />
                CREATING ACCOUNT...
              </>
            ) : (
              <>
                VERIFY &amp; CREATE ACCOUNT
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
