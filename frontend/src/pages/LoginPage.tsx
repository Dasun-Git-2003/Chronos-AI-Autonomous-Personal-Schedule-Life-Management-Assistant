import React, { useState } from "react";
import { Clock, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/services/api";

export function LoginPage() {
  const { devLogin } = useAuth();
  const [email, setEmail] = useState("alex.mercer@example.com");
  const [fullName, setFullName] = useState("Alex Mercer");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await devLogin(email, fullName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ mode: string; authorization_url: string | null; message?: string }>(
        "/auth/google"
      );
      if (res.authorization_url) {
        window.location.href = res.authorization_url;
      } else {
        setError(res.message || "Google OAuth not configured; use Developer Sign-In below.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start Google sign-in");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md border-border/80">
        <CardHeader className="text-center space-y-2 pb-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl">Chronos AI</CardTitle>
          <CardDescription>
            Autonomous Personal Schedule &amp; Life Management Assistant
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </div>
          )}

          <Button type="button" variant="outline" className="w-full" onClick={() => void handleGoogleLogin()}>
            <ShieldCheck className="h-4 w-4 text-primary" />
            Continue with Google OAuth
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">Local / Mock Mode</span>
            </div>
          </div>

          <form onSubmit={(e) => void handleDevLogin(e)} className="space-y-3">
            <div>
              <label htmlFor="login-name" className="mb-1 block text-xs font-medium text-muted-foreground">
                Full Name
              </label>
              <Input
                id="login-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-muted-foreground">
                Email Address
              </label>
              <Input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              <Sparkles className="h-4 w-4" />
              {loading ? "Signing in..." : "Enter Chronos Workspace"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
