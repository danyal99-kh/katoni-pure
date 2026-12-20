"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { User, Lock, ArrowRight, Mail, AlertCircle } from "lucide-react";
import { adminLogin } from "@/lib/api/admin";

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
    } catch (err: any) {
      const raw = err?.response?.data?.error;
      const firstError = (value: any): string => {
        if (!value) return "";
        if (typeof value === "string") return value;
        if (Array.isArray(value)) return String(value[0] ?? "");
        if (typeof value === "object") return firstError(Object.values(value)[0]);
        return String(value);
      };
      setError(
        firstError(raw) ||
        err?.response?.data?.detail ||
        err?.message ||
        "شماره موبایل یا رمز عبور اشتباه است."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#090D18] px-4">
      <div className="w-full max-w-md bg-[#101B35] rounded-xl border border-[#1B2944] p-8 shadow-2xl">
        <div className="flex flex-col items-center gap-2 mb-8">
          <Image
            src="/assets/logo-katoni.png"
            alt="KATONI PURE"
            width={120}
            height={120}
            className="h-16 w-auto object-contain"
          />
          <h1 className="text-2xl font-bold text-[#FFFFFF]">ورود به پنل مدیریت</h1>
          <p className="text-[#A7B1C5] text-xs font-medium tracking-wide">
            KATONI PURE — MOVE BEYOND LIMITS
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-lg bg-[#263B61]/10 border border-[#263B61]/30 text-[#FFFFFF]/90 text-sm flex items-center gap-2">
            <AlertCircle size={16} strokeWidth={2} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[#FFFFFF]/80 mb-2">
              شماره موبایل
            </label>
            <div className="relative">
              <User size={18} strokeWidth={2} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#A7B1C5]" />
              <input
                type="tel"
                dir="ltr"
                className="w-full pl-9 pr-4 py-3 bg-[#090D18] border border-[#263B61] rounded-lg text-[#FFFFFF] focus:border-[#4DA3FF] focus:outline-none transition text-sm"
                placeholder="۰۹۱۲۰۰۰۰۰۰۰"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#FFFFFF]/80 mb-2">
              رمز عبور
            </label>
            <div className="relative">
              <Lock size={18} strokeWidth={2} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#A7B1C5]" />
              <input
                type="password"
                className="w-full pl-9 pr-4 py-3 bg-[#090D18] border border-[#263B61] rounded-lg text-[#FFFFFF] focus:border-[#4DA3FF] focus:outline-none transition text-sm"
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
            className="w-full py-3 bg-[#4DA3FF] text-[#090D18] font-bold rounded-lg uppercase tracking-wider text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#6FB5FF] transition"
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

        <div className="mt-8 pt-6 border-t border-[#1B2944] text-center">
          <p className="text-xs text-[#9AA6BA]">
            ورود به حساب کاربری مدیر سیستم KATONI PURE
          </p>
        </div>
      </div>
    </div>
  );
}