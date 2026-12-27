"use client";

import { AuthenticatedDiagramImage } from "./AuthenticatedDiagramImage";
import styles from "./ReadingDiagramIllustration.module.css";

export type DiagramCrop = {
  x: number;
  y: number;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
};

export type ReadingIllustration = {
  fileUrl?: string;
  altText?: string;
  filename?: string;
  crop?: DiagramCrop;
  sourceQuestionStart?: number;
  additionalViews?: Array<{ fileUrl: string; crop: DiagramCrop }>;
};

function CroppedView({ src, alt, crop }: { src: string; alt: string; crop: DiagramCrop }) {
  return (
    <div className={styles.fitArea} role="region" aria-label={`Sơ đồ ${alt}; hiển thị đầy đủ`}>
      <div className={styles.cropWindow} style={{ maxWidth: crop.width, aspectRatio: `${crop.width} / ${crop.height}` }}>
        <AuthenticatedDiagramImage
          src={src}
          alt={alt}
          className={styles.cropImage}
          style={{
            width: `${crop.sourceWidth / crop.width * 100}%`,
            height: `${crop.sourceHeight / crop.height * 100}%`,
            left: `${-crop.x / crop.width * 100}%`,
            top: `${-crop.y / crop.height * 100}%`,
          }}
        />
      </div>
    </div>
  );
}

function validCrop(crop: DiagramCrop | undefined): crop is DiagramCrop {
  if (!crop) return false;
  const values = [crop.x, crop.y, crop.width, crop.height, crop.sourceWidth, crop.sourceHeight];
  return values.every((value) => Number.isFinite(value))
    && crop.x >= 0 && crop.y >= 0 && crop.width > 0 && crop.height > 0
    && crop.x + crop.width <= crop.sourceWidth
    && crop.y + crop.height <= crop.sourceHeight;
}

export function ReadingDiagramIllustration({
  src,
  alt,
  className,
  illustration,
  firstQuestionNumber,
  questionCount,
}: {
  src: string;
  alt: string;
  className?: string;
  illustration?: ReadingIllustration;
  firstQuestionNumber?: number;
  questionCount?: number;
}) {
  const crop = illustration?.crop;
  if (!validCrop(crop)) {
    return <AuthenticatedDiagramImage src={src} alt={alt} className={className} />;
  }

  const sourceStart = illustration?.sourceQuestionStart;
  const showNumberGuide = typeof sourceStart === "number"
    && Number.isInteger(sourceStart)
    && typeof firstQuestionNumber === "number"
    && Number.isInteger(firstQuestionNumber)
    && typeof questionCount === "number"
    && Number.isInteger(questionCount)
    && questionCount > 0
    && sourceStart !== firstQuestionNumber;

  return (
    <div className={styles.container}>
      {showNumberGuide ? (
        <p className={styles.numberGuide}>
          Số {sourceStart}–{Number(sourceStart) + Number(questionCount) - 1} trên hình tương ứng câu {firstQuestionNumber}–{Number(firstQuestionNumber) + Number(questionCount) - 1} bên dưới.
        </p>
      ) : null}
      <CroppedView src={src} alt={alt} crop={crop} />
      {illustration?.additionalViews?.filter(view => view.fileUrl && validCrop(view.crop)).map((view, index) => (
        <CroppedView key={`${view.fileUrl}-${index}`} src={view.fileUrl} alt={`${alt} (phần ${index + 2})`} crop={view.crop} />
      ))}
    </div>
  );
}
