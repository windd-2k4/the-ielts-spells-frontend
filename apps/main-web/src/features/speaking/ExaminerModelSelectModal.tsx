"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Check, LockSimple, Sparkle, X } from "@phosphor-icons/react";
import {
  EXAMINER_MODELS,
  EXAMINER_UPCOMING_SLOTS,
  getExaminerModelById,
  SHOWCASE_POSE_OPTIONS,
  type ExaminerModelId,
  type Spellie2DPoseKey,
} from "./examinerModels";
import { SpeakingExaminerAvatar } from "./SpeakingExaminerAvatar";
import type { SpellieExaminerState } from "./spellieExaminerState";
import styles from "./ExaminerModelSelectModal.module.css";

interface ExaminerModelSelectModalProps {
  open: boolean;
  selectedModelId: ExaminerModelId;
  onSelectModel: (modelId: ExaminerModelId) => void;
  onClose: () => void;
}

const FAN_TILTS = [-10, -4, 3, 9, 14];
const FAN_DROPS = [14, 4, 2, 6, 16];

/**
 * Full-bleed RPG Character Select Screen (inspired by Dragon Age / Valorant rosters)
 * mounted via portal so fixed viewport sizing is never clipped by parent containers.
 */
export function ExaminerModelSelectModal({
  open,
  selectedModelId,
  onSelectModel,
  onClose,
}: ExaminerModelSelectModalProps) {
  const [mounted, setMounted] = useState(false);
  const [inspectedId, setInspectedId] = useState<ExaminerModelId>(selectedModelId);
  const [previewPose2D, setPreviewPose2D] = useState<Spellie2DPoseKey>("welcome");
  const [previewState3D, setPreviewState3D] = useState<SpellieExaminerState>("idle");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setInspectedId(selectedModelId);
      setPreviewPose2D("welcome");
      setPreviewState3D("idle");
    }
  }, [open, selectedModelId]);

  useEffect(() => {
    if (!open) return;
    const stepRoster = (delta: number) => {
      const index = EXAMINER_MODELS.findIndex((item) => item.id === inspectedId);
      if (index === -1) return;
      const nextIndex = (index + delta + EXAMINER_MODELS.length) % EXAMINER_MODELS.length;
      setInspectedId(EXAMINER_MODELS[nextIndex].id);
      setPreviewPose2D("welcome");
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "ArrowRight") stepRoster(1);
      if (event.key === "ArrowLeft") stepRoster(-1);
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, inspectedId, onClose]);

  if (!open || !mounted) return null;

  const inspected = getExaminerModelById(inspectedId);
  const isCurrentActive = inspected.id === selectedModelId;

  const arenaStyle = {
    "--hero-accent": inspected.accentColor,
    "--hero-secondary": inspected.accentSecondary,
    "--hero-wash": inspected.accentWash,
  } as CSSProperties;

  const stepModel = (delta: number) => {
    const index = EXAMINER_MODELS.findIndex((item) => item.id === inspected.id);
    if (index === -1) return;
    const nextIndex = (index + delta + EXAMINER_MODELS.length) % EXAMINER_MODELS.length;
    setInspectedId(EXAMINER_MODELS[nextIndex].id);
    setPreviewPose2D("welcome");
  };

  const handleConfirm = () => {
    onSelectModel(inspected.id);
    onClose();
  };

  return createPortal(
    <div
      className={styles.backdrop}
      style={arenaStyle}
      role="dialog"
      aria-modal="true"
      aria-labelledby="examiner-select-title"
    >
      <div className={styles.beamOverlay} aria-hidden="true" />

      <div className={styles.shell}>
        {/* Top Constellation Roster Stepper */}
        <header className={styles.topBar}>
          <div className={styles.brandMark}>
            <Sparkle size={14} weight="fill" />
            <span>The IELTS Spells</span>
          </div>

          <nav className={styles.constellationNav} aria-label="Chuyển nhanh giám khảo">
            <button
              type="button"
              className={styles.keyHint}
              onClick={() => stepModel(-1)}
              aria-label="Giám khảo trước"
            >
              ←
            </button>

            <div className={styles.constellationTrack}>
              {EXAMINER_MODELS.map((model, index) => {
                const active = model.id === inspected.id;
                return (
                  <div key={model.id} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                    <button
                      type="button"
                      className={`${styles.constellationNode} ${active ? styles.constellationNodeActive : ""}`}
                      onClick={() => {
                        setInspectedId(model.id);
                        setPreviewPose2D("welcome");
                      }}
                    >
                      <span className={styles.nodeDiamond} />
                      <span>{model.name.replace("Spellie · ", "")}</span>
                    </button>
                    {index < EXAMINER_MODELS.length - 1 ? <span className={styles.nodeDivider} aria-hidden="true" /> : null}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className={styles.keyHint}
              onClick={() => stepModel(1)}
              aria-label="Giám khảo tiếp theo"
            >
              →
            </button>
          </nav>

          <button type="button" className={styles.closeButton} onClick={onClose}>
            <X size={15} weight="bold" /> Đóng
          </button>
        </header>

        {/* Center 3-Column RPG Showcase */}
        <main className={styles.arenaColumns}>
          {/* Left Column: Backstory + Fanned Arcana Deck + Pose Preview */}
          <section className={styles.leftDeckColumn} aria-label="Bộ thẻ giám khảo">
            <div className={styles.leftHeading}>
              <h1 className={styles.leftEyebrow} id="examiner-select-title">
                Chọn Giám Khảo AI
              </h1>
              <p>Lựa chọn hình tượng và phong thái đồng hành cùng bạn trong toàn bộ bài thi Speaking.</p>
            </div>

            <div className={styles.tarotFan} role="listbox" aria-label="Danh sách thẻ giám khảo">
              {EXAMINER_MODELS.map((model, index) => {
                const active = model.id === inspected.id;
                const equipped = model.id === selectedModelId;
                const cardStyle = {
                  "--card-tilt": `${FAN_TILTS[index] ?? 0}deg`,
                  "--card-drop": `${FAN_DROPS[index] ?? 0}px`,
                } as CSSProperties;

                return (
                  <button
                    key={model.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`${styles.tarotCard} ${active ? styles.tarotCardActive : ""}`}
                    style={cardStyle}
                    onClick={() => {
                      setInspectedId(model.id);
                      setPreviewPose2D("welcome");
                    }}
                  >
                    {equipped ? (
                      <span className={styles.equippedTag} title="Đang trang bị">
                        <Check size={11} weight="bold" />
                      </span>
                    ) : null}
                    <div className={styles.tarotFrame}>
                      <img src={model.avatarUrl} alt={model.name} />
                    </div>
                    <span className={styles.tarotFooter}>{model.name.replace("Spellie · ", "")}</span>
                  </button>
                );
              })}

              {EXAMINER_UPCOMING_SLOTS.map((slot, offset) => {
                const idx = EXAMINER_MODELS.length + offset;
                const lockedStyle = {
                  "--card-tilt": `${FAN_TILTS[idx] ?? 12}deg`,
                  "--card-drop": `${FAN_DROPS[idx] ?? 12}px`,
                } as CSSProperties;

                return (
                  <div
                    key={slot.id}
                    className={styles.tarotCardLocked}
                    style={lockedStyle}
                    title={`${slot.name} — ${slot.silhouetteNote}`}
                    aria-disabled="true"
                  >
                    <div className={styles.tarotFrame}>
                      <LockSimple size={20} weight="duotone" />
                    </div>
                    <span className={styles.tarotFooter}>{slot.name}</span>
                  </div>
                );
              })}
            </div>

            <div className={styles.activeCardSummary}>
              <span>Đang xem:</span>
              <strong>{inspected.name}</strong>
              <span>· {inspected.badge}</span>
            </div>

            <div className={styles.poseSection}>
              <span className={styles.poseLabel}>
                {inspected.rendererType === "2d" ? "Xem trước biểu cảm (20 Poses)" : "Xem trước trạng thái 3D"}
              </span>
              {inspected.rendererType === "2d" ? (
                <div className={styles.poseIconRow}>
                  {SHOWCASE_POSE_OPTIONS.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      className={`${styles.poseChip} ${previewPose2D === option.key ? styles.poseChipActive : ""}`}
                      onClick={() => setPreviewPose2D(option.key)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className={styles.poseIconRow}>
                  {(
                    [
                      { key: "idle", label: "Đứng nghỉ" },
                      { key: "talking", label: "Đang hỏi" },
                      { key: "listening", label: "Lắng nghe" },
                      { key: "thinking", label: "Suy nghĩ" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`${styles.poseChip} ${previewState3D === item.key ? styles.poseChipActive : ""}`}
                      onClick={() => setPreviewState3D(item.key)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Center Column: Heroic Standing Character */}
          <section className={styles.centerStageColumn} aria-label={`Mô hình ${inspected.name}`}>
            <span className={styles.spotlightRingOuter} aria-hidden="true" />
            <span className={styles.spotlightRingInner} aria-hidden="true" />
            <span className={styles.floorSigil} aria-hidden="true" />

            <div key={`${inspected.id}-${previewPose2D}`} className={styles.heroFigureWrap}>
              <SpeakingExaminerAvatar
                modelId={inspected.id}
                state={inspected.rendererType === "3d" ? previewState3D : "idle"}
                poseOverride2D={inspected.rendererType === "2d" ? previewPose2D : null}
                showQuill
                className={styles.heroModel}
                alt={`${inspected.name} - ${inspected.epithet}`}
              />
            </div>
          </section>

          {/* Right Column: Crest, Lore & Traits (floating centered style from Dragon Age reference) */}
          <aside key={inspected.id} className={styles.rightLoreColumn}>
            <div className={styles.crestBadge} aria-hidden="true">
              <Sparkle size={24} weight="fill" />
            </div>

            <div className={styles.loreHeader}>
              <span>{inspected.codeName}</span>
              <h2>{inspected.name}</h2>
            </div>

            <div className={styles.ornateRule} aria-hidden="true">
              <i />
              <span />
              <i />
            </div>

            <p className={styles.loreBody}>{inspected.description}</p>

            <div className={styles.ornateRule} aria-hidden="true">
              <i />
              <span />
              <i />
            </div>

            <div className={styles.traitsList}>
              {inspected.traits.map((trait) => (
                <div key={trait.title} className={styles.traitItem}>
                  <strong>{trait.title}</strong>
                  <span>{trait.summary}</span>
                </div>
              ))}
            </div>

            <button
              type="button"
              className={styles.confirmButton}
              data-active={isCurrentActive}
              onClick={handleConfirm}
            >
              <Check size={17} weight="bold" />
              {isCurrentActive ? "Đang sử dụng giám khảo này" : `Chọn ${inspected.name}`}
            </button>
          </aside>
        </main>

        {/* Bottom Subtle Controls Footer */}
        <footer className={styles.bottomControlsBar}>
          <div>
            <span>← / → Chuyển giám khảo</span>
            <span>Click thẻ bài để xem trước</span>
          </div>
          <div>
            <span>ESC Đóng sảnh chọn</span>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
