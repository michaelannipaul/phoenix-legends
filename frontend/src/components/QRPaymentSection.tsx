"use client";

import React, { useEffect, useState } from "react";
import { paymentApi } from "@/lib/apiClient";
import { PaymentQRInfo } from "@/types";
import { QrCode, Upload, Image as ImageIcon, AlertCircle, ShieldCheck, UserCheck } from "lucide-react";

interface QRPaymentSectionProps {
  entryFee: number;
  screenshotFile: File | null;
  onScreenshotChange: (file: File | null) => void;
  paymentReference: string;
  onPaymentReferenceChange: (val: string) => void;
  error?: string;
}

export const QRPaymentSection: React.FC<QRPaymentSectionProps> = ({
  entryFee,
  screenshotFile,
  onScreenshotChange,
  paymentReference,
  onPaymentReferenceChange,
  error,
}) => {
  const [qrInfo, setQrInfo] = useState<PaymentQRInfo | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    paymentApi
      .getPaymentQr()
      .then((data) => {
        if (active) setQrInfo(data);
      })
      .catch(() => {
        if (active) setQrInfo({ has_qr: false, recipient_name: "Shilton Naskar" });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!screenshotFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(screenshotFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshotFile]);

  const qrImageSrc = qrInfo?.has_qr
    ? paymentApi.getPaymentQrImageUrl(Date.now())
    : "/payment-qr.png";
  const recipientName = qrInfo?.recipient_name || "Shilton Naskar";

  return (
    <div className="p-4 sm:p-5 rounded-xl bg-gradient-to-br from-emerald-950/30 via-[#12121a] to-[#0f1016] border border-emerald-500/40 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 text-emerald-300 font-display font-bold text-xs uppercase tracking-wider">
          <QrCode className="w-4 h-4 text-emerald-400" />
          <span>QR Payment &amp; Screenshot Verification</span>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-xs font-black text-emerald-300 font-display">
          PAY ₹{entryFee.toLocaleString("en-IN")}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        {/* Left: Clean QR Image + Recipient Name Only */}
        <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-[#0a0a0e] border border-[#22222e] space-y-3">
          <div className="p-2.5 bg-white rounded-xl shadow-md">
            <img
              src={qrImageSrc}
              alt={`Payment QR for ${recipientName}`}
              className="w-44 h-44 object-contain"
            />
          </div>

          <div className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#15151e] border border-[#272736] text-xs">
            <UserCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span className="text-neutral-400">Recipient:</span>
            <span className="font-bold text-white truncate">{recipientName}</span>
          </div>
        </div>

        {/* Right: Screenshot Upload & UTR */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-neutral-200 uppercase tracking-wider mb-1">
              Upload Payment Screenshot *
            </label>
            <p className="text-[11px] text-neutral-400 mb-2">
              Pay ₹{entryFee.toLocaleString("en-IN")} to <strong className="text-white">{recipientName}</strong> and upload your payment screenshot below (PNG/JPG/WEBP, max 5 MB).
            </p>

            {previewUrl ? (
              <div className="p-2.5 rounded-lg bg-[#14141d] border border-emerald-500/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-emerald-300 font-semibold truncate flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 flex-shrink-0" />
                    {screenshotFile?.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onScreenshotChange(null)}
                    className="text-[11px] font-bold text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <img
                  src={previewUrl}
                  alt="Payment screenshot preview"
                  className="max-h-36 w-full object-contain rounded border border-[#262634] bg-black/50"
                />
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl bg-[#14141d] hover:bg-[#1a1a26] border border-dashed border-emerald-500/40 text-xs text-neutral-300 cursor-pointer transition-colors">
                <Upload className="w-5 h-5 text-emerald-400" />
                <span className="font-semibold">Click to Upload Payment Screenshot</span>
                <span className="text-[10px] text-neutral-500">Required for paid entry verification</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (f.size > 5 * 1024 * 1024) {
                      alert("Screenshot must be 5 MB or smaller.");
                      return;
                    }
                    onScreenshotChange(f);
                    e.target.value = "";
                  }}
                />
              </label>
            )}

            {error && (
              <p className="mt-1.5 text-[11px] text-red-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {error}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-1">
              UTR / Transaction Reference ID (Optional)
            </label>
            <input
              type="text"
              value={paymentReference}
              onChange={(e) => onPaymentReferenceChange(e.target.value)}
              placeholder="e.g. 429812345678"
              maxLength={120}
              className="w-full bg-[#15151d] text-white px-3 py-2 rounded-lg border border-[#2a2a36] text-xs focus:outline-none focus:border-emerald-500 placeholder:text-neutral-500"
            />
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 pt-2 border-t border-emerald-500/20 text-[11px] text-neutral-300">
        <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
        <span>
          Your slot will remain <strong className="text-amber-300">Pending Verification</strong> until an Admin verifies your payment screenshot and approves your entry.
        </span>
      </div>
    </div>
  );
};

export default QRPaymentSection;
