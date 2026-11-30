import type { Database } from '../types/database';

type Institution = Database['public']['Tables']['institutions']['Row'];

/**
 * Ports lib/theme/institution_theme_engine.dart's override shape exactly:
 * only primary/secondary/accent/font ever change per institution.
 * Surfaces, radii, elevation and the type scale stay fixed — this is a
 * narrow re-tint, not a full re-skin.
 */
export function applyInstitutionTheme(institution: Institution | null): void {
  const root = document.documentElement.style;

  if (!institution) {
    root.removeProperty('--color-primary');
    root.removeProperty('--color-secondary');
    root.removeProperty('--color-accent');
    root.removeProperty('--font-display');
    root.removeProperty('--font-body');
    return;
  }

  if (institution.primary_color) root.setProperty('--color-primary', institution.primary_color);
  if (institution.secondary_color) root.setProperty('--color-secondary', institution.secondary_color);
  if (institution.accent_color) root.setProperty('--color-accent', institution.accent_color);
  if (institution.font_family) {
    root.setProperty('--font-display', institution.font_family);
    root.setProperty('--font-body', institution.font_family);
  }
}
