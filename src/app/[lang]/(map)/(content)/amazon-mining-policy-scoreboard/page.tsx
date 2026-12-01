import { NextPage } from "next";
import { getMarkdownText, PERMITTED_LANGUAGES } from "@/utils/content";
import { isDraftsMode } from "@/cms/client";
import { getDictionary } from "@/get-dictionary";
import PolicyScoreboard from "@/app/[lang]/components/PolicyScoreboard";
import ImportReport from "@/app/[lang]/components/PolicyScoreboard/ImportReport";
import {
  getPolicyData,
  getPolicyScoreboardPage,
} from "@/app/[lang]/(map)/(content)/amazon-mining-policy-scoreboard/policy-scoreboard-data";
import Logo from "@/app/[lang]/components/Nav/logo.svg";
import Image from "next/image";
import Link from "next/link";

// Force dynamic rendering
export const dynamic = "force-dynamic";

interface PageProps {
  params: {
    lang: PERMITTED_LANGUAGES;
  };
}

export async function generateMetadata({ params: { lang } }: PageProps) {
  const page = await getPolicyScoreboardPage(lang);
  const dictionary = await getDictionary(lang);
  return {
    title: `${page?.title} - ${dictionary?.home?.title}`,
  };
}

const Page: NextPage<PageProps> = async ({ params: { lang } }) => {
  const { page, data, report } = await getPolicyData(lang);
  const { title, body } = page ?? {};

  const dictionary = await getDictionary(lang);

  return (
    <div>
      <Link href="/">
        <Image
          src={Logo}
          alt="Logo"
          width={114}
          height={68}
          style={{
            margin: 0,
            width: 114,
          }}
        />
      </Link>

      {title && <h1>{title}</h1>}
      {body && <div dangerouslySetInnerHTML={getMarkdownText(body)} />}
      {/* only on the drafts deployment, for the editors */}
      {isDraftsMode() && <ImportReport report={report} />}
      {data ? (
        <PolicyScoreboard data={data} dictionary={dictionary} />
      ) : (
        !isDraftsMode() && (
          <p>{dictionary?.policy_scoreboard?.data_unavailable}</p>
        )
      )}
    </div>
  );
};

export default Page;
