export interface LocalizationSettings {
  countryCode: string;
  currencyCode: string;
  locale: string;
  timezone: string;
  timeFormat: "12h" | "24h";
}
export const COUNTRY_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  ) as readonly string[];
const defaults: Record<
  string,
  Omit<LocalizationSettings, "countryCode" | "timeFormat">
> = {
  PK: { currencyCode: "PKR", locale: "en-PK", timezone: "Asia/Karachi" },
  US: { currencyCode: "USD", locale: "en-US", timezone: "America/New_York" },
  GB: { currencyCode: "GBP", locale: "en-GB", timezone: "Europe/London" },
  AE: { currencyCode: "AED", locale: "en-AE", timezone: "Asia/Dubai" },
  SA: { currencyCode: "SAR", locale: "en-SA", timezone: "Asia/Riyadh" },
  CA: { currencyCode: "CAD", locale: "en-CA", timezone: "America/Toronto" },
  AU: { currencyCode: "AUD", locale: "en-AU", timezone: "Australia/Sydney" },
  NZ: { currencyCode: "NZD", locale: "en-NZ", timezone: "Pacific/Auckland" },
  IN: { currencyCode: "INR", locale: "en-IN", timezone: "Asia/Kolkata" },
  BD: { currencyCode: "BDT", locale: "en-BD", timezone: "Asia/Dhaka" },
  DE: { currencyCode: "EUR", locale: "de-DE", timezone: "Europe/Berlin" },
  FR: { currencyCode: "EUR", locale: "fr-FR", timezone: "Europe/Paris" },
  JP: { currencyCode: "JPY", locale: "ja-JP", timezone: "Asia/Tokyo" },
  CN: { currencyCode: "CNY", locale: "zh-CN", timezone: "Asia/Shanghai" },
  SG: { currencyCode: "SGD", locale: "en-SG", timezone: "Asia/Singapore" },
  MY: { currencyCode: "MYR", locale: "en-MY", timezone: "Asia/Kuala_Lumpur" },
  ZA: { currencyCode: "ZAR", locale: "en-ZA", timezone: "Africa/Johannesburg" },
};
export const localizationDefaults = (
  countryCode: string,
): LocalizationSettings => ({
  countryCode,
  ...(defaults[countryCode] ?? {
    currencyCode: "USD",
    locale: "en-US",
    timezone: "UTC",
  }),
  timeFormat: "12h",
});
export const countryOptions = (locale = "en") => {
  const names = new Intl.DisplayNames([locale], { type: "region" });
  return COUNTRY_CODES.map((value) => ({
    value,
    label: names.of(value) ?? value,
  })).sort((a, b) => a.label.localeCompare(b.label));
};
export const currencyOptions = (locale = "en") => {
  const names = new Intl.DisplayNames([locale], { type: "currency" });
  return Intl.supportedValuesOf("currency").map((value) => ({
    value,
    label: `${value} — ${names.of(value) ?? value}`,
  }));
};
export const timezoneOptions = () => Intl.supportedValuesOf("timeZone");
export const formatCurrency = (
  amount: number,
  currency = "USD",
  locale = "en-US",
) =>
  new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: "symbol",
    maximumFractionDigits: 2,
  }).format(amount) + (ambiguousCurrency(currency) ? ` ${currency}` : "");
export const formatDate = (
  date: Date | string,
  timezone = "UTC",
  locale = "en-US",
) =>
  new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(new Date(date));
export const formatTime = (
  date: Date | string,
  timezone = "UTC",
  locale = "en-US",
  timeFormat: "12h" | "24h" = "12h",
) =>
  new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    hour12: timeFormat === "12h",
    timeZone: timezone,
  }).format(new Date(date));
export const formatPhone = (phone: string, country = "US") => {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return phone;
  return phone.trim().startsWith("+")
    ? `+${digits}`
    : `${country === "PK" ? "+92" : country === "US" || country === "CA" ? "+1" : "+"}${digits.replace(/^0+/, "")}`;
};
export const isValidPhoneForCountry = (phone: string, country = "US") => {
  const normalized = phone.trim();
  if (!/^[+()\d.\s-]+$/.test(normalized)) return false;
  const digits = normalized.replace(/\D/g, "");
  if (country === "PK")
    return /^(?:92)?3\d{9}$/.test(digits) || /^03\d{9}$/.test(digits);
  if (country === "US" || country === "CA")
    return /^(?:1)?[2-9]\d{9}$/.test(digits);
  return digits.length >= 7 && digits.length <= 15;
};
const ambiguousCurrency = (currency: string) =>
  ["USD", "CAD", "AUD", "NZD", "SGD", "HKD", "MXN"].includes(currency);
