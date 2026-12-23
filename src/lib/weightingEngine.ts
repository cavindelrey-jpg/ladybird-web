/**
 * Centralized Class-Specific Weighting Engine for CFPMI Web.
 *
 * Distinguishes Upper Primary, Lower Secondary, Form 4, Form 5, Upper Secondary,
 * and Custom / Vocational classes. Never hardcodes or fabricates class-specific
 * weights when the administrator has not yet configured them from the Golden Board /
 * Golden Book reference document.
 */

import { BRAND } from '../config/brand';

export type ClassLevelTier =
  | 'upper_primary'
  | 'lower_secondary'
  | 'form_4'
  | 'form_5'
  | 'upper_secondary'
  | 'custom';

export type WeightingMethod = 'subject_coefficients' | 'equal_unweighted';

export interface ClassTierMeta {
  tier: ClassLevelTier;
  label: string;
  description: string;
  examples: string;
}

export const CLASS_TIER_CATALOG: ClassTierMeta[] = [
  {
    tier: 'upper_primary',
    label: 'Upper Primary',
    description: 'Primary Classes 4, 5, 6 / CM1, CM2',
    examples: 'Class 4, Class 5, Class 6, Primary 5, CM2',
  },
  {
    tier: 'lower_secondary',
    label: 'Lower Secondary',
    description: 'Forms 1–3 / 6ème–4ème',
    examples: 'Form 1, Form 2, Form 3, 6e, 5e, 4e',
  },
  {
    tier: 'form_4',
    label: 'Form 4',
    description: 'Pre-examination secondary level (distinct weighting rules)',
    examples: 'Form 4, Form 4 Science, Form 4 Arts, Form 4 Technical, 3e',
  },
  {
    tier: 'form_5',
    label: 'Form 5',
    description: 'GCE O-Level / Examination class (distinct weighting rules)',
    examples: 'Form 5, Form 5 Science, Form 5 Arts, Form 5 Technical, 2nde',
  },
  {
    tier: 'upper_secondary',
    label: 'Upper Secondary',
    description: 'Lower Sixth & Upper Sixth / 1ère & Terminale',
    examples: 'Lower Sixth, Upper Sixth, LSS, USS, 1ere, Terminale',
  },
  {
    tier: 'custom',
    label: 'Vocational / Other Class',
    description: `${BRAND.appName} specialized & vocational training tracks`,
    examples: 'CAP, Probatoire, BTS, Industrial Electricity, Welding',
  },
];

export interface ClassWeightingProfile {
  id?: string;
  school_id: string;
  class_level: string;
  academic_year: string;
  class_tier: ClassLevelTier;
  profile_name: string;
  weighting_method: WeightingMethod;
  pass_threshold_on_20: number;
  excellence_threshold_on_20: number;
  required_subjects: string[];
  is_configured: boolean;
  reference_source: string;
  notes: string;
  updated_at?: string;
}

export interface SubjectCoefficientConfig {
  id?: string;
  school_id: string;
  class_level: string;
  subject: string;
  academic_year: string;
  coefficient: number;
  category: string;
  is_required?: boolean;
}

export interface ResolvedSubjectWeight {
  subject: string;
  weight: number;
  category: string;
  isExplicitlyConfigured: boolean;
  isRequired: boolean;
}

export interface ResolvedWeightingConfig {
  classLevel: string;
  classTier: ClassLevelTier;
  tierLabel: string;
  profileName: string;
  weightingMethod: WeightingMethod;
  passThresholdOn20: number;
  excellenceThresholdOn20: number;
  requiredSubjects: string[];
  isConfigured: boolean;
  referenceSource: string;
  notes: string;
  /** Human-readable identifier printed on every report card. */
  displayLabel: string;
  /** Deterministic compatibility signature used to guard cross-class comparisons. */
  compatibilitySignature: string;
  /** Non-null when Golden Board / admin weighting configuration is missing for this class. */
  missingConfigNotice: string | null;
  /** Subjects present in marks that have no explicit weight when subject_coefficients mode is active. */
  unweightedSubjects: string[];
  subjectWeights: Map<string, ResolvedSubjectWeight>;
}

/**
 * Automatically classifies a class name into its institutional tier so Form 1/2,
 * Form 4, Form 5, Upper Primary, and Upper Secondary are never silently collapsed.
 */
export function detectClassTier(classLevel: string): ClassLevelTier {
  const s = classLevel.trim().toLowerCase();
  if (!s) return 'custom';

  if (
    /\b(upper\s*primary|primary\s*[456][a-z]?|class\s*[456][a-z]?|p[456][a-z]?|cm\s*[12])\b/.test(
      s,
    )
  ) {
    return 'upper_primary';
  }
  if (/\b(form\s*4[a-z]?|f4[a-z]?|3e|3eme|3ème|troisieme|troisième)\b/.test(s)) {
    return 'form_4';
  }
  if (/\b(form\s*5[a-z]?|f5[a-z]?|2nde|seconde)\b/.test(s)) {
    return 'form_5';
  }
  if (
    /\b(lower\s*sixth|upper\s*sixth|sixth\s*form|lss|lsa|uss|usa|1ere|1ère|premiere|première|terminale|tle)\b/.test(
      s,
    )
  ) {
    return 'upper_secondary';
  }
  if (
    /\b(lower\s*secondary|form\s*[123][a-z]?|f[123][a-z]?|6e|6eme|6ème|5e|5eme|5ème|4e|4eme|4ème)\b/.test(
      s,
    )
  ) {
    return 'lower_secondary';
  }
  return 'custom';
}

export function getClassTierMeta(tier: ClassLevelTier): ClassTierMeta {
  return (
    CLASS_TIER_CATALOG.find((t) => t.tier === tier) ??
    CLASS_TIER_CATALOG[CLASS_TIER_CATALOG.length - 1]
  );
}

/**
 * Resolves the authoritative weighting configuration for a specific class.
 * Never fabricates numerical weights when unconfigured; instead documents
 * the missing Golden Board / Admin rule transparently.
 */
export function resolveClassWeighting(params: {
  classLevel: string;
  profiles: ClassWeightingProfile[];
  coefficients: SubjectCoefficientConfig[];
  observedSubjects?: string[];
}): ResolvedWeightingConfig {
  const { classLevel, profiles, coefficients, observedSubjects = [] } = params;
  const normClass = classLevel.trim().toLowerCase();
  const detectedTier = detectClassTier(classLevel);

  const profile = profiles.find(
    (p) => p.class_level.trim().toLowerCase() === normClass,
  );

  const classCoeffs = coefficients.filter(
    (c) => c.class_level.trim().toLowerCase() === normClass,
  );

  const classTier: ClassLevelTier = profile?.class_tier ?? detectedTier;
  const tierMeta = getClassTierMeta(classTier);
  const weightingMethod: WeightingMethod =
    profile?.weighting_method ?? 'subject_coefficients';
  const passThresholdOn20 =
    profile && profile.pass_threshold_on_20 > 0
      ? profile.pass_threshold_on_20
      : 10;
  const excellenceThresholdOn20 =
    profile && profile.excellence_threshold_on_20 >= passThresholdOn20
      ? profile.excellence_threshold_on_20
      : 14;

  const subjectWeights = new Map<string, ResolvedSubjectWeight>();
  for (const c of classCoeffs) {
    const key = c.subject.trim().toLowerCase();
    if (!key) continue;
    subjectWeights.set(key, {
      subject: c.subject.trim(),
      weight:
        weightingMethod === 'equal_unweighted'
          ? 1
          : c.coefficient > 0
            ? c.coefficient
            : 1,
      category: c.category || 'Core',
      isExplicitlyConfigured: true,
      isRequired: Boolean(c.is_required),
    });
  }

  // Merge required subjects from both profile.required_subjects and coefficient.is_required
  const requiredSet = new Map<string, string>();
  for (const req of profile?.required_subjects ?? []) {
    const clean = req.trim();
    if (clean) requiredSet.set(clean.toLowerCase(), clean);
  }
  for (const c of classCoeffs) {
    if (c.is_required && c.subject.trim()) {
      requiredSet.set(c.subject.trim().toLowerCase(), c.subject.trim());
    }
  }
  const requiredSubjects = Array.from(requiredSet.values()).sort((a, b) =>
    a.localeCompare(b),
  );

  // Detect observed subjects missing an explicit weight under subject_coefficients mode
  const unweightedSubjects: string[] = [];
  if (weightingMethod === 'subject_coefficients') {
    for (const subj of observedSubjects) {
      const clean = subj.trim();
      if (!clean) continue;
      if (!subjectWeights.has(clean.toLowerCase())) {
        unweightedSubjects.push(clean);
      }
    }
  }

  // Determine whether the class has an established weighting configuration
  const isConfigured = Boolean(
    profile?.is_configured ||
      (profile && weightingMethod === 'equal_unweighted') ||
      (classCoeffs.length > 0 && unweightedSubjects.length === 0),
  );

  const profileName =
    profile?.profile_name?.trim() ||
    `${tierMeta.label} — ${classLevel || 'Class'} Weighting`;

  const referenceSource =
    profile?.reference_source?.trim() ||
    (isConfigured
      ? 'Configured by School Administration'
      : 'Missing Golden Board / Golden Book Reference Configuration');

  let missingConfigNotice: string | null = null;
  if (!isConfigured) {
    if (classCoeffs.length === 0 && !profile) {
      missingConfigNotice =
        `Weighting rules for "${classLevel || tierMeta.label}" (${tierMeta.label}) are not yet configured. ` +
        `Per ${BRAND.appName} policy, weights are not invented automatically—enter the official Golden Board / Golden Book subject weights in Weighting Configuration before approving or publishing report cards (draft preview uses 1x raw marks).`;
    } else if (unweightedSubjects.length > 0) {
      missingConfigNotice =
        `Missing configured subject weight(s) for ${classLevel}: ${unweightedSubjects.join(', ')}. ` +
        `Configure weights for these subjects before approval and publication.`;
    } else if (profile && !profile.is_configured) {
      missingConfigNotice =
        `Weighting profile "${profile.profile_name}" is marked as draft/unverified. Confirm and save the weighting configuration before publishing.`;
    }
  }

  const displayLabel = isConfigured
    ? `${profileName} (${tierMeta.label} · ${
        weightingMethod === 'equal_unweighted'
          ? 'Equal Unweighted'
          : `${classCoeffs.length} Subject Weight${classCoeffs.length === 1 ? '' : 's'}`
      } · Pass ≥ ${passThresholdOn20}/20)`
    : `Unconfigured (${tierMeta.label} — Pending Golden Board / Admin Weighting Rules · Draft Preview 1x)`;

  // Deterministic compatibility signature: two classes are comparable ONLY if
  // they share the same classTier, weightingMethod, passThreshold, and explicit weight rules.
  const weightPairs = Array.from(subjectWeights.values())
    .sort((a, b) => a.subject.localeCompare(b.subject))
    .map((w) => `${w.subject.toLowerCase()}=${w.weight}`)
    .join(',');

  const compatibilitySignature = isConfigured
    ? `${classTier}::${weightingMethod}::pass=${passThresholdOn20}::${
        weightingMethod === 'equal_unweighted' ? 'eq1' : weightPairs
      }`
    : `unconfigured::${classTier}::${normClass}`;

  return {
    classLevel,
    classTier,
    tierLabel: tierMeta.label,
    profileName,
    weightingMethod,
    passThresholdOn20,
    excellenceThresholdOn20,
    requiredSubjects,
    isConfigured,
    referenceSource,
    notes: profile?.notes ?? '',
    displayLabel,
    compatibilitySignature,
    missingConfigNotice,
    unweightedSubjects,
    subjectWeights,
  };
}

/**
 * Prevents misleading cross-class average rankings when classes use incompatible
 * weighting systems (e.g., Form 4 vs Form 5 vs Upper Primary).
 */
export function areWeightingConfigsComparable(
  a: ResolvedWeightingConfig,
  b: ResolvedWeightingConfig,
): boolean {
  if (!a.isConfigured || !b.isConfigured) return false;
  if (a.classTier !== b.classTier) return false;
  if (a.weightingMethod !== b.weightingMethod) return false;
  if (a.passThresholdOn20 !== b.passThresholdOn20) return false;
  return true;
}

export function getSubjectWeightFromResolved(
  config: ResolvedWeightingConfig,
  subject: string,
): ResolvedSubjectWeight {
  const key = subject.trim().toLowerCase();
  const found = config.subjectWeights.get(key);
  if (found) return found;
  return {
    subject: subject.trim(),
    weight: 1,
    category: 'Core',
    isExplicitlyConfigured: config.weightingMethod === 'equal_unweighted',
    isRequired: config.requiredSubjects.some(
      (r) => r.trim().toLowerCase() === key,
    ),
  };
}
