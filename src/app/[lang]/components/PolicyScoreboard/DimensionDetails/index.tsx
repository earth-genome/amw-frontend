"use client";

import type {
  PolicyCountry,
  PolicyDimension,
} from "@/app/[lang]/(map)/(content)/amazon-mining-policy-scoreboard/types";
import StackedBarChart from "@/app/[lang]/components/PolicyScoreboard/StackedBarChart";
import { format } from "d3";
import styles from "./style.module.css";
import DimensionsBarChart from "../DimensionsBarChart";
import { getMarkdownText } from "@/utils/content";

interface DimensionDetailsProps {
  dimension: PolicyDimension;
  countries: PolicyCountry[];
  dictionary: { [key: string]: any };
  onCountryClick?: (_countrySlug: string, _dimensionSlug: string) => void;
}

const DimensionDetails = ({
  dimension,
  countries,
  dictionary,
  onCountryClick,
}: DimensionDetailsProps) => {
  const t = dictionary?.policy_scoreboard;

  // Build per-category country comparison bar charts
  const categoryCharts = dimension.categories.map((category) => {
    const items = countries
      .map((country) => {
        const pct = category.scores[country.code] ?? 0;

        return {
          key: country.code,
          label: <div>{country.name}</div>,
          segments: [
            {
              key: country.code,
              value: pct,
              color: dimension.color,
              label: format("0.1~%")(pct),
            },
          ],
          total: pct,
          formatter: format("0.1~%"),
        };
      })
      .sort((a, b) => b.total - a.total);

    return {
      categoryLabel: `${category.id}. ${category.name}`,
      description: category.description,
      items,
    };
  });

  return (
    <div className={styles.container}>
      <div dangerouslySetInnerHTML={getMarkdownText(dimension.description)} />
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {dimension.name} - {t?.country_comparison}
        </h2>
        <DimensionsBarChart
          countries={countries}
          dimensions={[dimension]}
          hideTitle
          dictionary={dictionary}
          onCountryClick={onCountryClick}
        />
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {dimension.name} - {t?.categories}
        </h2>
        {categoryCharts.map((chart) => (
          <div key={chart.categoryLabel}>
            <h3 className={styles.categoryTitle}>{chart.categoryLabel}</h3>
            {chart.description && (
              <div
                className={styles.categoryDescription}
                dangerouslySetInnerHTML={getMarkdownText(chart.description)}
              />
            )}
            <div className={styles.categorySection}>
              <StackedBarChart
                items={chart.items}
                maxValue={1}
                showLegend={false}
                compact
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DimensionDetails;
