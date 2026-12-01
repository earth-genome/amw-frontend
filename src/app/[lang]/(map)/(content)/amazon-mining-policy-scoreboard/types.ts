import type { ScorecardQuestion } from "@/utils/policyScoreboard/parseScorecard";

// A question of the scorecard, with the score, justification and sources of each country,
// by country code, e.g. scores.BO
type PolicyQuestion = ScorecardQuestion;

// Scores by country code, e.g. { BO: 0.75, BR: 1 }
export type CountryScores = Record<string, number>;

// Country configuration: the code is the one of its columns in the Excel file, e.g. "BO"
// for "BO_Evaluation", the name and description come from the CMS
export interface PolicyCountry {
  code: string;
  slug: string;
  name: string;
  description: string;
  // sum of its dimension scores, rounded to 2 decimals
  overallScore: number;
}

// A category of a dimension: the name and questions come from the Excel file, the
// description from the CMS
export interface PolicyCategory {
  id: string;
  name: string;
  description: string;
  questions: PolicyQuestion[];
  // share of the maximum score of the category, from 0 to 1
  scores: CountryScores;
}

// A dimension: the numeral and name come from the Excel file, the texts and color from the
// CMS
export interface PolicyDimension {
  // e.g. "II"
  numeral: string;
  slug: string;
  // localized, e.g. "II. Gobernanza minera"
  name: string;
  // the name without its numeral, e.g. "Gobernanza minera"
  title: string;
  // what the dimension evaluates (shown in CountryDetails)
  overview: string;
  // cross-country analysis of the dimension (shown in DimensionDetails)
  description: string;
  color: string;
  // maximum score of the dimension: each category scores up to 1
  maxValue: number;
  categories: PolicyCategory[];
  // sum of the category scores, rounded to 2 decimals
  scores: CountryScores;
}

// The data of the scoreboard, for the components
export interface PolicyData {
  countries: PolicyCountry[];
  dimensions: PolicyDimension[];
  // sum of the maximum scores of the dimensions
  maxValue: number;
  regionalReportUrl?: string;
}
