import type { PolicyDimension } from "@/app/[lang]/(map)/(content)/amazon-mining-policy-scoreboard/types";

// the segments of the overall score bar of a country, one per dimension
export const getCountryScoreSegments = (
  dimensions: PolicyDimension[],
  countryCode: string,
) =>
  dimensions.map((dimension) => {
    const score = dimension.scores[countryCode] ?? 0;
    return {
      key: dimension.numeral,
      value: score,
      color: dimension.color,
      label: `${dimension.name}: ${score}`,
    };
  });

export const getDimensionsLegend = (dimensions: PolicyDimension[]) =>
  dimensions.map((dimension) => ({
    label: dimension.name,
    color: dimension.color,
  }));
