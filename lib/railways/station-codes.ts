// Indian Railways' station index lists CSTM as the old code for CSMT.
// Western Railway uses MMCT for Mumbai Central, formerly BCT.
// North Central Railway identifies the former ALD station as Prayagraj (PRYJ).
// East Central Railway records identify legacy MGS as Pt. Deen Dayal Upadhyaya Junction (DDU).
const PREVIOUS_CODES: Readonly<Record<string, string>> = { CSMT: "CSTM", MMCT: "BCT", PRYJ: "ALD", DDU: "MGS" };

export function stationCode(value?: string): string | undefined {
  const code = value?.trim().toUpperCase();
  if (!code) return undefined;
  return Object.keys(PREVIOUS_CODES).find(current => PREVIOUS_CODES[current] === code) ?? code;
}

export function stationCodeVariants(value: string): string[] {
  const canonical = stationCode(value);
  if (!canonical) return [];
  const previous = PREVIOUS_CODES[canonical];
  return previous ? [canonical, previous] : [canonical];
}
