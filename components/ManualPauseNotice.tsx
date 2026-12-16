"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocalizedText } from "@/components/LanguageProvider";

export default function ManualPauseNotice({
  reason,
  reopenAt,
}: {
  reason: string | null;
  reopenAt: string | null;
}) {
  const getRemaining = useCallback(
    () => reopenAt ? Math.max(0, new Date(reopenAt).getTime() - Date.now()) : 0,
    [reopenAt],
  );
  const [remaining, setRemaining] = useState(getRemaining);
  const text = useLocalizedText();

  useEffect(() => {
    const timer = window.setInterval(() => setRemaining(getRemaining()), 1000);
    return () => window.clearInterval(timer);
  }, [getRemaining]);

  const totalMinutes = Math.ceil(remaining / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const countdown = hours > 0 ? `${hours} ${text("hours", "ម៉ោង")} ${minutes} ${text("minutes", "នាទី")}` : `${Math.max(1, minutes)} ${text("minutes", "នាទី")}`;

  return (
    <div className="mt-3 rounded-xl border border-fox-primary/30 bg-fox-primary/10 px-4 py-3 text-sm text-fox-text">
      <p className="font-semibold">{text("Orders are temporarily paused", "ការបញ្ជាទិញត្រូវបានផ្អាកជាបណ្តោះអាសន្ន")}</p>
      {reason && <p className="mt-1 text-fox-muted">{text("Reason", "មូលហេតុ")}: {reason}</p>}
      <p className="mt-1 text-fox-primary">{text("We expect to reopen in", "នឹងពិនិត្យបើកវិញក្នុង")} {countdown}.</p>
    </div>
  );
}
