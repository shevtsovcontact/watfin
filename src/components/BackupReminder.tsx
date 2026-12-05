import { useEffect } from "react";

import { getSetting } from "../db/settings";
import { useToast } from "./Toast";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

let shownThisSession = false;

export default function BackupReminder({ ready }: { ready: boolean }) {
  const toast = useToast();

  useEffect(() => {
    if (!ready || shownThisSession) return;
    const t = setTimeout(() => {
      getSetting("last_backup_at")
        .then((raw) => {
          if (shownThisSession) return;
          const last = raw ? Date.parse(raw) : null;
          if (
            last != null &&
            !Number.isNaN(last) &&
            Date.now() - last < THIRTY_DAYS_MS
          ) {
            return;
          }
          shownThisSession = true;
          toast.show(
            "Давно не было экспорта бэкапа — загляни в Настройки → Данные",
            "info"
          );
        })
        .catch(() => {});
    }, 3000);
    return () => clearTimeout(t);
  }, [ready, toast]);

  return null;
}
