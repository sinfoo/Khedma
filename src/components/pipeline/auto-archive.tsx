"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/kit/toast";
import { useT } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { archiveStale, restoreArchived } from "@/app/actions/applications";

/**
 * Runs the automatic archive once when the board opens with silent applications (counted by the page),
 * then says what moved and offers Undo. Rendering stays read-only: the write is this action.
 */
export function AutoArchive({ count }: { count: number }) {
  const { t } = useT();
  const toast = useToast();
  const ran = useRef(false);
  useEffect(() => {
    if (!count || ran.current) return;
    ran.current = true;
    const m = t.apps2.more.archive;
    void archiveStale().then((r) => {
      if (!r.ok || !r.archived.length) return;
      toast.success(fmt(m.done, { n: r.archived.length }), m.body, {
        label: t.apps2.board.undo,
        onClick: () =>
          restoreArchived(r.archived).then((u) => (u.ok ? toast.info(t.apps2.board.undone) : toast.error(t.common.error, u.error))),
      });
    });
  }, [count, t, toast]);
  return null;
}
