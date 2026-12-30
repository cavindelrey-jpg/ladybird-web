export interface BrandConfig {
  id: string;
  appName: string;
  fullName: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  logoPath: string;
  faviconPath: string;
  voucherPrefix: string;
  academicSession: string;
  emailPlaceholder: string;
  themeStorageKey: string;
}

export const BRAND: BrandConfig = {
  id: "ladybird",
  appName: "Ladybird",
  fullName: "Ladybird Group of Schools",
  tagline: "High Moral Standards, Academic Excellence",
  primaryColor: "#C4321D",
  secondaryColor: "#141311",
  accentColor: "#C4321D",
  logoPath: "",
  faviconPath: "",
  voucherPrefix: "LB",
  academicSession: "2026/2027",
  emailPlaceholder: "name@ladybirdschools.com",
  themeStorageKey: "ladybird-theme",
};
