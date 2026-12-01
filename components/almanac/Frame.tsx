import type { CSSProperties, ReactNode } from "react";
import { K } from "./tokens";
import { StarField } from "./StarField";
import { FEATURE_TONE, type FeatureKey } from "./feature-tones";

type Tone = "cocoa" | "umber" | "raised" | "deep";

interface Props {
  children: ReactNode;
  style?: CSSProperties;
  stars?: boolean;
  padding?: number;
  tone?: Tone;
  /** Tint the card in a feature's colour: border, top edge and a soft corner glow. */
  feature?: FeatureKey;
}

const TONE_BG: Record<Tone, string> = {
  cocoa: K.bg,
  umber: K.bg2,
  raised: K.bg3,
  deep: K.bg4,
};

export function Frame({
  children,
  style,
  stars = false,
  padding = 24,
  tone = "umber",
  feature,
}: Props) {
  const accent = feature ? FEATURE_TONE[feature] : null;
  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        background: accent
          ? `radial-gradient(ellipse 60% 80% at 0% 0%, ${accent}17, transparent 70%), ${TONE_BG[tone]}`
          : TONE_BG[tone],
        border: `1px solid ${accent ? `${accent}3d` : K.line}`,
        borderRadius: 16,
        padding,
        ...style,
      }}
    >
      {accent ? (
        <div
          aria-hidden
          style={{
            position: "absolute",
            insetInline: 0,
            top: 0,
            height: 2,
            background: `linear-gradient(to right, ${accent}, ${accent}33 60%, transparent)`,
          }}
        />
      ) : null}
      {stars ? <StarField opacity={0.18} /> : null}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
}
