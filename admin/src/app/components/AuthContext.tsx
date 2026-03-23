import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { api } from "../services/api";

interface AdminUser {
  id: string;
  employeeId: string;
  name: string;
  initials: string;
  role: string; // 'admin' | 'manager'
  email?: string;
}

interface AuthContextType {
  isAuthenticated: boolean;
  initializing: boolean;
  user: AdminUser | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  initializing: true,
  user: null,
  login: async () => false,
  logout: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState<AdminUser | null>(null);

  // Restore session on mount — validate token against server
  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem("navratna_token");
      const savedUser = localStorage.getItem("navratna_user");

      if (!token || !savedUser) {
        setInitializing(false);
        return;
      }

      try {
        // Validate token with a lightweight endpoint
        await api.get("/me/profile");
        // Token is valid (or was refreshed by interceptor) — restore session
        setUser(JSON.parse(savedUser));
        setIsAuthenticated(true);
      } catch {
        // Token expired and refresh failed — clear storage
        localStorage.removeItem("navratna_token");
        localStorage.removeItem("navratna_refresh_token");
        localStorage.removeItem("navratna_user");
      } finally {
        setInitializing(false);
      }
    };
    restoreSession();
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    // Admin users login with employeeId (email field used as employeeId)
    const { data } = await api.post("/auth/login", {
      employeeId: email,
      password,
    });

    localStorage.setItem("navratna_token", data.accessToken);
    localStorage.setItem("navratna_refresh_token", data.refreshToken);
    localStorage.setItem("navratna_user", JSON.stringify({ ...data.user, email }));

    setUser({ ...data.user, email });
    setIsAuthenticated(true);
    return true;
  };

  const logout = () => {
    const refreshToken = localStorage.getItem("navratna_refresh_token");
    if (refreshToken) {
      // Best-effort server-side token revocation — don't block UI
      api.post("/auth/logout", { refreshToken }).catch(() => {});
    }
    localStorage.removeItem("navratna_token");
    localStorage.removeItem("navratna_refresh_token");
    localStorage.removeItem("navratna_user");
    setIsAuthenticated(false);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, initializing, user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
