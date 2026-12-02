import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../services/api";
import { AuthContext } from "./authContextValue";

const TOKEN_KEY = "estimate-builder-session";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }

    apiFetch("http://localhost:5000/api/auth/me")
      .then(async (response) => {
        if (!response.ok) {
          localStorage.removeItem(TOKEN_KEY);
          return;
        }
        const data = await response.json();
        setUser(data.user);
      })
      .catch((error) => {
        console.error("Session validation failed:", error);
        localStorage.removeItem(TOKEN_KEY);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const expireSession = () => {
      localStorage.removeItem(TOKEN_KEY);
      setUser(null);
    };
    window.addEventListener("auth:expired", expireSession);
    return () => window.removeEventListener("auth:expired", expireSession);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isSuperAdmin: user?.role === "SUPER_ADMIN",
      isEstimator: user?.role === "ESTIMATOR",
      isMember: user?.role === "MEMBER",
      async signIn(email, password) {
        const response = await apiFetch("http://localhost:5000/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to sign in");
        localStorage.setItem(TOKEN_KEY, data.token);
        setUser(data.user);
        return data.user;
      },
      async signOut() {
        try {
          const response = await apiFetch("http://localhost:5000/api/auth/logout", {
            method: "POST",
          });
          if (!response.ok) throw new Error("Unable to sign out from this session");
        } finally {
          localStorage.removeItem(TOKEN_KEY);
          setUser(null);
        }
      },
    }),
    [loading, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
