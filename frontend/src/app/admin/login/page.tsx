"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { User, Lock, ArrowRight, AlertCircle } from "lucide-react";
import { adminLogin } from "@/lib/api/admin";
import { firstErrorMessage, parseApiError } from "@/lib/api-errors";

export default function AdminLogin() {
  const router = useRouter();
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await adminLogin({ mobile, password });
      router.replace("/admin/dashboard");
    } catch (err: unknown) {
      const apiError = parseApiError(err);
      const data = apiError.response?.data;
      const record = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : null;
      setError(
        firstErrorMessage(record?.error) ||
        firstErrorMessage(record?.detail) ||
        apiError.message ||
        "شماره موبایل یا رمز عبور اشتباه است."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="kp-admin-shell flex items-center justify-center px-4 py-10">
      <div className="kp-admin-card w-full max-w-md !p-8 shadow-2xl">
        <div className="mb-8 flex flex-col items-center gap-2">
          <Image
            src="/assets/logo-katoni.png"
            alt="KATONI PURE"
            width={120}
            height={120}
            className="h-16 w-auto object-contain"
          />
          <h1 className="kp-admin-title">ورود به پنل مدیریت</h1>
          <p className="kp-admin-hint">
            KATONI PURE — MOVE BEYOND LIMITS
          </p>
        </div>

        {error && (
          <div className="kp-admin-alert kp-admin-alert-error mb-6" role="alert">
            <AlertCircle size={16} strokeWidth={2} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="kp-admin-label mb-2" htmlFor="admin-mobile">
              شماره موبایل
            </label>
            <div className="relative">
              <User size={18} strokeWidth={2} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C8D2E1]" />
              <input
                id="admin-mobile"
                type="tel"
                dir="ltr"
                className="kp-admin-input !pl-10"
                placeholder="۰۹۱۲۰۰۰۰۰۰۰"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="kp-admin-label mb-2" htmlFor="admin-password">
              رمز عبور
            </label>
            <div className="relative">
              <Lock size={18} strokeWidth={2} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C8D2E1]" />
              <input
                id="admin-password"
                type="password"
                className="kp-admin-input !pl-10"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-block !h-12"
          >
            {loading ? (
              <>
                <ArrowRight size={18} strokeWidth={2} className="animate-spin" />
                ورود...
              </>
            ) : (
              <>
                <ArrowRight size={18} strokeWidth={2} />
                ورود به سیستم
              </>
            )}
          </button>
        </form>

        <div className="mt-8 border-t border-[rgba(200,210,225,0.18)] pt-6 text-center">
          <p className="kp-admin-hint">
            ورود به حساب کاربری مدیر سیستم KATONI PURE
          </p>
        </div>
      </div>
    </div>
  );
}