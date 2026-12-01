import StackedBarChart from "@/app/[lang]/components/PolicyScoreboard/StackedBarChart";
import {
  getCountryScoreSegments,
  getDimensionsLegend,
} from "@/app/[lang]/components/PolicyScoreboard/chartItems";
import type {
  PolicyCountry,
  PolicyDimension,
} from "@/app/[lang]/(map)/(content)/amazon-mining-policy-scoreboard/types";
import styles from "./style.module.css";

interface CountriesBarChartProps {
  countries: PolicyCountry[];
  dimensions: PolicyDimension[];
  // sum of the maximum scores of the dimensions
  maxValue: number;
  dictionary: { [key: string]: any };
  onCountryClick?: (_countrySlug: string) => void;
}

const CountriesBarChart = ({
  countries,
  dimensions,
  maxValue,
  dictionary,
  onCountryClick,
}: CountriesBarChartProps) => {
  const t = dictionary?.policy_scoreboard;

  const items = [...countries]
    .sort((a, b) => b.overallScore - a.overallScore)
    .map((country) => ({
      key: country.code,
      label: (
        <>
          <div>{country.name}</div>
          <button
            className={styles.detailsButton}
            onClick={() => onCountryClick?.(country.slug)}
          >
            {t?.details}
          </button>
        </>
      ),
      segments: getCountryScoreSegments(dimensions, country.code),
      total: country.overallScore,
    }));

  return (
    <StackedBarChart
      items={items}
      maxValue={maxValue}
      legend={getDimensionsLegend(dimensions)}
      showMaxValue={true}
    />
  );
};

export default CountriesBarChart;
