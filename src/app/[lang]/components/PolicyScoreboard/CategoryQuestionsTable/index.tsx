"use client";

import { useState } from "react";
import type { PolicyDimension } from "@/app/[lang]/(map)/(content)/amazon-mining-policy-scoreboard/types";
import styles from "./style.module.css";

interface CategoryQuestionsTableProps {
  countryCode: string;
  dimension: PolicyDimension;
  dictionary: { [key: string]: any };
}

const CategoryQuestionsTable = ({
  countryCode,
  dimension,
  dictionary,
}: CategoryQuestionsTableProps) => {
  const t = dictionary?.policy_scoreboard;
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  const toggleCategory = (category: string) => {
    setExpandedCategory((prev) => (prev === category ? null : category));
  };

  // the categories of this dimension with questions
  const categories = dimension.categories.filter(
    (category) => category.questions.length > 0,
  );
  const dimensionColor = dimension.color;

  return (
    <div className={styles.container}>
      <div>
        <div className={styles.title}>{t?.categories_details}</div>
        <p className={styles.subtitle}>{t?.categories_details_desc}</p>
      </div>
      {categories.map(({ id: category, name, questions: criteria }) => {
        const isExpanded = expandedCategory === category;

        return (
          <div key={category} className={styles.categorySection}>
            <button
              type="button"
              className={styles.categoryHeader}
              style={{ backgroundColor: `${dimensionColor}` }}
              onClick={() => toggleCategory(category)}
            >
              <div>
                <span>
                  {category}. {name}
                </span>
                <span className={styles.categoryCriteriaCount}>
                  {criteria.length} {t?.criteria}
                </span>
              </div>
              <span className={styles.toggleIcon}>
                {isExpanded ? "−" : "+"}
              </span>
            </button>

            <div
              className={`${styles.accordionContent} ${isExpanded ? styles.accordionExpanded : ""}`}
            >
              <div className={styles.accordionInner}>
                {criteria.map((row) => {
                  const evaluation = row.scores[countryCode] ?? "";
                  const score = parseFloat(evaluation) || 0;
                  const justification = row.justifications[countryCode];
                  const sources = row.sources[countryCode];
                  const sourcesSplit = sources
                    ?.split("\n")
                    .map((d) => d.trim())
                    .filter((d) => Boolean(d));

                  return (
                    <div key={row.number} className={styles.questionRow}>
                      <div className={styles.questionHeader}>
                        <div className={styles.questionText}>
                          {row.number}. {row.text}
                        </div>
                        <div
                          className={styles.evaluation}
                          style={{
                            backgroundColor:
                              score > 0
                                ? `${dimensionColor}${Math.round(score * 40 + 10).toString(16)}`
                                : "#f5f5f5",
                            color: score > 0 ? dimensionColor : "#666",
                          }}
                        >
                          {t?.score}: {score}/1
                        </div>
                      </div>

                      {justification && (
                        <div className={styles.justification}>
                          {justification}
                        </div>
                      )}

                      {sourcesSplit?.length ? (
                        <div className={styles.sources}>
                          <div className={styles.sourcesLabel}>
                            {t?.sources}:
                          </div>
                          <div>
                            {sourcesSplit.map((d, i) => (
                              <div
                                key={`${i}-${d}`}
                                className={styles.sourcesItem}
                              >
                                {d}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default CategoryQuestionsTable;
