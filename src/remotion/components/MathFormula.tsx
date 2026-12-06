import React, { useMemo } from "react";
import katex from "katex";
import { useVideoTheme } from "../theme";

type MathFormulaProps = {
  latex: string;
  displayMode?: boolean;
  fontSize?: number;
  color?: string;
};

export const MathFormula: React.FC<MathFormulaProps> = ({
  latex,
  displayMode = true,
  fontSize = 30,
  color,
}) => {
  const theme = useVideoTheme();
  const resolvedColor = color || theme.palette.ink;
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode,
        throwOnError: false,
        strict: false,
        output: "html",
      });
    } catch {
      return null;
    }
  }, [latex, displayMode]);

  if (!html) {
    return (
      <span
        style={{
          fontFamily: theme.fontMono,
          fontSize,
          color: resolvedColor,
        }}
      >
        {latex}
      </span>
    );
  }

  return (
    <div
      style={{
        fontSize,
        color: resolvedColor,
        lineHeight: 1.35,
        overflowWrap: "anywhere",
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
