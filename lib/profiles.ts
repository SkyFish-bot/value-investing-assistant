import index from "./profiles-index.json";
export interface CompanyProfile {
  ticker: string;
  intro: string;
  facts: [string, string][];
  history: string;
  current: string;
}
const profiles = index as unknown as Record<string, CompanyProfile>;
export function getProfile(ticker: string): CompanyProfile | null {
  return profiles[ticker.toUpperCase()] ?? null;
}
