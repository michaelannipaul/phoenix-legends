"use client";

import React, { useEffect, useState } from "react";
import { paymentApi, formatErrorMessage } from "@/lib/apiClient";
import { QrCode, Upload, Trash2, Save, CheckCircle2, AlertCircle } from "lucide-react";

export const AdminPaymentQrManager: React.FC = () => {
  const [hasQr, setHasQr] = useState(false);
  const [recipientName, setRecipientName] = useState("Shilton Naskar");
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cacheBust, setCacheBust] = useState<number>(Date.now());
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadQr = async () => {
    try {
      const data = await paymentApi.getPaymentQr();
      setHasQr(data.has_qr);
      setRecipientName(data.recipient_name || "Shilton Naskar");
      setCacheBust(Date.now());
    } catch {
      // ignore initial load error
    }
  };

  useEffect(() => {
    loadQr();
  }, []);

  useEffect(() => {
    if (!qrFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(qrFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [qrFile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await paymentApi.updatePaymentQr({
        file: qrFile,
        recipientName,
      });
      setHasQr(res.has_qr);
      setQrFile(null);
      setCacheBust(Date.now());
      setMsg("Payment QR & Recipient Name saved!");
    } catch (error) {
      setErr(formatErrorMessage(error, "Failed to update payment QR settings."));
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveQr = async () => {
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      await paymentApi.deletePaymentQr();
      setHasQr(false);
      setQrFile(null);
      setMsg("Payment QR image removed.");
    } catch (error) {
      setErr(formatErrorMessage(error, "Failed to remove QR image."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="p-5 rounded-xl border border-[#262634] bg-[#121218] space-y-4"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="text-sm font-display font-bold uppercase tracking-wider text-white">
              Official Payment QR &amp; UPI Settings
            </h3>
            <p className="text-[11px] text-neutral-400">
              Shown to players registering for paid tournaments (entry fee &gt; ₹0).
            </p>
          </div>
        </div>
        {hasQr && (
          <button
            type="button"
            onClick={handleRemoveQr}
            disabled={saving}
            className="px-2.5 py-1 rounded-lg bg-red-950/50 hover:bg-red-900/60 border border-red-500/40 text-red-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Remove QR Image
          </button>
        )}
      </div>

      {msg && (
        <div className="p-2.5 rounded-lg bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="p-2.5 rounded-lg bg-red-950/40 border border-red-500/40 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{err}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
        <div className="flex flex-col items-center gap-2.5 p-3 rounded-xl bg-[#0c0c10] border border-[#22222c]">
          {previewUrl ? (
            <div className="p-2 bg-white rounded-lg">
              <img src={previewUrl} alt="New QR preview" className="w-36 h-36 object-contain" />
            </div>
          ) : (
            <div className="p-2 bg-white rounded-lg">
              <img
                src={hasQr ? paymentApi.getPaymentQrImageUrl(cacheBust) : "/payment-qr.png"}
                alt="Active Payment QR"
                className="w-36 h-36 object-contain"
              />
            </div>
          )}

          <label className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#181824] hover:bg-[#202030] border border-[#2e2e40] text-xs font-semibold text-cyan-300 cursor-pointer transition-colors">
            <Upload className="w-3.5 h-3.5" />
            <span>{qrFile ? "Change Selected QR" : hasQr ? "Replace QR Image" : "Upload QR Image"}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > 5 * 1024 * 1024) {
                  setErr("QR image must be 5 MB or smaller.");
                  return;
                }
                setQrFile(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        <div className="md:col-span-2 space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-1">
              Recipient Name (Who receives the payment)
            </label>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="e.g. Shilton Naskar"
              className="w-full bg-[#181820] text-white px-3 py-2 rounded-lg border border-[#2c2c38] text-xs focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Saving..." : "Save QR & Recipient Name"}</span>
          </button>
        </div>
      </div>
    </form>
  );
};

export default AdminPaymentQrManager;
