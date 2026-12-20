import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/shared/lib/supabase';
import type { BusinessSummary, UserProfile } from '@/features/auth/types';

interface AuthContextValue {
  session: Session | null;
  profile: UserProfile | null;
  business: BusinessSummary | null;
  isLoading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<BusinessSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserContext = useCallback(async (activeSession: Session | null) => {
    if (!activeSession) {
      setProfile(null);
      setBusiness(null);
      setAuthError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setAuthError(null);

    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('id, business_id, full_name, role, is_active')
      .eq('id', activeSession.user.id)
      .eq('is_active', true)
      .maybeSingle();

    if (profileErr || !profileData) {
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setBusiness(null);
      setAuthError('Tu usuario no tiene un perfil activo asignado al negocio.');
      setIsLoading(false);
      return;
    }

    const typedProfile = profileData as UserProfile;

    const { data: bizData, error: bizErr } = await supabase
      .from('businesses')
      .select('id, name, doc_type, doc_number, dv, department, city, default_tax_rate')
      .eq('id', typedProfile.business_id)
      .single();

    if (bizErr || !bizData) {
      setAuthError('No se pudo cargar la informacion del negocio.');
      setIsLoading(false);
      return;
    }

    setProfile(typedProfile);
    setBusiness(bizData as BusinessSummary);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      void loadUserContext(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      void loadUserContext(newSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const signIn = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error('Correo o contrasena incorrectos.');
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setBusiness(null);
  }, []);

  const value = useMemo(
    () => ({ session, profile, business, isLoading, authError, signIn, signOut }),
    [session, profile, business, isLoading, authError, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}