"use client";

import type {
  PolicyCountry,
  PolicyDimension,
} from "@/app/[lang]/(map)/(content)/amazon-mining-policy-scoreboard/types";
import StackedBarChart from "@/app/[lang]/components/PolicyScoreboard/StackedBarChart";
import {
  getCountryScoreSegments,
  getDimensionsLegend,
} from "@/app/[lang]/components/PolicyScoreboard/chartItems";
import CategoryQuestionsTable from "@/app/[lang]/components/PolicyScoreboard/CategoryQuestionsTable";
import { format } from "d3";
import styles from "./style.module.css";
import { useEffect } from "react";
import { getMarkdownText } from "@/utils/content";

interface CountryDetailsProps {
  country: PolicyCountry;
  dimensions: PolicyDimension[];
  // sum of the maximum scores of the dimensions
  maxValue: number;
  dictionary: { [key: string]: any };
  scrollToDimensionSlug?: string;
}

const CountryDetails = ({
  country,
  dimensions,
  maxValue,
  dictionary,
  scrollToDimensionSlug,
}: CountryDetailsProps) => {
  useEffect(() => {
    if (scrollToDimensionSlug) {
      // Wait for the panel slide-in transition (0.3s) to finish
      const timeout = setTimeout(() => {
        const el = document.getElementById(
          `dimension-${scrollToDimensionSlug}`,
        );
        if (el) {
          el.scrollIntoView({ behavior: "smooth" });
        }
      }, 350);
      return () => clearTimeout(timeout);
    }
  }, [scrollToDimensionSlug]);

  const t = dictionary?.policy_scoreboard;

  // Create country assessment score bar item
  const countryScoreItem = {
    key: country.code,
    label: <div>{t?.overall_score}</div>,
    segments: getCountryScoreSegments(dimensions, country.code),
    total: country.overallScore,
  };

  return (
    <div className={styles.container}>
      {country.description && (
        <div
          className={styles.countryDescription}
          dangerouslySetInnerHTML={getMarkdownText(country.description)}
        />
      )}
      <div className={styles.countryScoreSection}>
        <div>
          <h2 className={styles.sectionTitle}>{t?.country_assessment_score}</h2>
          <p>
            {country.name}
            {t?.country_overall_score_desc_1}
            <strong>
              {country.overallScore.toFixed(2)}
              {t?.country_overall_score_desc_2}
              {maxValue}
            </strong>
            {t?.country_overall_score_desc_3}
          </p>

          <StackedBarChart
            items={[countryScoreItem]}
            maxValue={maxValue}
            legend={getDimensionsLegend(dimensions)}
            showMaxValue={true}
          />
        </div>
      </div>

      <div>
        <h2 className={styles.dimensionTitle} style={{ borderColor: "white" }}>
          {t?.assessment_dimensions}
        </h2>
        <p>{t?.dimensions_intro}</p>

        {dimensions.map((dimension) => {
          // Get dimension-level score for this country
          const dimensionScore = dimension.scores[country.code] ?? 0;

          // Create dimension bar item
          const dimensionItem = {
            key: dimension.numeral,
            label: <div>{""}</div>,
            segments: [
              {
                key: dimension.numeral,
                value: dimensionScore,
                color: dimension.color,
                label: format(".2~f")(dimensionScore),
              },
            ],
            total: dimensionScore,
            formatter: format(".2~f"),
          };

          // Create items for bar chart - one bar per category for this country
          const categoryItems = dimension.categories.map((category) => {
            const percentage = category.scores[country.code] ?? 0;

            return {
              key: category.id,
              label: (
                <div>
                  {category.id}. {category.name}
                </div>
              ),
              segments: [
                {
                  key: category.id,
                  value: percentage,
                  color: dimension.color,
                  label: format(".0%")(percentage),
                },
              ],
              total: percentage,
              formatter: format(".0%"),
            };
          });

          return (
            <div
              key={dimension.numeral}
              id={`dimension-${dimension.slug}`}
              className={styles.dimensionSection}
            >
              <div>
                <div className={styles.dimensionSectionTitle}>
                  {dimension.name}
                </div>
                <StackedBarChart
                  items={[dimensionItem]}
                  maxValue={dimension.maxValue}
                  showMaxValue={true}
                  showLegend={false}
                />
                <p>
                  {country.name}
                  {t?.country_dimension_score_desc_1}
                  <strong>
                    {dimension.title}
                    {t?.country_dimension_score_desc_2}
                    {dimensionScore}
                    {t?.country_dimension_score_desc_3}
                    {dimension.maxValue}
                  </strong>
                  {t?.country_dimension_score_desc_4}
                </p>
                {dimension.overview && (
                  <div
                    dangerouslySetInnerHTML={getMarkdownText(
                      dimension.overview,
                    )}
                  />
                )}
              </div>
              <div>
                <div className={styles.categoryChartsTitle}>
                  {dimension.name} - {t?.assessment_categories}
                </div>
                <div className={styles.categoryCharts}>
                  <StackedBarChart
                    items={categoryItems}
                    maxValue={1}
                    showLegend={false}
                    compact
                  />
                </div>
                <div className={styles.categoryQuestionsSection}>
                  <CategoryQuestionsTable
                    countryCode={country.code}
                    dimension={dimension}
                    dictionary={dictionary}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default CountryDetails;
