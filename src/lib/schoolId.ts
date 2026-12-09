export const LADYBIRD_INSTITUTION_ID = "e57702a0-91b1-4dd3-8d31-29bb928d3114";
export const DEFAULT_INSTITUTION_ID = LADYBIRD_INSTITUTION_ID;

const KNOWN_SCHOOL_IDS: Record<string, string> = {
  ladybird: LADYBIRD_INSTITUTION_ID,
  lb: LADYBIRD_INSTITUTION_ID,
  cfpmi: "446007a8-4389-40eb-bfa7-5452541b5a1f",
  cf: "446007a8-4389-40eb-bfa7-5452541b5a1f",
  green_hill: "93f2afa1-aaa1-4d15-86e8-41a15b1f94c2",
  green_hills: "93f2afa1-aaa1-4d15-86e8-41a15b1f94c2",
  gh: "93f2afa1-aaa1-4d15-86e8-41a15b1f94c2",
};

export function resolveSchoolId(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return DEFAULT_INSTITUTION_ID;
  return KNOWN_SCHOOL_IDS[trimmed.toLowerCase()] ?? trimmed;
}
