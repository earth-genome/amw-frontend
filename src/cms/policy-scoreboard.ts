import { API_URL, PageData, StrapiMedia, StrapiResponse } from "@/cms/client";

// the Policy Scoreboard Page, with the files and texts of the scoreboard: the Excel file
// with the scores, questions, justifications and sources, the regional PDF, and the texts
// of the countries, dimensions and categories (their names come from the Excel file)
export const POLICY_SCOREBOARD_URL = `${API_URL}/policy-scoreboard-page?${[
  "populate[scorecardExcelFile]=true",
  "populate[regionalReport]=true",
  "populate[countries]=true",
  "populate[dimensions]=true",
  "populate[categories]=true",
].join("&")}`;

export interface CmsPolicyCountry {
  id: number;
  // e.g. "BO", the code of its columns in the Excel file, e.g. "BO_Evaluation"
  code: string;
  name: string;
  description: string | null;
}

export interface CmsPolicyDimension {
  id: number;
  // e.g. "II", the numeral of the dimension in the Excel file, e.g. "II. Mining policies"
  numeral: string;
  // what the dimension evaluates, shown in the country details
  overview: string | null;
  // cross-country analysis of the dimension, shown in the dimension details
  description: string | null;
  // e.g. "#4CAF50"
  color: string | null;
}

export interface CmsPolicyCategory {
  id: number;
  // e.g. "A", the Category ID in the Excel file
  categoryId: string;
  // cross-country analysis of the category, shown in the dimension details
  description: string | null;
}

export interface PolicyScoreboardPageData extends PageData {
  // not localized, the same file for every language
  scorecardExcelFile?: StrapiMedia | null;
  regionalReport?: StrapiMedia | null;
  countries?: CmsPolicyCountry[] | null;
  dimensions?: CmsPolicyDimension[] | null;
  categories?: CmsPolicyCategory[] | null;
}

export type PolicyScoreboardResponse = StrapiResponse<PolicyScoreboardPageData>;
