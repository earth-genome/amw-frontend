import StackedBarChart from "@/app/[lang]/components/PolicyScoreboard/StackedBarChart";
import type {
  PolicyCountry,
  PolicyDimension,
} from "@/app/[lang]/(map)/(content)/amazon-mining-policy-scoreboard/types";
import { format } from "d3";
import styles from "./style.module.css";

interface DimensionsBarChartProps {
  countries: PolicyCountry[];
  dimensions: PolicyDimension[];
  hideTitle?: boolean;
  dictionary?: { [key: string]: any };
  onDimensionClick?: (_dimensionSlug: string) => void;
  onCountryClick?: (_countrySlug: string, _dimensionSlug: string) => void;
}

const DimensionsBarChart = ({
  countries,
  dimensions,
  hideTitle,
  dictionary,
  onDimensionClick,
  onCountryClick,
}: DimensionsBarChartProps) => {
  const t = dictionary?.policy_scoreboard;

  return (
    <div className={!hideTitle ? styles.dimensionSections : ""}>
      {dimensions.map((dimension) => {
        const items = countries
          .map((country) => {
            const score = dimension.scores[country.code] ?? 0;
            return {
              key: country.code,
              label: (
                <>
                  <div>{country.name}</div>
                  {onCountryClick && (
                    <button
                      className={styles.dimensionLink}
                      onClick={() =>
                        onCountryClick(country.slug, dimension.slug)
                      }
                    >
                      {t?.details}
                    </button>
                  )}
                </>
              ),
              segments: [
                {
                  key: country.code,
                  value: score,
                  color: dimension.color,
                  label: format(".2~f")(score),
                },
              ],
              total: score,
              formatter: format(".2~f"),
            };
          })
          .sort((a, b) => b.total - a.total);

        return (
          <div key={dimension.numeral}>
            {!hideTitle && (
              <div className={styles.dimensionTitle}>
                <span>{dimension.name}</span>
                <button
                  className={styles.dimensionLink}
                  onClick={() => onDimensionClick?.(dimension.slug)}
                >
                  {t?.details}
                </button>
              </div>
            )}
            <StackedBarChart
              items={items}
              maxValue={dimension.maxValue}
              showMaxValue={true}
            />
          </div>
        );
      })}
    </div>
  );
};

export default DimensionsBarChart;
