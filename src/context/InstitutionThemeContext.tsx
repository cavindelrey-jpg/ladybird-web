import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { getInstitution, type Institution } from '../api/institutions';
import { applyInstitutionTheme } from '../theme/institutionTheme';
import { isSuccess } from '../lib/result';

const InstitutionThemeContext = createContext<Institution | null>(null);

export function InstitutionThemeProvider({ children }: { children: ReactNode }) {
  const { appUser } = useAuth();
  const [institution, setInstitution] = useState<Institution | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!appUser?.institution_id) {
      setInstitution(null);
      applyInstitutionTheme(null);
      return;
    }

    getInstitution(appUser.institution_id).then((result) => {
      if (cancelled) return;
      const next = isSuccess(result) ? result.value : null;
      setInstitution(next);
      applyInstitutionTheme(next);
    });

    return () => {
      cancelled = true;
    };
  }, [appUser?.institution_id]);

  return (
    <InstitutionThemeContext.Provider value={institution}>
      {children}
    </InstitutionThemeContext.Provider>
  );
}

export function useInstitutionTheme(): Institution | null {
  return useContext(InstitutionThemeContext);
}
