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
    <div className="min-h-screen flex items-center justify-center bg-[#1D2430] px-4">
      <div className="w-full max-w-md bg-[#2B3544] rounded-xl border border-[#3C4A60] p-8 shadow-2xl">
        <div className="flex flex-col items-center gap-2 mb-8">
          <Image
            src="/assets/logo-katoni.png"
            alt="KATONI PURE"
            width={120}
            height={120}
            className="h-16 w-auto object-contain"
          />
          <h1 className="text-2xl font-bold text-[#FFFFFF]">ورود به پنل مدیریت</h1>
          <p className="text-[#C8D2E1] text-xs font-medium tracking-wide">
            KATONI PURE — MOVE BEYOND LIMITS
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-lg bg-[#44536D]/10 border border-[#44536D]/30 text-[#FFFFFF]/92 text-sm flex items-center gap-2">
            <AlertCircle size={16} strokeWidth={2} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[#FFFFFF]/85 mb-2">
              شماره موبایل
            </label>
            <div className="relative">
              <User size={18} strokeWidth={2} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#C8D2E1]" />
              <input
                type="tel"
                dir="ltr"
                className="w-full pl-9 pr-4 py-3 bg-[#1D2430] border border-[#44536D] rounded-lg text-[#FFFFFF] focus:border-[#4DA3FF] focus:outline-none transition text-sm"
                placeholder="۰۹۱۲۰۰۰۰۰۰۰"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#FFFFFF]/85 mb-2">
              رمز عبور
            </label>
            <div className="relative">
              <Lock size={18} strokeWidth={2} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#C8D2E1]" />
              <input
                type="password"
                className="w-full pl-9 pr-4 py-3 bg-[#1D2430] border border-[#44536D] rounded-lg text-[#FFFFFF] focus:border-[#4DA3FF] focus:outline-none transition text-sm"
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
            className="w-full py-3 bg-[#4DA3FF] text-[#0F1724] font-bold rounded-lg uppercase tracking-wider text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#6FB5FF] transition"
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

        <div className="mt-8 pt-6 border-t border-[#3C4A60] text-center">
          <p className="text-xs text-[#B8C4D5]">
            ورود به حساب کاربری مدیر سیستم KATONI PURE
          </p>
        </div>
      </div>
    </div>
  );
}