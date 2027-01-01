// RR-488 · the official facts the pages state, in ONE place, each with where and when it was read. Frozen source:
// _handoffs/factory/AlmiSwedish/SWEDISH_official_specs_2026-12.md and pack2026/SWEDISH_site_copy_fixes.md.
// A media figure is always called a media figure. The language test gets NO date: UHR gives none ("vid senare tillfälle", its test page
// and its questions page, read again on 1 January 2027) and the government has not decided. April–May 2027 is the next CIVICS test.
export const CHECKED_ON = "18 December 2026";
/** The language test only: the UHR and Migrationsverket pages were read again on this day. */
export const LANGUAGE_CHECKED_ON = "1 January 2027";
export const SRC = {
  uhrTest: "https://www.uhr.se/medborgarskapsprovet/om-medborgarskapsprovet/",
  uhrFaq: "https://www.uhr.se/medborgarskapsprovet/fragor-och-svar/",
  rules: "https://www.migrationsverket.se/en/news/2026-05-06-new-rules-for-swedish-citizenship-from-6-june-2026.html",
  moved: "https://www.migrationsverket.se/nyheter/2026-09-30-medborgarskapsprovet-i-svenska-kan-flyttas-fram.html",
  regulation: "https://data.riksdagen.se/dokument/sfs-2026-451.html",
  swedex: "https://www.folkuniversitetet.se/in-english/swedex-swedish-examinations/about-swedex/",
  tisus: "https://www.su.se/english/divisions/tisus---test-in-swedish-for-university-studies/about-tisus",
  sfi: "https://www.su.se/enheter/nationella-prov-i-sfi/om-sfi-proven",
  radio: "https://www.sverigesradio.se/artikel/eight-in-ten-pass-swedens-first-citizenship-civics-knowledge-test",
} as const;

export const PASS_MARK =
  "At the first civics test on 15 August 2026 (a try-out), candidates answered 60 questions, and up to 40 of them counted towards the result. UHR shows each candidate's pass mark in their own results account. Sveriges Radio and The Local reported that 28 of the 40 counted questions (70 %) were needed to pass.";
export const NEXT_TEST =
  "UHR has not yet announced the time limit or the number of questions for the next civics test, which is planned for April–May 2027.";
export const OUR_MOCK_FORMAT =
  "Our mocks have 60 questions in 90 minutes: the format reported for the August 2026 try-out.";

export const LANGUAGE_TEST =
  "UHR says the Swedish-language test will be introduced at a later time and gives no date. On 30 September 2026 Migrationsverket said the test may be introduced later than planned: UHR has recommended a postponement, and the government will decide when the test can start.";
export const LANGUAGE_NOW =
  "The Swedish-language requirement still applies, so until the test starts you show your Swedish in one of the other accepted ways.";

export const SOCIETY_PROOFS =
  "Knowledge of Swedish society can be shown, for example, by grades from Swedish compulsory or upper-secondary school, studies at municipal adult education (komvux) or a folk high school, or a pass in SFI course D. Otherwise you take the civics test.";
export const SWEDISH_PROOFS = [
  "Swedish or Swedish as a second language from year 9 of compulsory school, from upper-secondary school, or from municipal adult education (komvux)",
  "The highest SFI course (course D)",
  "Swedish from compulsory or upper-secondary school in another Nordic country",
  "Tisus (Test in Swedish for University Studies)",
  "Another Swedish test that shows, with a high degree of certainty, Swedish at a functional level",
] as const;
export const DECIDES = "Migrationsverket decides each case. Check its pages before you apply.";

export const FEE =
  "The civics test was free at the August 2026 try-out. Under the regulation on citizenship tests, a fee of SEK 2,000 applies to tests held from 2027 (some stateless refugees are exempt). UHR says it will publish details about the registration fee later.";
export const SWEDEX =
  "Swedex (Folkuniversitetet) is closing: from 31 December 2026 it will no longer be possible to take the Swedex examination, and retakes must also be done by then. For citizenship, use one of the accepted proofs.";
export const TISUS_IS =
  "Tisus is Stockholm University's test of the Swedish needed for university studies. Stockholm University does not state a CEFR level.";
export const GENERAL_SWEDISH =
  "There is no official exam called “Swedish B1–B2”. This section is general Swedish practice referenced to the CEFR levels B1–B2. It does not lead to a certificate.";

/** Years of residence (Migrationsverket, rules in force since 6 June 2026), for the checker. */
export const RESIDENCE_YEARS = [
  { id: "main", label: "None of these: the main rule", years: 8 },
  { id: "nordic", label: "I am a citizen of another Nordic country", years: 2 },
  { id: "stateless", label: "I am stateless", years: 5 },
  { id: "refugee", label: "I have refugee status", years: 7 },
  { id: "under21", label: "I am under 21", years: 7 },
  { id: "partner", label: "My husband, wife or partner is a Swedish citizen", years: 7 },
  { id: "identity", label: "I cannot prove my identity", years: 10 },
] as const;
export const INCOME_RULE =
  "The support rule asks for at least three income base amounts a year (about SEK 20,000 a month before tax) from long-term work, and no more than six months of income support in three years.";
