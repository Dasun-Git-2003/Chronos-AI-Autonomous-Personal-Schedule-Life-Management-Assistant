import React, { createContext, useContext, useEffect, useState } from "react";
import { apiFetch, getStoredToken, setStoredToken } from "@/services/api";
import type { User, UserPreferences } from "@/types";

interface AuthContextValue {
  user: User | null;
  preferences: UserPreferences | null;
  loading: boolean;
  theme: "dark" | "light";
  toggleTheme: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (
    fullName: string,
    email: string,
    password: string,
    timezone?: string
  ) => Promise<void>;
  devLogin: (email?: string, fullName?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    const saved = localStorage.getItem("chronos_theme");
    return saved === "light" ? "light" : "dark";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("chronos_theme", theme);
  }, [theme]);

  const refreshProfile = async () => {
    if (!getStoredToken()) {
      setUser(null);
      setPreferences(null);
      setLoading(false);
      return;
    }
    try {
      const settings = await apiFetch<{ user: User; preferences: UserPreferences }>("/settings");
      setUser(settings.user);
      setPreferences(settings.preferences);
      if (settings.preferences.theme === "light" || settings.preferences.theme === "dark") {
        setTheme(settings.preferences.theme);
      }
    } catch {
      setStoredToken(null);
      setUser(null);
      setPreferences(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshProfile();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ access_token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.access_token);
    await refreshProfile();
  };

  const register = async (
    fullName: string,
    email: string,
    password: string,
    timezone = "Asia/Colombo"
  ) => {
    const res = await apiFetch<{ access_token: string; user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ full_name: fullName, email, password, timezone }),
    });
    setStoredToken(res.access_token);
    await refreshProfile();
  };

  const devLogin = async (email = "alex.mercer@example.com", fullName = "Alex Mercer") => {
    const res = await apiFetch<{ access_token: string; user: User }>("/auth/dev-login", {
      method: "POST",
      body: JSON.stringify({ email, full_name: fullName, timezone: "Asia/Colombo", role: "user" }),
    });
    setStoredToken(res.access_token);
    await refreshProfile();
  };

  const logout = async () => {
    await apiFetch("/auth/logout", { method: "POST" }).catch(() => undefined);
    setStoredToken(null);
    setUser(null);
    setPreferences(null);
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (user) {
      void apiFetch("/settings", {
        method: "PATCH",
        body: JSON.stringify({ theme: next }),
      }).catch(() => undefined);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        preferences,
        loading,
        theme,
        toggleTheme,
        login,
        register,
        devLogin,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
