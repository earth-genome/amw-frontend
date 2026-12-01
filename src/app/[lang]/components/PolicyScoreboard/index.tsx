"use client";
import { useState } from "react";
import CountriesBarChart from "@/app/[lang]/components/PolicyScoreboard/CountriesBarChart";
import DimensionsBarChart from "@/app/[lang]/components/PolicyScoreboard/DimensionsBarChart";
import DetailPanel from "@/app/[lang]/components/PolicyScoreboard/DetailPanel";
import CountryDetails from "@/app/[lang]/components/PolicyScoreboard/CountryDetails";
import DimensionDetails from "@/app/[lang]/components/PolicyScoreboard/DimensionDetails";
import type { PolicyData } from "@/app/[lang]/(map)/(content)/amazon-mining-policy-scoreboard/types";
import styles from "./style.module.css";
import Link from "next/link";
import { Button, ConfigProvider } from "antd";
import { LinkOutlined } from "@ant-design/icons";

type PanelSelection =
  | { type: "country"; slug: string; dimensionSlug?: string }
  | { type: "dimension"; slug: string }
  | null;

interface PolicyScoreboardProps {
  data: PolicyData;
  dictionary: { [key: string]: any };
}

const PolicyScoreboard = ({ data, dictionary }: PolicyScoreboardProps) => {
  const { countries, dimensions, maxValue, regionalReportUrl } = data;
  const t = dictionary?.policy_scoreboard;
  const [panelSelection, setPanelSelection] = useState<PanelSelection>(null);

  const handleCountryClick = (countrySlug: string, dimensionSlug?: string) => {
    setPanelSelection({ type: "country", slug: countrySlug, dimensionSlug });
  };

  const handleDimensionClick = (dimensionSlug: string) => {
    setPanelSelection({ type: "dimension", slug: dimensionSlug });
  };

  const handleClose = () => {
    setPanelSelection(null);
  };

  let panelTitle = "";
  let panelContent: React.ReactNode = null;

  if (panelSelection?.type === "country") {
    const country = countries.find((c) => c.slug === panelSelection.slug);

    if (country) {
      panelTitle = country.name;
      panelContent = (
        <CountryDetails
          country={country}
          dimensions={dimensions}
          maxValue={maxValue}
          dictionary={dictionary}
          scrollToDimensionSlug={panelSelection.dimensionSlug}
        />
      );
    }
  } else if (panelSelection?.type === "dimension") {
    const dimension = dimensions.find((d) => d.slug === panelSelection.slug);

    if (dimension) {
      panelTitle = dimension.name;
      panelContent = (
        <DimensionDetails
          dimension={dimension}
          countries={countries}
          dictionary={dictionary}
          onCountryClick={handleCountryClick}
        />
      );
    }
  }

  return (
    <div>
      {regionalReportUrl && (
        <Link
          href={regionalReportUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ConfigProvider
            theme={{
              components: {
                Button: {
                  colorPrimaryHover: "var(--green-dark)",
                },
              },
              token: {
                colorPrimaryHover: "var(--green-dark)",
              },
            }}
          >
            <Button
              style={{
                marginBottom: "12px",
                marginTop: "6px",
                whiteSpace: "normal",
                height: "auto",
              }}
              size="large"
            >
              {t?.read_regional_report}{" "}
              <LinkOutlined style={{ color: "var(--green-dark)" }} />
            </Button>
          </ConfigProvider>
        </Link>
      )}
      <h2 className={styles.sectionTitle}>{t?.country_rankings}</h2>
      <p>{t?.country_rankings_desc}</p>
      <CountriesBarChart
        countries={countries}
        dimensions={dimensions}
        maxValue={maxValue}
        dictionary={dictionary}
        onCountryClick={handleCountryClick}
      />

      <h2 className={styles.sectionTitle}>{t?.assessment_dimensions}</h2>
      <p>{t?.assessment_dimensions_desc}</p>
      <DimensionsBarChart
        countries={countries}
        dimensions={dimensions}
        dictionary={dictionary}
        onDimensionClick={handleDimensionClick}
      />

      <DetailPanel
        isOpen={panelSelection !== null}
        onClose={handleClose}
        title={panelTitle}
        backLabel={t?.back_to_scoreboard}
      >
        {panelContent}
      </DetailPanel>

      <div className={styles.footerSection}>
        <p>
          {t?.attribution_intro}{" "}
          <Link
            href="https://www.amazonconservation.org/"
            target="_blank"
            rel="nofollow noopener"
          >
            Amazon Conservation Association
          </Link>
          .
        </p>

        <p>
          {t?.contact_info}{" "}
          <Link
            href="https://www.amazonconservation.org/"
            target="_blank"
            rel="nofollow noopener"
          >
            amazonconservation.org
          </Link>
          .
        </p>
        <Link
          className="ac-logo"
          href="https://www.amazonconservation.org/"
          target="_blank"
          rel="nofollow noopener"
        >
          Amazon Conservation Association
        </Link>
      </div>
    </div>
  );
};

export default PolicyScoreboard;
