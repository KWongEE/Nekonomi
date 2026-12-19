"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteMeal } from "./actions";

export function DeleteMealButton({ mealId, mealName }: { mealId: string; mealName: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${mealName}" from your meal log?`)) return;
    setDeleting(true);
    try {
      await deleteMeal(mealId);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={deleting}
      aria-label={`Delete ${mealName}`}
      className="rounded-lg px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-800 hover:text-red-400 disabled:opacity-50"
    >
      {deleting ? "…" : "✕"}
    </button>
  );
}
