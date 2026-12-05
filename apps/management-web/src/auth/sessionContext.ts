import type { Session } from "@supabase/supabase-js";
import type { UserRole } from "@ielts/contracts";
import { createContext, useContext } from "react";

export type AuthContextValue = {
  session: Session | null;
  roles: UserRole[];
  isLoading: boolean;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
