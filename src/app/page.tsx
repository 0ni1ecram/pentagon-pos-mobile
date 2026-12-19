"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Delete, ShieldCheck } from "lucide-react";
import { SparkMark } from "@/components/SparkMark";

export default function LoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user?.role === "Admin") {
          router.replace("/admin");
        } else {
          setChecking(false);
        }
      })
      .catch(() => setChecking(false));
  }, [router]);

  const submitPin = useCallback(
    async (value: string) => {
      if (value.length !== 4 || loading) return;
      setLoading(true);
      setError("");
      try {
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: value }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Invalid PIN");
          setPin("");
          setLoading(false);
          return;
        }
        if (data.user.role !== "Admin") {
          setError("Signed in as " + data.user.role + ". Admin PIN required for Admin Panel.");
          setPin("");
          setLoading(false);
          return;
        }
        router.replace("/admin");
      } catch {
        setError("Network error. Please try again.");
        setPin("");
        setLoading(false);
      }
    },
    [loading, router]
  );

  const pressDigit = (d: string) => {
    if (pin.length >= 4 || loading) return;
    setError("");
    setPin((prev) => prev + d);
  };

  const pressBackspace = () => {
    if (loading) return;
    setError("");
    setPin((prev) => prev.slice(0, -1));
  };

  if (checking) {
    return (
      <main className="max-w-[430px] mx-auto min-h-screen bg-wm-blue flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="max-w-[430px] mx-auto min-h-screen bg-wm-bg sm:border-x sm:border-gray-200 flex flex-col">
      {/* Walmart-style Royal Blue Header */}
      <header className="bg-wm-blue text-white px-5 pt-10 pb-14 rounded-b-[28px] shadow-md">
        <div className="flex items-center justify-center gap-1.5">
          <span className="text-2xl font-extrabold tracking-tight">
            Pentagon
          </span>
          <SparkMark size={26} />
        </div>
        <p className="text-center text-blue-100 text-xs mt-1.5 font-medium">
          Mobile Pricelist &amp; Admin Console
        </p>
      </header>

      {/* Elevated White Card */}
      <section className="-mt-8 px-4 flex-1 pb-8">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-card p-5">
          <div className="text-center mb-5">
            <h1 className="text-xl font-bold text-wm-ink">Staff Sign In</h1>
            <p className="text-xs text-wm-muted mt-1">
              Enter your 4-digit Admin PIN
            </p>
          </div>

          {/* PIN Dots */}
          <div className="flex justify-center gap-3.5 mb-4" aria-label="PIN progress">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`w-12 h-12 rounded-full border-2 flex items-center justify-center text-lg font-bold transition-all ${
                  pin[i]
                    ? "bg-wm-blue border-wm-blue text-white scale-105"
                    : "bg-gray-50 border-gray-300 text-transparent"
                }`}
              >
                {pin[i] ? "●" : ""}
              </div>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 px-3 py-2 rounded-xl bg-wm-redSoft text-wm-red text-xs font-medium text-center"
            >
              {error}
            </div>
          )}

          {/* Tactile Keypad */}
          <div className="grid grid-cols-3 gap-2.5 mb-4">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map(
              (key, idx) =>
                key === "" ? (
                  <div key={`empty-${idx}`} />
                ) : key === "del" ? (
                  <button
                    key="del"
                    type="button"
                    onClick={pressBackspace}
                    disabled={loading || pin.length === 0}
                    aria-label="Delete digit"
                    className="h-14 rounded-2xl bg-gray-100 active:bg-gray-200 flex items-center justify-center text-gray-700 disabled:opacity-40"
                  >
                    <Delete size={22} />
                  </button>
                ) : (
                  <button
                    key={key}
                    type="button"
                    onClick={() => pressDigit(key)}
                    disabled={loading}
                    className="h-14 rounded-2xl bg-white border border-gray-200 active:bg-wm-blueSoft active:border-wm-blue text-xl font-bold text-wm-ink transition-colors disabled:opacity-50"
                  >
                    {key}
                  </button>
                )
            )}
          </div>

          {/* Rounded-full Walmart Primary CTA */}
          <button
            type="button"
            onClick={() => submitPin(pin)}
            disabled={pin.length !== 4 || loading}
            className="w-full h-12 rounded-full bg-wm-blue text-white font-bold text-sm active:bg-wm-blueDark disabled:bg-gray-200 disabled:text-gray-400 transition-colors"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>

          {/* 1-tap Demo Helper */}
          <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-wm-muted">
              <ShieldCheck size={14} className="text-wm-green" />
              HttpOnly session · Hashed PINs
            </span>
            <button
              type="button"
              onClick={() => {
                setPin("1234");
                submitPin("1234");
              }}
              className="px-3 py-1.5 rounded-full border border-wm-ink text-wm-ink text-xs font-semibold active:bg-gray-100"
            >
              Demo Admin
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
