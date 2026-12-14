/**
 * Age on reports and in the workspace. Only an exact date of birth gives an age; a spoken age ("about 2 years") is
 * never turned into a birth date. The rules live in the shared report kit (../report-kit/rules.ts).
 */
export { exactAge, ageText, parseBirthDate, exactBirthDate } from "../report-kit/rules.ts";
