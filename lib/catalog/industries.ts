export interface IndustryOption {
  value: string;
  label: string;
  group: string;
}
export interface ServiceTemplate {
  name: string;
  category: string;
  description: string;
  price: number;
  durationMinutes: number;
  pricingType: PricingType;
}
export type PricingType =
  "fixed" | "starting_from" | "per_session" | "per_hour" | "monthly" | "custom";

const groups: Record<string, readonly [string, string][]> = {
  "Health & wellness": [
    ["fitness_gym", "Fitness & Gym"],
    ["personal_training", "Personal Training"],
    ["martial_arts", "Martial Arts"],
    ["healthcare", "Healthcare"],
    ["dental", "Dental"],
    ["medical_clinic", "Medical Clinic"],
    ["mental_health", "Mental Health"],
    ["beauty_salon", "Beauty & Salon"],
    ["spa_wellness", "Spa & Wellness"],
  ],
  "Professional services": [
    ["legal_services", "Legal Services"],
    ["accounting_finance", "Accounting & Finance"],
    ["real_estate", "Real Estate"],
    ["property_management", "Property Management"],
    ["consulting", "Consulting"],
    ["marketing_agency", "Marketing Agency"],
    ["software_it", "Software & IT"],
  ],
  "Education & community": [
    ["education", "Education"],
    ["tutoring", "Tutoring"],
    ["nonprofit", "Nonprofit"],
  ],
  "Food & hospitality": [
    ["restaurant", "Restaurant"],
    ["cafe", "Cafe"],
    ["catering", "Catering"],
    ["hospitality", "Hospitality"],
    ["travel", "Travel"],
  ],
  "Retail & consumer": [
    ["ecommerce", "E-commerce"],
    ["retail", "Retail"],
    ["automotive", "Automotive"],
    ["auto_repair", "Auto Repair"],
    ["pet_services", "Pet Services"],
    ["veterinary", "Veterinary"],
  ],
  "Home & property": [
    ["home_services", "Home Services"],
    ["hvac", "HVAC"],
    ["plumbing", "Plumbing"],
    ["electrical", "Electrical"],
    ["cleaning", "Cleaning"],
    ["roofing", "Roofing"],
    ["landscaping", "Landscaping"],
    ["construction", "Construction"],
    ["moving_services", "Moving Services"],
  ],
  "Creative & events": [
    ["photography", "Photography"],
    ["events", "Events"],
  ],
  Other: [["other", "Other"]],
};

export const INDUSTRIES: readonly IndustryOption[] = Object.entries(
  groups,
).flatMap(([group, options]) =>
  options.map(([value, label]) => ({ value, label, group })),
);
export const industryLabel = (value: string, custom?: string | null) =>
  value === "other" && custom
    ? custom
    : (INDUSTRIES.find((option) => option.value === value)?.label ??
      value
        .split("_")
        .map((part) => part[0]?.toUpperCase() + part.slice(1))
        .join(" "));
export const isIndustryValue = (value: string) =>
  INDUSTRIES.some((option) => option.value === value);

export const canonicalIndustryValue = (value: string) => {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  const legacyAliases: Record<string, string> = {
    dental_care: "dental",
    gym: "fitness_gym",
    fitness: "fitness_gym",
    salon: "beauty_salon",
  };
  return (
    legacyAliases[normalized] ??
    INDUSTRIES.find(
      (option) =>
        option.value === normalized ||
        option.label.toLowerCase().replace(/[^a-z0-9]+/g, "_") === normalized,
    )?.value ??
    null
  );
};

export const SERVICE_TEMPLATES: Readonly<
  Record<string, readonly ServiceTemplate[]>
> = {
  fitness_gym: [
    [
      "Personal Training",
      "Personal Training",
      "One-to-one coaching tailored to the member's goals.",
      0,
      60,
      "per_session",
    ],
    [
      "Group Fitness",
      "Group Fitness",
      "Coach-led group fitness class.",
      0,
      60,
      "per_session",
    ],
    [
      "Strength Training",
      "Strength Training",
      "Structured strength and conditioning session.",
      0,
      60,
      "per_session",
    ],
    [
      "MMA Class",
      "MMA",
      "Mixed martial arts class for the appropriate experience level.",
      0,
      60,
      "per_session",
    ],
    ["Boxing Class", "Boxing", "Coach-led boxing class.", 0, 60, "per_session"],
    [
      "Muay Thai Class",
      "Muay Thai",
      "Coach-led Muay Thai class.",
      0,
      60,
      "per_session",
    ],
    [
      "Membership Consultation",
      "Membership",
      "A consultation to choose the right membership.",
      0,
      30,
      "custom",
    ],
  ].map(
    ([name, category, description, price, durationMinutes, pricingType]) => ({
      name: name as string,
      category: category as string,
      description: description as string,
      price: price as number,
      durationMinutes: durationMinutes as number,
      pricingType: pricingType as PricingType,
    }),
  ),
  personal_training: [
    [
      "Personal Training",
      "Personal Training",
      "One-to-one coaching tailored to the client's goals.",
      0,
      60,
      "per_session",
    ],
  ].map(
    ([name, category, description, price, durationMinutes, pricingType]) => ({
      name: name as string,
      category: category as string,
      description: description as string,
      price: price as number,
      durationMinutes: durationMinutes as number,
      pricingType: pricingType as PricingType,
    }),
  ),
  martial_arts: [
    ["MMA Class", "MMA", "Mixed martial arts class.", 0, 60, "per_session"],
    ["Boxing Class", "Boxing", "Coach-led boxing class.", 0, 60, "per_session"],
    [
      "Muay Thai Class",
      "Muay Thai",
      "Coach-led Muay Thai class.",
      0,
      60,
      "per_session",
    ],
    [
      "Jiu-Jitsu Class",
      "Jiu-Jitsu",
      "Coach-led Jiu-Jitsu class.",
      0,
      60,
      "per_session",
    ],
  ].map(
    ([name, category, description, price, durationMinutes, pricingType]) => ({
      name: name as string,
      category: category as string,
      description: description as string,
      price: price as number,
      durationMinutes: durationMinutes as number,
      pricingType: pricingType as PricingType,
    }),
  ),
  dental: [
    [
      "General Consultation",
      "Consultation",
      "Initial dental consultation.",
      0,
      30,
      "fixed",
    ],
    [
      "Teeth Cleaning",
      "Preventive Care",
      "Professional teeth cleaning appointment.",
      0,
      45,
      "fixed",
    ],
    [
      "Emergency Appointment",
      "Emergency Care",
      "Urgent dental assessment.",
      0,
      30,
      "starting_from",
    ],
  ].map(
    ([name, category, description, price, durationMinutes, pricingType]) => ({
      name: name as string,
      category: category as string,
      description: description as string,
      price: price as number,
      durationMinutes: durationMinutes as number,
      pricingType: pricingType as PricingType,
    }),
  ),
  hvac: [
    [
      "AC Repair",
      "HVAC",
      "Air-conditioning diagnosis and repair.",
      0,
      90,
      "starting_from",
    ],
    [
      "AC Maintenance",
      "HVAC",
      "Scheduled air-conditioning maintenance.",
      0,
      60,
      "fixed",
    ],
  ].map(
    ([name, category, description, price, durationMinutes, pricingType]) => ({
      name: name as string,
      category: category as string,
      description: description as string,
      price: price as number,
      durationMinutes: durationMinutes as number,
      pricingType: pricingType as PricingType,
    }),
  ),
};

export const serviceTemplatesFor = (industry: string) =>
  SERVICE_TEMPLATES[industry] ?? [];
export const serviceCategoriesFor = (industry: string) => [
  ...new Set(
    serviceTemplatesFor(industry).map((template) => template.category),
  ),
];
export const faqExamplesFor = (industry: string) =>
  industry === "fitness_gym" ||
  industry === "personal_training" ||
  industry === "martial_arts"
    ? [
        "Do you offer personal training?",
        "What classes do you offer?",
        "Are classes available for beginners?",
        "Do you offer one-to-one sessions?",
      ]
    : industry === "hvac"
      ? ["Do you offer emergency repair?"]
      : ["What services do you offer?", "How can I book an appointment?"];
