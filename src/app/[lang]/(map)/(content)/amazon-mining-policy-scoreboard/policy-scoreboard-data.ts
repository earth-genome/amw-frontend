import "server-only";
import * as Sentry from "@sentry/nextjs";
import * as d3 from "d3";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { PERMITTED_LANGUAGES } from "@/utils/content";
import { apiFetcher, getMediaUrl, isDraftsMode } from "@/cms/client";
import {
  POLICY_SCOREBOARD_URL,
  PolicyScoreboardPageData,
  PolicyScoreboardResponse,
} from "@/cms/policy-scoreboard";
import {
  ParsedScorecard,
  parseScorecard,
  SCORECARD_LANGUAGES,
  ScorecardLanguageData,
  ScorecardReport,
} from "@/utils/policyScoreboard/parseScorecard";

import type { PolicyCountry, PolicyData, PolicyDimension } from "./types";

// The scores, questions, justifications and sources come from the Excel file uploaded to
// the CMS (the "scorecardExcelFile" of the Policy Scoreboard Page), the texts of the
// countries, dimensions and categories from the CMS too. On the drafts deployment
// (STRAPI_DISPLAY_DRAFTS=true) they are the drafts, so the editors can check them before
// publishing them, with the report of the Excel file.

interface PolicyScoreboardResult {
  page: { title: string; body: string } | null;
  // null when the Excel file is missing or can't be used, see report.errors
  data: PolicyData | null;
  // what was found in the Excel file and the CMS texts, shown on the drafts deployment
  report: ScorecardReport;
}

// bump it when the parser or the shape of its output changes, so the cached results of
// the Excel files are parsed again
const PARSER_VERSION = 1;

// colors of the dimensions without a color in the CMS, by position
const DEFAULT_DIMENSION_COLORS = [
  "#4CAF50",
  "#2196F3",
  "#FF9800",
  "#9C27B0",
  "#795548",
];

const round = (n: number, decimals: number): number =>
  Number(Math.round(Number(n + "e" + decimals)) + "e-" + decimals);

const errorReport = (message: string): ScorecardReport => ({
  errors: [message],
  warnings: [],
  notes: [],
});

// ================== CMS ==================

// shared by generateMetadata and the page in the same request
export const getPolicyScoreboardPage = cache(
  async (lang: PERMITTED_LANGUAGES): Promise<PolicyScoreboardPageData> => {
    const response = await apiFetcher<PolicyScoreboardResponse>(
      POLICY_SCOREBOARD_URL,
      { locale: lang },
    );
    return response.data;
  },
);

// ================== EXCEL FILE ==================

interface ScorecardForLanguage {
  data: ScorecardLanguageData | null;
  report: ScorecardReport;
}

// Strapi gives each upload a unique url, so the result of a url never changes. Each
// language of the current file is kept in memory, and in the Data Cache (one entry per
// language, under its 2MB limit) for the other servers. A new file, e.g. after publishing
// a new version, has a new url and replaces the previous one in memory
let memoryUrl: string | undefined;
const memory = new Map<PERMITTED_LANGUAGES, Promise<ScorecardForLanguage>>();
// the download and parse in progress, shared by the languages
const parsing = new Map<string, Promise<ParsedScorecard>>();

const forLanguage = (
  { languages, report }: ParsedScorecard,
  lang: PERMITTED_LANGUAGES,
): ScorecardForLanguage => ({ data: languages?.[lang] ?? null, report });

const downloadAndParse = (url: string): Promise<ParsedScorecard> => {
  const inProgress = parsing.get(url);
  if (inProgress) return inProgress;

  const promise = (async () => {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(
        `Downloading the Excel file failed: ${response.status} ${response.statusText}`,
      );
    }
    const parsed = await parseScorecard(await response.arrayBuffer());
    // the other languages are kept in memory too, unless the file changed meanwhile
    if (memoryUrl === url) {
      for (const lang of SCORECARD_LANGUAGES) {
        memory.set(lang, Promise.resolve(forLanguage(parsed, lang)));
      }
    }
    return parsed;
  })().finally(() => parsing.delete(url));

  parsing.set(url, promise);
  return promise;
};

const getScorecard = (
  url: string,
  lang: PERMITTED_LANGUAGES,
): Promise<ScorecardForLanguage> => {
  if (memoryUrl !== url) {
    memoryUrl = url;
    memory.clear();
  }
  const cached = memory.get(lang);
  if (cached) return cached;

  const promise = unstable_cache(
    async (): Promise<ScorecardForLanguage> =>
      forLanguage(await downloadAndParse(url), lang),
    ["policy-scoreboard-excel", String(PARSER_VERSION), url, lang],
  )();
  memory.set(lang, promise);
  // a failed download is not kept, so it's tried again on the next request
  promise.catch(() => {
    if (memory.get(lang) === promise) memory.delete(lang);
  });
  return promise;
};

// ================== DATA ==================

// the CMS entries by key (code, numeral or ID, trimmed), the first one when there are more
const byKey = <T>(
  items: T[] | null | undefined,
  getKey: (_item: T) => string | null | undefined,
  label: string,
  warnings: string[],
): Map<string, T> => {
  const map = new Map<string, T>();
  for (const item of items ?? []) {
    const key = (getKey(item) ?? "").trim().toUpperCase();
    if (map.has(key)) {
      warnings.push(
        `${label} ${key} is more than once in the CMS; using the first one.`,
      );
    } else {
      map.set(key, item);
    }
  }
  return map;
};

// merges the Excel file and the texts of the CMS, and reports what doesn't match
const buildPolicyData = (
  page: PolicyScoreboardPageData,
  scorecard: ScorecardLanguageData,
  lang: PERMITTED_LANGUAGES,
): { data: PolicyData; warnings: string[] } => {
  const warnings: string[] = [];
  const cmsCountries = byKey(
    page.countries,
    (c) => c.code,
    "Country",
    warnings,
  );
  const cmsDimensions = byKey(
    page.dimensions,
    (d) => d.numeral,
    "Dimension",
    warnings,
  );
  const cmsCategories = byKey(
    page.categories,
    (c) => c.categoryId,
    "Category",
    warnings,
  );
  const codes = scorecard.countryCodes;

  // ---- in the CMS but not in the Excel file ----
  cmsCountries.forEach((country, code) => {
    if (!codes.includes(code)) {
      warnings.push(
        `Country "${country.name}" (${code}) is in the CMS but not in the Excel ` +
          `file; it is not shown.`,
      );
    }
  });
  cmsDimensions.forEach((_dimension, numeral) => {
    if (!scorecard.dimensions.some((d) => d.numeral === numeral)) {
      warnings.push(
        `Dimension ${numeral} is in the CMS but not in the Excel file; its texts ` +
          `are not shown.`,
      );
    }
  });
  cmsCategories.forEach((_category, id) => {
    if (!scorecard.categories.some((c) => c.id.toUpperCase() === id)) {
      warnings.push(
        `Category ${id} is in the CMS but not in the Excel file; its description ` +
          `is not shown.`,
      );
    }
  });

  // ---- dimensions and categories: from the Excel file, with the texts of the CMS ----
  const score = (value: string | undefined) => +(value ?? "") || 0;
  const categoriesById = new Map(scorecard.categories.map((c) => [c.id, c]));
  const dimensions: PolicyDimension[] = scorecard.dimensions.map(
    (dimension, index) => {
      const cmsDimension = cmsDimensions.get(dimension.numeral);
      if (!cmsDimension) {
        warnings.push(
          `Dimension ${dimension.numeral} ("${dimension.name}") has no texts in ` +
            `the CMS. Add it to the dimensions of the page, with the numeral ` +
            `"${dimension.numeral}".`,
        );
      } else {
        if (!cmsDimension.overview?.trim()) {
          warnings.push(
            `Dimension ${dimension.numeral} has no overview in the CMS.`,
          );
        }
        if (!cmsDimension.description?.trim()) {
          warnings.push(
            `Dimension ${dimension.numeral} has no description in the CMS.`,
          );
        }
      }

      const categories = dimension.categoryIds.map((id) => {
        const description =
          cmsCategories.get(id.toUpperCase())?.description ?? "";
        if (!description.trim()) {
          warnings.push(`Category ${id} has no description in the CMS.`);
        }
        const questions = scorecard.questions.filter(
          (q) => q.categoryId === id,
        );
        return {
          id,
          name: categoriesById.get(id)?.name ?? id,
          description,
          questions,
          scores: Object.fromEntries(
            codes.map((code) => [
              code,
              questions.length
                ? d3.sum(questions, (q) => score(q.scores[code])) /
                  questions.length
                : 0,
            ]),
          ),
        };
      });

      return {
        numeral: dimension.numeral,
        slug: dimension.numeral.toLowerCase(),
        name: dimension.name,
        title: dimension.title,
        overview: cmsDimension?.overview ?? "",
        description: cmsDimension?.description ?? "",
        color:
          cmsDimension?.color?.trim() ||
          DEFAULT_DIMENSION_COLORS[index % DEFAULT_DIMENSION_COLORS.length],
        maxValue: categories.length,
        categories,
        scores: Object.fromEntries(
          codes.map((code) => [
            code,
            round(
              d3.sum(categories, (c) => c.scores[code]),
              2,
            ),
          ]),
        ),
      };
    },
  );

  // ---- countries: in the order of the CMS, then the ones only in the Excel file ----
  const countryCodes = [
    ...Array.from(cmsCountries.keys()).filter((code) => codes.includes(code)),
    ...codes.filter((code) => !cmsCountries.has(code)),
  ];
  const countries: PolicyCountry[] = countryCodes.map((code) => {
    const cmsCountry = cmsCountries.get(code);
    if (!cmsCountry) {
      warnings.push(
        `Country ${code} is in the Excel file but not in the CMS; it is shown ` +
          `as "${code}". Add it to the countries of the page, with this code.`,
      );
    } else if (!cmsCountry.description?.trim()) {
      warnings.push(`Country ${code} has no description in the CMS.`);
    }
    return {
      code,
      slug: code.toLowerCase(),
      name: cmsCountry?.name?.trim() || code,
      description: cmsCountry?.description ?? "",
      overallScore: round(
        d3.sum(dimensions, (d) => d.scores[code]),
        2,
      ),
    };
  });

  const regionalReportUrl = getMediaUrl(page.regionalReport?.url);
  if (!regionalReportUrl) {
    warnings.push("The page has no regional report (PDF) in the CMS.");
  }

  return {
    data: {
      countries,
      dimensions,
      maxValue: d3.sum(dimensions, (d) => d.maxValue),
      regionalReportUrl,
    },
    warnings: warnings.map((message) => `[${lang}] ${message}`),
  };
};

// the problems of the published version are reported to Sentry, the scoreboard is left
// out of the page, which still shows its title and body
const reportFailure = (
  lang: string,
  report: ScorecardReport,
  url?: string,
  error?: unknown,
) => {
  console.error(
    `[policy-scoreboard] ${lang} (${url}):`,
    error ?? report.errors,
  );
  if (isDraftsMode()) return;
  if (error) {
    Sentry.captureException(error, { extra: { lang, url } });
  } else {
    Sentry.captureMessage("Policy scoreboard: the Excel file can't be used", {
      level: "error",
      extra: { lang, url, errors: report.errors },
    });
  }
};

export const getPolicyData = cache(
  async (lang: PERMITTED_LANGUAGES): Promise<PolicyScoreboardResult> => {
    const page = await getPolicyScoreboardPage(lang);
    const pageTexts = page ? { title: page.title, body: page.body } : null;
    const url = getMediaUrl(page?.scorecardExcelFile?.url);

    if (!page || !url) {
      const report = errorReport(
        "The page has no Excel file. Upload it to the field " +
          '"scorecardExcelFile" of the Policy Scoreboard Page in the CMS.',
      );
      reportFailure(lang, report);
      return { page: pageTexts, data: null, report };
    }

    let scorecard: ScorecardForLanguage;
    try {
      scorecard = await getScorecard(url, lang);
    } catch (error) {
      // e.g. the download failed, not cached, so it's tried again on the next request
      const report = errorReport(
        `The Excel file can't be read: ${error instanceof Error ? error.message : String(error)}`,
      );
      reportFailure(lang, report, url, error);
      return { page: pageTexts, data: null, report };
    }

    if (!scorecard.data) {
      reportFailure(lang, scorecard.report, url);
      return { page: pageTexts, data: null, report: scorecard.report };
    }

    const { data, warnings } = buildPolicyData(page, scorecard.data, lang);
    return {
      page: pageTexts,
      data,
      report: {
        ...scorecard.report,
        warnings: [...scorecard.report.warnings, ...warnings],
      },
    };
  },
);
