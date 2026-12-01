import ExcelJS from "exceljs";

// Reads the mining scorecard workbook that the client uploads to the CMS (the
// "scorecardExcelFile" of the Policy Scoreboard Page).
//
// The workbook has a "Database" sheet with the scores, and one sheet per language with
// the translated texts. All of them have the same layout, one row per question:
//
//   Dimension | Categories | Category ID | ... | Question Number | Question | ...
//     | BO_Evaluation | Bolivia justification | Bolivia sources | BR_Evaluation | ...
//
// * The scores always come from the "Database" sheet. The scores in the language sheets
//   are only compared with them, and any difference is reported as a warning.
// * The countries are the "XX_Evaluation" columns of the "Database" sheet, in that order.
//   Their names and descriptions come from the CMS, matched by code (e.g. "BO").
// * Columns are found by their header, not by position. The Justification and the
//   Sources of a country are the two columns right after its "XX_Evaluation", in either
//   order; their headers are free text in each language ("Fuentes de Bolivia"), so they
//   are told apart by keyword.
// * The dimension and category of each question come from the English sheet. The other
//   sheets supply only their localized names, matched by the dimension's roman numeral
//   ("II" in "II. Mining policies") and by the Category ID.
// * Every sheet must have the same question numbers as the "Database" sheet.
//
// Errors stop the import (the workbook can't be used), warnings and notes don't. They are
// all collected in the report, which is shown on the drafts deployment of the site
// (STRAPI_DISPLAY_DRAFTS=true), so the client can check the file before publishing it.
//
// The module has no Next.js dependencies, so scripts/check-policy-scorecard.ts can use it
// to check a workbook locally.

// --------------------------------------------------------------------------- //
// Configuration
// --------------------------------------------------------------------------- //

export const SCORECARD_LANGUAGES = ["en", "es", "pt"] as const;
type ScorecardLanguage = (typeof SCORECARD_LANGUAGES)[number];

// The sheet with the scores of every language
const SCORES_SHEET = "Database";

// The sheet with the texts of each language
const LANGUAGE_SHEETS: Record<ScorecardLanguage, string> = {
  en: "Translated english",
  es: "Translated to spanish",
  pt: "Translated to portuguese",
};

// The language whose sheet supplies the dimension and category of each question
const REFERENCE_LANG: ScorecardLanguage = "en";

// Accepted headers of the columns read from the language sheets, compared ignoring case,
// accents and surrounding whitespace
const COLUMN_HEADERS = {
  dimension: ["Dimension", "Dimensión", "Dimensão"],
  categoryName: ["Categories", "Categorías", "Categorias"],
  categoryId: ["Category ID", "Categoría ID", "Categoria ID", "ID de categoría"],
  questionNumber: [
    "Question Number",
    "Número de la pregunta",
    "N. da pergunta",
    "Número da pergunta",
  ],
  question: ["Question", "Pregunta", "Pergunta"],
};

// Header of a country's evaluation column, once folded (see fold()): "BO_Evaluation",
// "BO Evaluation", "GU_Evaluación", "VE_Avaliação"...
const EVALUATION_HEADER_RE =
  /^([a-z]{2,3})[ _]\s*(?:evaluation|evaluacion|avaliacao)$/;

// What tells apart the headers of the two columns after each "XX_Evaluation", once
// folded (see fold())
const JUSTIFICATION_KEYWORDS = ["justif"];
const SOURCES_KEYWORDS = ["source", "fuente", "fonte"];

// Valid scores. Any other number is kept as-is but reported as a warning.
const ALLOWED_SCORES = ["0", "0.5", "1"];

// Roman numeral that starts a dimension name, e.g. "II" in "II. Mining policies"
const DIMENSION_NUMERAL_RE = /^\s*([IVXLC]+)\.\s*/i;

// Excel/OOXML escapes such as "_x000D_" or "_x0002_"
const OOXML_ESCAPE_RE = /_x([0-9A-Fa-f]{4})_/g;

// --------------------------------------------------------------------------- //
// Output
// --------------------------------------------------------------------------- //

export interface ScorecardReport {
  // the workbook can't be used
  errors: string[];
  // the workbook is used, but something looks wrong
  warnings: string[];
  // for information, e.g. textual evaluations
  notes: string[];
}

interface ScorecardDimension {
  // roman numeral, e.g. "II", links the dimension to its texts in the CMS
  numeral: string;
  // name in the language of the sheet, e.g. "II. Gobernanza minera"
  name: string;
  // the name without its numeral, e.g. "Gobernanza minera"
  title: string;
  // English name, e.g. "II. Mining policies"
  nameEn: string;
  categoryIds: string[];
}

interface ScorecardCategory {
  // e.g. "A", links the category to its texts in the CMS
  id: string;
  // numeral of its dimension
  dimension: string;
  // name in the language of the sheet
  name: string;
  // English name
  nameEn: string;
}

export interface ScorecardQuestion {
  number: number;
  categoryId: string;
  text: string;
  // by country code, e.g. { BO: "1", BR: "0.5" }
  scores: Record<string, string>;
  justifications: Record<string, string>;
  sources: Record<string, string>;
}

export interface ScorecardLanguageData {
  // country codes in the order of the "Database" sheet, e.g. ["BO", "BR", ...]
  countryCodes: string[];
  dimensions: ScorecardDimension[];
  categories: ScorecardCategory[];
  questions: ScorecardQuestion[];
}

export interface ParsedScorecard {
  // null when the workbook can't be used, see report.errors
  languages: Record<ScorecardLanguage, ScorecardLanguageData> | null;
  report: ScorecardReport;
}

// --------------------------------------------------------------------------- //
// Helpers
// --------------------------------------------------------------------------- //

// an error that stops the import
class ScorecardError extends Error {}

const fail = (message: string): never => {
  throw new ScorecardError(message);
};

// 0-based column index -> Excel letter (0 -> "A", 26 -> "AA")
const colLetter = (index: number): string => {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
};

// a text in quotes for the messages, with its line breaks visible
const quote = (text: string) => JSON.stringify(text);

// trimmed, lower-case and without accents: " Justificación " -> "justificacion"
const fold = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const sortedNumbers = (numbers: Iterable<number>) =>
  Array.from(numbers).sort((a, b) => a - b);

// a number like " 1\n", but not "" (which Number() reads as 0)
const parseNumber = (text: string): number | null => {
  if (text.trim() === "") return null;
  const number = Number(text);
  return Number.isNaN(number) ? null : number;
};

// --------------------------------------------------------------------------- //
// Cell values
// --------------------------------------------------------------------------- //

type CellValue = string | number | boolean | Date | null;

// An ExcelJS value as a string, number, boolean or date. Formulas give their cached
// result, as the workbook was last saved.
const toCellValue = (value: unknown): CellValue => {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  ) {
    return value;
  }
  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    // formula or shared formula, with its cached result
    if ("formula" in object || "sharedFormula" in object) {
      return toCellValue(object.result);
    }
    // rich text
    if (Array.isArray(object.richText)) {
      return (object.richText as { text?: string }[])
        .map((run) => run.text ?? "")
        .join("");
    }
    // hyperlink, its text can be rich text too
    if ("hyperlink" in object || "text" in object) {
      return toCellValue(object.text);
    }
    // error, e.g. "#N/A"
    if (typeof object.error === "string") return object.error;
  }
  return String(value);
};

// free text: kept verbatim, only the OOXML escapes are decoded
const cellText = (value: CellValue): string => {
  if (value === null) return "";
  if (value instanceof Date) return value.toISOString();
  return String(value).replace(OOXML_ESCAPE_RE, (_match, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
};

// An evaluation, trimmed. Numbers stored as text (" 1\n", "0,5") are normalized ("1",
// "0.5"); anything else that isn't blank is a textual evaluation, kept as-is.
const readScore = (value: CellValue): { score: string; isText: boolean } => {
  const text = cellText(value).trim();
  const number = parseNumber(text.replace(/,/g, "."));
  if (number === null) return { score: text, isText: text !== "" };
  return { score: String(number), isText: false };
};

// 12, "12" or "12." -> 12; anything else -> null
const readQuestionNumber = (value: CellValue): number | null => {
  const number = parseNumber(cellText(value).trim().replace(/\.+$/, ""));
  return number !== null && Number.isInteger(number) ? number : null;
};

const dimensionNumeral = (dimension: string): string | null =>
  dimension.match(DIMENSION_NUMERAL_RE)?.[1].toUpperCase() ?? null;

// --------------------------------------------------------------------------- //
// Sheets and columns
// --------------------------------------------------------------------------- //

interface Sheet {
  name: string;
  header: string[];
  // the rows after the header, with their cells padded to the header length
  rows: { rowNumber: number; cells: CellValue[] }[];
}

const readSheet = (workbook: ExcelJS.Workbook, name: string): Sheet => {
  const worksheet = workbook.getWorksheet(name);
  if (!worksheet) {
    const available = workbook.worksheets.map((ws) => quote(ws.name));
    return fail(
      `Sheet "${name}" not found. Available sheets: ${available.join(", ")}`,
    );
  }

  const readRow = (rowNumber: number): CellValue[] => {
    const row = worksheet.getRow(rowNumber);
    const cells: CellValue[] = [];
    for (let c = 1; c <= worksheet.columnCount; c++) {
      const cell = row.getCell(c);
      // the value of a formula leaves out falsy results, e.g. a 0 score, so they are
      // taken from the cell's result
      cells.push(
        toCellValue(
          cell.type === ExcelJS.ValueType.Formula ? cell.result : cell.value,
        ),
      );
    }
    return cells;
  };

  const rows: Sheet["rows"] = [];
  for (let r = 2; r <= worksheet.rowCount; r++) {
    rows.push({ rowNumber: r, cells: readRow(r) });
  }
  return { name, header: readRow(1).map(cellText), rows };
};

const describeColumn = (sheet: Sheet, index: number) =>
  `${colLetter(index)} ${quote(sheet.header[index] ?? "")}`;

// The column with one of the given headers. Stops if there is none, or more than one.
const findColumn = (sheet: Sheet, headers: string[]): number => {
  const accepted = headers.map(fold);
  const matches = sheet.header.flatMap((header, i) =>
    accepted.includes(fold(header)) ? [i] : [],
  );
  if (matches.length === 0) {
    fail(
      `Sheet "${sheet.name}" has no "${headers[0]}" column. Accepted headers: ` +
        `${headers.map(quote).join(", ")}`,
    );
  }
  if (matches.length > 1) {
    fail(
      `Sheet "${sheet.name}" has more than one "${headers[0]}" column: ` +
        `${matches.map((i) => describeColumn(sheet, i)).join(", ")}`,
    );
  }
  return matches[0];
};

// {country code: column} of the "XX_Evaluation" columns, in the order of the sheet.
// Stops if there are none, or if a country has two.
const findEvaluationColumns = (sheet: Sheet): Map<string, number> => {
  const columns = new Map<string, number>();
  sheet.header.forEach((header, i) => {
    const code = fold(header).match(EVALUATION_HEADER_RE)?.[1].toUpperCase();
    if (!code) return;
    const previous = columns.get(code);
    if (previous !== undefined) {
      fail(
        `Sheet "${sheet.name}" has two ${code}_Evaluation columns: ` +
          `${colLetter(previous)} and ${colLetter(i)}`,
      );
    }
    columns.set(code, i);
  });
  if (!columns.size) {
    fail(
      `Sheet "${sheet.name}" has no country evaluation columns (e.g. ` +
        `"BO_Evaluation")`,
    );
  }
  return columns;
};

interface CountryColumns {
  evaluation: number;
  justification: number;
  sources: number;
}

// The columns of each country in a language sheet: its "XX_Evaluation", and the
// Justification and the Sources in the two columns right after it, in either order.
// Stops if a country of the "Database" sheet is missing, or if the two columns after its
// evaluation can't be told apart as a Justification and a Sources column.
const findCountryColumns = (
  sheet: Sheet,
  countryCodes: string[],
  report: ScorecardReport,
): Map<string, CountryColumns> => {
  const evaluations = findEvaluationColumns(sheet);

  const unknown = Array.from(evaluations.keys()).filter(
    (code) => !countryCodes.includes(code),
  );
  if (unknown.length) {
    report.warnings.push(
      `[${sheet.name}] The evaluation columns of ${unknown.join(", ")} are NOT ` +
        `imported: these countries aren't in the "${SCORES_SHEET}" sheet.`,
    );
  }

  const columns = new Map<string, CountryColumns>();
  for (const code of countryCodes) {
    const evaluation =
      evaluations.get(code) ??
      fail(
        `Sheet "${sheet.name}" has no ${code}_Evaluation column (it is in the ` +
          `"${SCORES_SHEET}" sheet)`,
      );

    // the two columns after the evaluation, as they are listed in the messages
    const block = [evaluation + 1, evaluation + 2];
    const found = block.map((i) => describeColumn(sheet, i)).join(", ");

    // the one column of the block that has one of the keywords in its header
    const findInBlock = (field: string, keywords: string[]) => {
      const matches = block.filter((index) => {
        const header = fold(sheet.header[index] ?? "");
        return keywords.some((keyword) => header.includes(keyword));
      });
      if (matches.length !== 1) {
        fail(
          `Sheet "${sheet.name}": can't find the ${code} ${field} column - ` +
            `${matches.length ? "both" : "neither"} of the two columns after ` +
            `${code}_Evaluation (${colLetter(evaluation)}) ` +
            `${matches.length ? "contain" : "contains"} ` +
            `${keywords.map(quote).join(" or ")}. Found: ${found}`,
        );
      }
      return matches[0];
    };

    const justification = findInBlock("Justification", JUSTIFICATION_KEYWORDS);
    const sources = findInBlock("Sources", SOURCES_KEYWORDS);
    if (justification === sources) {
      fail(
        `Sheet "${sheet.name}": can't tell apart the ${code} Justification and ` +
          `Sources columns - the same column after ${code}_Evaluation ` +
          `(${colLetter(evaluation)}) looks like both. Found: ${found}`,
      );
    }

    columns.set(code, { evaluation, justification, sources });
  }
  return columns;
};

// The rows that have a question number (the others are blank or footer rows). Stops if
// there are none, or if a question number is repeated.
const questionRows = (sheet: Sheet, questionColumn: number) => {
  const rows: (Sheet["rows"][number] & { number: number })[] = [];
  const rowOf = new Map<number, number>();
  for (const row of sheet.rows) {
    const number = readQuestionNumber(row.cells[questionColumn]);
    if (number === null) continue;
    const previous = rowOf.get(number);
    if (previous !== undefined) {
      fail(
        `Sheet "${sheet.name}": question ${number} is repeated, in rows ` +
          `${previous} and ${row.rowNumber}`,
      );
    }
    rowOf.set(number, row.rowNumber);
    rows.push({ ...row, number });
  }
  if (!rows.length) fail(`No question rows found in sheet "${sheet.name}"`);
  return rows;
};

// --------------------------------------------------------------------------- //
// The "Database" sheet: the scores
// --------------------------------------------------------------------------- //

interface Scores {
  // in the order of the sheet
  countryCodes: string[];
  // {question number: {country code: score}}
  byQuestion: Map<number, Record<string, string>>;
}

const readScores = (
  workbook: ExcelJS.Workbook,
  report: ScorecardReport,
): Scores => {
  const sheet = readSheet(workbook, SCORES_SHEET);
  // only the question number and the evaluations are read; the texts come from the
  // language sheets
  const questionColumn = findColumn(sheet, COLUMN_HEADERS.questionNumber);
  const evaluationColumns = findEvaluationColumns(sheet);

  const byQuestion = new Map<number, Record<string, string>>();
  for (const { rowNumber, cells, number } of questionRows(
    sheet,
    questionColumn,
  )) {
    const scores: Record<string, string> = {};
    for (const [code, column] of Array.from(evaluationColumns)) {
      const { score, isText } = readScore(cells[column]);
      const where = `[${sheet.name}] Q${number} ${code}`;
      if (isText) {
        report.notes.push(`${where}: textual evaluation ${quote(score)}`);
      } else if (score && !ALLOWED_SCORES.includes(score)) {
        report.warnings.push(
          `${where}: unexpected score ${quote(score)} (row ${rowNumber}; ` +
            `allowed: ${ALLOWED_SCORES.join(", ")})`,
        );
      }
      scores[code] = score;
    }
    byQuestion.set(number, scores);
  }

  return { countryCodes: Array.from(evaluationColumns.keys()), byQuestion };
};

// --------------------------------------------------------------------------- //
// The language sheets: the texts
// --------------------------------------------------------------------------- //

interface SheetQuestion {
  number: number;
  dimension: string;
  categoryName: string;
  categoryId: string;
  text: string;
  // by country code
  justifications: Record<string, string>;
  sources: Record<string, string>;
}

// The questions of a language sheet, sorted by number. Stops if they aren't the same as
// in the "Database" sheet. Its scores are only compared with the "Database" ones.
const readLanguageSheet = (
  workbook: ExcelJS.Workbook,
  lang: ScorecardLanguage,
  scores: Scores,
  report: ScorecardReport,
): SheetQuestion[] => {
  const sheet = readSheet(workbook, LANGUAGE_SHEETS[lang]);
  const column = {
    dimension: findColumn(sheet, COLUMN_HEADERS.dimension),
    categoryName: findColumn(sheet, COLUMN_HEADERS.categoryName),
    categoryId: findColumn(sheet, COLUMN_HEADERS.categoryId),
    questionNumber: findColumn(sheet, COLUMN_HEADERS.questionNumber),
    question: findColumn(sheet, COLUMN_HEADERS.question),
  };
  const countryColumns = findCountryColumns(sheet, scores.countryCodes, report);

  const rows = questionRows(sheet, column.questionNumber).sort(
    (a, b) => a.number - b.number,
  );

  // the same questions as in the "Database" sheet
  const numbers = rows.map((row) => row.number);
  const expected = sortedNumbers(scores.byQuestion.keys());
  const missing = expected.filter((n) => !numbers.includes(n));
  const extra = numbers.filter((n) => !scores.byQuestion.has(n));
  if (missing.length || extra.length) {
    fail(
      `Sheet "${sheet.name}" doesn't have the same questions as the ` +
        `"${SCORES_SHEET}" sheet.` +
        (missing.length ? ` Missing: ${missing.join(", ")}.` : "") +
        (extra.length ? ` Not in "${SCORES_SHEET}": ${extra.join(", ")}.` : ""),
    );
  }

  return rows.map(({ cells, number }) => {
    const byCountry = (field: "justification" | "sources") =>
      Object.fromEntries(
        scores.countryCodes.map((code) => [
          code,
          cellText(cells[countryColumns.get(code)![field]]),
        ]),
      );

    for (const code of scores.countryCodes) {
      const score = readScore(cells[countryColumns.get(code)!.evaluation]).score;
      const expectedScore = scores.byQuestion.get(number)![code];
      if (score !== expectedScore) {
        report.warnings.push(
          `[${sheet.name}] Q${number} ${code}: score ${quote(score)} but ` +
            `${SCORES_SHEET} has ${quote(expectedScore)}`,
        );
      }
    }

    return {
      number,
      dimension: cellText(cells[column.dimension]).trim(),
      categoryName: cellText(cells[column.categoryName]).trim(),
      categoryId: cellText(cells[column.categoryId]).trim(),
      text: cellText(cells[column.question]),
      justifications: byCountry("justification"),
      sources: byCountry("sources"),
    };
  });
};

// --------------------------------------------------------------------------- //
// Structure: the dimensions and categories
// --------------------------------------------------------------------------- //

interface Structure {
  // in order of appearance
  dimensions: { numeral: string; nameEn: string }[];
  categories: { id: string; dimension: string; nameEn: string }[];
}

// The dimensions and categories of the questions of the English sheet, in order of
// appearance. Stops if a dimension has no numeral, if two dimensions have the same one,
// or if a category is in two dimensions.
const readStructure = (
  english: SheetQuestion[],
  report: ScorecardReport,
): Structure => {
  const sheetName = LANGUAGE_SHEETS[REFERENCE_LANG];
  // numeral -> English name
  const dimensions = new Map<string, string>();
  const categories = new Map<string, Structure["categories"][number]>();

  for (const question of english) {
    const where = `[${sheetName}] Q${question.number}`;

    const numeral =
      dimensionNumeral(question.dimension) ??
      fail(
        `${where}: the dimension ${quote(question.dimension)} doesn't start with ` +
          `a roman numeral, e.g. "I. Legal Frameworks". The numeral links it to ` +
          `its texts in the CMS.`,
      );
    const dimension = dimensions.get(numeral);
    if (dimension === undefined) {
      dimensions.set(numeral, question.dimension);
    } else if (dimension !== question.dimension) {
      fail(
        `${where}: the dimensions ${quote(dimension)} and ` +
          `${quote(question.dimension)} have the same numeral "${numeral}"`,
      );
    }

    const id = question.categoryId || fail(`${where} has no Category ID`);
    const category = categories.get(id);
    if (category === undefined) {
      categories.set(id, { id, dimension: numeral, nameEn: question.categoryName });
    } else if (category.dimension !== numeral) {
      fail(
        `${where}: category ${id} is in dimensions ${category.dimension} and ` +
          `${numeral}`,
      );
    } else if (category.nameEn !== question.categoryName) {
      report.warnings.push(
        `${where}: category ${id} has different names, ` +
          `${quote(category.nameEn)} and ${quote(question.categoryName)}; using ` +
          `the first one.`,
      );
    }
  }

  return {
    dimensions: Array.from(dimensions, ([numeral, nameEn]) => ({
      numeral,
      nameEn,
    })),
    categories: Array.from(categories.values()),
  };
};

// --------------------------------------------------------------------------- //
// Output of each language
// --------------------------------------------------------------------------- //

// The structure and questions of the English sheet, with the names and texts of the
// language's sheet and the scores of the "Database" sheet
const buildLanguageData = (
  lang: ScorecardLanguage,
  sheetQuestions: SheetQuestion[],
  english: SheetQuestion[],
  structure: Structure,
  scores: Scores,
  report: ScorecardReport,
): ScorecardLanguageData => {
  const sheetName = LANGUAGE_SHEETS[lang];

  // localized names, by dimension numeral and by Category ID; the first one wins
  const dimensionNames = new Map<string, string>();
  const categoryNames = new Map<string, string>();
  for (const question of sheetQuestions) {
    const numeral = dimensionNumeral(question.dimension);
    if (numeral && !dimensionNames.has(numeral)) {
      dimensionNames.set(numeral, question.dimension);
    }
    if (question.categoryId && !categoryNames.has(question.categoryId)) {
      categoryNames.set(question.categoryId, question.categoryName);
    }
  }

  // the localized name, or the English one if the sheet has none
  const localName = (name: string | undefined, nameEn: string, what: string) => {
    if (name) return name;
    if (lang !== REFERENCE_LANG) {
      report.warnings.push(
        `[${sheetName}] No name for ${what}; using the English one.`,
      );
    }
    return nameEn;
  };

  const dimensions = structure.dimensions.map(({ numeral, nameEn }) => {
    const name = localName(
      dimensionNames.get(numeral),
      nameEn,
      `dimension ${numeral} (no dimension starting with "${numeral}.")`,
    );
    return {
      numeral,
      name,
      title: name.replace(DIMENSION_NUMERAL_RE, ""),
      nameEn,
      categoryIds: structure.categories
        .filter((category) => category.dimension === numeral)
        .map((category) => category.id),
    };
  });

  const categories = structure.categories.map((category) => ({
    ...category,
    name: localName(
      categoryNames.get(category.id),
      category.nameEn,
      `category ${category.id}`,
    ),
  }));

  // every sheet has the same questions, sorted by number, so they are in the same order
  const questions = english.map((englishQuestion, i) => {
    const question = sheetQuestions[i];
    if (question.categoryId !== englishQuestion.categoryId) {
      report.warnings.push(
        `[${sheetName}] Q${question.number}: Category ID ` +
          `${quote(question.categoryId)} but the English sheet has ` +
          `${quote(englishQuestion.categoryId)}; using the English one.`,
      );
    }
    return {
      number: question.number,
      categoryId: englishQuestion.categoryId,
      text: question.text,
      scores: { ...scores.byQuestion.get(question.number)! },
      justifications: question.justifications,
      sources: question.sources,
    };
  });

  return { countryCodes: scores.countryCodes, dimensions, categories, questions };
};

// --------------------------------------------------------------------------- //
// Main
// --------------------------------------------------------------------------- //

const loadWorkbook = async (
  file: ArrayBuffer | Uint8Array,
): Promise<ExcelJS.Workbook> => {
  const workbook = new ExcelJS.Workbook();
  try {
    // the type of load() expects a Node Buffer, it reads any binary data
    await workbook.xlsx.load(
      (file instanceof Uint8Array
        ? file
        : new Uint8Array(file)) as unknown as ArrayBuffer,
    );
  } catch (error) {
    fail(
      `The file can't be read as an Excel workbook (.xlsx): ` +
        `${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return workbook;
};

const forEachLanguage = <T>(build: (_lang: ScorecardLanguage) => T) =>
  Object.fromEntries(
    SCORECARD_LANGUAGES.map((lang) => [lang, build(lang)]),
  ) as Record<ScorecardLanguage, T>;

export const parseScorecard = async (
  file: ArrayBuffer | Uint8Array,
): Promise<ParsedScorecard> => {
  const report: ScorecardReport = { errors: [], warnings: [], notes: [] };
  try {
    const workbook = await loadWorkbook(file);
    const scores = readScores(workbook, report);
    const sheets = forEachLanguage((lang) =>
      readLanguageSheet(workbook, lang, scores, report),
    );
    const english = sheets[REFERENCE_LANG];
    const structure = readStructure(english, report);
    const languages = forEachLanguage((lang) =>
      buildLanguageData(lang, sheets[lang], english, structure, scores, report),
    );
    return { languages, report };
  } catch (error) {
    if (!(error instanceof ScorecardError)) throw error;
    report.errors.push(error.message);
    return { languages: null, report };
  }
};