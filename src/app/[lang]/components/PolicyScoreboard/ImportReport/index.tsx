import type { ScorecardReport } from "@/utils/policyScoreboard/parseScorecard";
import styles from "./style.module.css";

// What was found in the Excel file and the texts of the CMS. Shown only on the drafts
// deployment (STRAPI_DISPLAY_DRAFTS=true), so the editors can check them before publishing.
// For the editors only, so it's not translated, like the messages of the parser.

interface ImportReportProps {
  report: ScorecardReport;
}

const SECTIONS = [
  {
    key: "errors",
    title: "Errors",
    help: "The scoreboard can't be shown until they are fixed in the Excel file or the CMS.",
    className: styles.errors,
  },
  {
    key: "warnings",
    title: "Warnings",
    help: "The scoreboard is shown, but check them before publishing.",
    className: styles.warnings,
  },
  {
    key: "notes",
    title: "Notes",
    help: "For information.",
    className: styles.notes,
  },
] as const;

const ImportReport = ({ report }: ImportReportProps) => {
  const hasErrors = report.errors.length > 0;
  const hasWarnings = report.warnings.length > 0;
  const status = hasErrors
    ? `${report.errors.length} error(s)`
    : hasWarnings
      ? `${report.warnings.length} warning(s)`
      : "no problems found";

  return (
    <details
      className={`${styles.report} ${hasErrors ? styles.reportErrors : hasWarnings ? styles.reportWarnings : ""}`}
      open={hasErrors}
    >
      <summary className={styles.summary}>
        Draft preview - Excel file and CMS texts: {status}
      </summary>
      <div className={styles.content}>
        <p>
          This box is only shown on the drafts deployment. It lists what was
          found in the Excel file of the Policy Scoreboard Page and in its texts
          (countries, dimensions and categories). Publish the page in every
          language once it looks right.
        </p>
        {SECTIONS.map(({ key, title, help, className }) => {
          const messages = report[key];
          if (!messages.length) return null;
          return (
            <div key={key} className={className}>
              <h3 className={styles.sectionTitle}>
                {title} ({messages.length})
              </h3>
              <p className={styles.help}>{help}</p>
              <ul className={styles.list}>
                {messages.map((message, i) => (
                  <li key={`${i}-${message}`}>{message}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </details>
  );
};

export default ImportReport;
