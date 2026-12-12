/** The four prescription columns, in order: the Scribe review form, its headers and the SOAP & Prescription PDF. */
export const MED_COLUMNS = [
  { key: "name", label: "Medicine Name", hint: "As prescribed" },
  { key: "dose", label: "Dose per Time", hint: "e.g. 1 ml, 1 drop, 1 tab" },
  { key: "perDay", label: "Doses per Day", hint: "How many times a day" },
  { key: "days", label: "Duration (Days)", hint: "How many days" },
] as const;
