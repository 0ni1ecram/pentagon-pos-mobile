"use client";

import type { RequisitionStatus } from "@/lib/types";

const STEPS: { key: RequisitionStatus; label: string }[] = [
  { key: "requested", label: "Requested" },
  { key: "picking", label: "Picking" },
  { key: "dispatched", label: "Dispatched" },
  { key: "received", label: "Received" },
];

export function RequisitionStepper({ status }: { status: RequisitionStatus }) {
  const currentIdx = Math.max(
    0,
    STEPS.findIndex((s) => s.key === status)
  );

  return (
    <div className="w-full pt-2 pb-1">
      <div className="relative flex items-center justify-between">
        <div className="absolute left-3 right-3 top-2.5 h-0.5 bg-gray-200" />
        <div
          className="absolute left-3 top-2.5 h-0.5 bg-wm-blue transition-all"
          style={{
            width: `calc(${(currentIdx / (STEPS.length - 1)) * 100}% - ${
              currentIdx === 0 ? 0 : 24 * (currentIdx / (STEPS.length - 1))
            }px)`,
          }}
        />
        {STEPS.map((step, idx) => {
          const done = idx < currentIdx;
          const active = idx === currentIdx;
          return (
            <div
              key={step.key}
              className="relative z-10 flex flex-col items-center gap-1"
            >
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors ${
                  active
                    ? "bg-white border-wm-blue"
                    : done
                    ? "bg-wm-blue border-wm-blue"
                    : "bg-gray-300 border-gray-300"
                }`}
              >
                {active && <div className="w-2.5 h-2.5 rounded-full bg-wm-blue" />}
                {done && <div className="w-2 h-2 rounded-full bg-white" />}
              </div>
              <span
                className={`text-[10px] font-medium ${
                  active || done ? "text-wm-ink font-semibold" : "text-gray-400"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
