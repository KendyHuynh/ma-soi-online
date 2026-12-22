import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { HostSettings, PresetId, RoleCounts } from '../game/types';
import { RulesGuidePanel } from './RulesGuidePanel';

interface RulesGuideModalProps {
  open: boolean;
  onClose: () => void;
  targetPlayerCount: number;
  roleCounts: RoleCounts;
  hostSettings: HostSettings;
  presetId: PresetId;
}

export function RulesGuideModal({
  open,
  onClose,
  targetPlayerCount,
  roleCounts,
  hostSettings,
  presetId,
}: RulesGuideModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={handleBackdropClick}
      className="app-sheet"
      aria-label="Luật chơi của ván hiện tại"
    >
      <div className="flex flex-col max-h-[88dvh] md:max-h-[86dvh]">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)] bg-[#141b29] sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-8 rounded-full bg-slate-600 md:hidden" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Bảng luật chơi ván hiện tại
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng luật chơi"
            className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto p-3 sm:p-4">
          <RulesGuidePanel
            targetPlayerCount={targetPlayerCount}
            roleCounts={roleCounts}
            hostSettings={hostSettings}
            presetId={presetId}
            collapsible={false}
            defaultExpanded
            isOpen={open}
          />
        </div>
      </div>
    </dialog>
  );
}
