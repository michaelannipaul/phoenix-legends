"use client";

import React, { useEffect, useState } from "react";
import { paymentApi, formatErrorMessage } from "@/lib/apiClient";
import { X, CheckCircle2, XCircle, Image as ImageIcon, AlertCircle } from "lucide-react";

interface PaymentScreenshotReviewModalProps {
  registrationId: number | null;
  playerName?: string;
  tournamentTitle?: string;
  paymentReference?: string | null;
  paymentStatus?: string;
  onClose: () => void;
  onVerified: () => void;
}

export const PaymentScreenshotReviewModal: React.FC<PaymentScreenshotReviewModalProps> = ({
  registrationId,
  playerName,
  tournamentTitle,
  paymentReference,
  paymentStatus,
  onClose,
  onVerified,
}) => {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!registrationId) return;
    let revoked = false;
    let createdUrl: string | null = null;
    setLoadingImg(true);
    setErr(null);
    paymentApi
      .fetchPaymentScreenshotBlobUrl(registrationId)
      .then((url) => {
        if (revoked) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setImgUrl(url);
      })
      .catch((e) => {
        setErr(formatErrorMessage(e, "No payment screenshot uploaded for this registration."));
      })
      .finally(() => setLoadingImg(false));

    return () => {
      revoked = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
      setImgUrl(null);
    };
  }, [registrationId]);

  if (!registrationId) return null;

  const handleAction = async (action: "approve" | "reject") => {
    setSubmitting(true);
    setErr(null);
    try {
      await paymentApi.verifyRegistrationPayment(registrationId, action, note || undefined);
      onVerified();
      onClose();
    } catch (e) {
      setErr(formatErrorMessage(e, `Failed to ${action} payment.`));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#2b2b38] bg-[#111118] p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#22222e] pb-3">
          <div>
            <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              <span>Verify Payment Screenshot</span>
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              {playerName || "Player"} • {tournamentTitle || `Registration #${registrationId}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#1a1a24] text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between text-xs bg-[#161620] px-3 py-2 rounded-lg border border-[#262634]">
          <span className="text-neutral-400">
            UTR / Ref:{" "}
            <strong className="font-mono text-cyan-300">{paymentReference || "—"}</strong>
          </span>
          <span className="uppercase font-bold text-[10px] px-2 py-0.5 rounded bg-neutral-800 text-neutral-200">
            {paymentStatus || "pending"}
          </span>
        </div>

        <div className="min-h-[220px] max-h-[380px] rounded-xl bg-black/60 border border-[#242432] flex items-center justify-center overflow-hidden p-2">
          {loadingImg ? (
            <span className="text-xs text-neutral-400 animate-pulse">Loading screenshot...</span>
          ) : imgUrl ? (
            <img src={imgUrl} alt="Payment proof" className="max-h-[360px] w-auto object-contain rounded" />
          ) : (
            <div className="text-center text-xs text-neutral-500 p-4">
              <AlertCircle className="w-6 h-6 text-amber-400 mx-auto mb-1.5" />
              {err || "Screenshot unavailable."}
            </div>
          )}
        </div>

        {err && imgUrl && (
          <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-500/40 text-xs text-red-300">
            {err}
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mb-1">
            Admin Note (Optional — shown to player if rejected)
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Verified UTR / Screenshot blurry, please re-upload"
            className="w-full bg-[#181822] text-white px-3 py-2 rounded-lg border border-[#2b2b3a] text-xs focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#22222e]">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleAction("reject")}
            className="px-4 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/50 text-red-300 text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <XCircle className="w-4 h-4" />
            Reject
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleAction("approve")}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            Approve &amp; Grant Access
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentScreenshotReviewModal;
