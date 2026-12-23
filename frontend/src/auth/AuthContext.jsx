import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured, supabase } from "../lib/supabaseClient.js";

const AuthContext = createContext(null);

function claimsToUser(claims) {
  if (!claims || !claims.sub) return null;
  return {
    id: claims.sub,
    email: claims.email || "",
    role: claims.role || "authenticated",
    isAnonymous: Boolean(claims.is_anonymous),
    fullName: claims.user_metadata?.full_name || "",
  };
}

export function AuthProvider({ children }) {
  const [claims, setClaims] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const loadClaims = useCallback(async () => {
    if (!supabase) {
      setClaims(null);
      setLoading(false);
      return null;
    }

    try {
      const { data, error } = await supabase.auth.getClaims();
      if (error || !data?.claims || data.claims.is_anonymous) {
        setClaims(null);
        return null;
      }
      setClaims(data.claims);
      return data.claims;
    } catch {
      setClaims(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;

    let active = true;

    loadClaims();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;

      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      }

      if (event === "SIGNED_OUT") {
        setIsPasswordRecovery(false);
        setClaims(null);
        setLoading(false);
        return;
      }

      // Defer getClaims() outside the auth callback to avoid lock contention during token refresh.
      setTimeout(() => {
        if (active) {
          loadClaims();
        }
      }, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadClaims]);

  const signIn = useCallback(async (email, password) => {
    if (!supabase) {
      return { error: new Error("Supabase Auth is not configured.") };
    }
    const result = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (!result.error) {
      await loadClaims();
    }
    return result;
  }, [loadClaims]);

  const signUp = useCallback(async (email, password, fullName = "") => {
    if (!supabase) {
      return { error: new Error("Supabase Auth is not configured.") };
    }
    const cleanedName = fullName.trim();
    const result = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: cleanedName ? { full_name: cleanedName } : undefined,
      },
    });
    if (!result.error && result.data?.session) {
      await loadClaims();
    }
    return result;
  }, [loadClaims]);

  const resetPasswordForEmail = useCallback(async (email) => {
    if (!supabase) {
      return { error: new Error("Supabase Auth is not configured.") };
    }
    return supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
  }, []);

  const updatePassword = useCallback(async (newPassword) => {
    if (!supabase) {
      return { error: new Error("Supabase Auth is not configured.") };
    }
    const result = await supabase.auth.updateUser({ password: newPassword });
    if (!result.error) {
      setIsPasswordRecovery(false);
      await loadClaims();
    }
    return result;
  }, [loadClaims]);

  const signOut = useCallback(async () => {
    if (!supabase) return { error: null };
    const result = await supabase.auth.signOut();
    setClaims(null);
    setIsPasswordRecovery(false);
    return result;
  }, []);

  const user = useMemo(() => claimsToUser(claims), [claims]);

  const value = useMemo(
    () => ({
      claims,
      user,
      loading,
      isAuthenticated: Boolean(claims?.sub && !claims?.is_anonymous),
      isConfigured: isSupabaseConfigured,
      isPasswordRecovery,
      signIn,
      signUp,
      resetPasswordForEmail,
      updatePassword,
      signOut,
      refreshAuth: loadClaims,
    }),
    [
      claims,
      user,
      loading,
      isPasswordRecovery,
      signIn,
      signUp,
      resetPasswordForEmail,
      updatePassword,
      signOut,
      loadClaims,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return ctx;
}
