import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import api, { errText } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound } from "lucide-react";

export default function ForgotPassword() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState("email");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const requestCode = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email: email.trim() });
      setNotice(data.message || "If that email is registered, we sent a 6-digit code.");
      setStep("code");
    } catch (err) {
      setError(errText(err.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const reset = async (e) => {
    e.preventDefault();
    setError("");
    if (next !== confirm) return setError("New passwords do not match");
    if (next.length < 6) return setError("New password must be at least 6 characters");
    setSaving(true);
    try {
      const { data } = await api.post("/auth/reset-password", {
        email: email.trim(),
        code: code.trim(),
        new_password: next,
      });
      setUser(data);
      navigate(data.must_change_password ? "/change-password" : "/");
    } catch (err) {
      setError(errText(err.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-6" data-testid="forgot-password-page">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="h-12 w-12 mx-auto rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
            <KeyRound className="h-6 w-6 text-cyan-400" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white mt-4" data-testid="forgot-password-title">Reset your password</h1>
          <p className="text-slate-400 text-sm mt-2">We’ll email a 6-digit code to the address on your Mukman account.</p>
        </div>

        {step === "email" ? (
          <form onSubmit={requestCode} className="space-y-4" data-testid="forgot-password-email-form">
            <div className="space-y-2">
              <Label className="text-slate-300">Work email</Label>
              <Input type="email" data-testid="forgot-email-input" value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="you@mukman.in" className="bg-slate-900 border-slate-700 text-white placeholder:text-slate-500 focus-visible:ring-cyan-500 h-11" required />
            </div>
            {error && <div data-testid="forgot-password-error" className="text-sm text-rose-400 bg-rose-950/40 border border-rose-800/50 rounded-lg px-3 py-2">{error}</div>}
            <Button type="submit" data-testid="forgot-send-code-button" disabled={saving}
              className="w-full h-11 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold">
              {saving ? "Sending…" : "Email me a code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={reset} className="space-y-4" data-testid="forgot-password-code-form">
            {notice && <div data-testid="forgot-password-notice" className="text-sm text-cyan-200 bg-cyan-950/40 border border-cyan-800/50 rounded-lg px-3 py-2">{notice}</div>}
            <div className="space-y-2">
              <Label className="text-slate-300">6-digit code</Label>
              <Input inputMode="numeric" autoComplete="one-time-code" data-testid="forgot-code-input" value={code} onChange={(e) => setCode(e.target.value)}
                placeholder="000000" className="bg-slate-900 border-slate-700 text-white placeholder:text-slate-500 focus-visible:ring-cyan-500 h-11 tracking-[0.3em]" required />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">New password</Label>
              <Input type="password" data-testid="forgot-new-password-input" value={next} onChange={(e) => setNext(e.target.value)}
                className="bg-slate-900 border-slate-700 text-white focus-visible:ring-cyan-500 h-11" required />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Confirm new password</Label>
              <Input type="password" data-testid="forgot-confirm-password-input" value={confirm} onChange={(e) => setConfirm(e.target.value)}
                className="bg-slate-900 border-slate-700 text-white focus-visible:ring-cyan-500 h-11" required />
            </div>
            {error && <div data-testid="forgot-password-error" className="text-sm text-rose-400 bg-rose-950/40 border border-rose-800/50 rounded-lg px-3 py-2">{error}</div>}
            <Button type="submit" data-testid="forgot-reset-button" disabled={saving}
              className="w-full h-11 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold">
              {saving ? "Updating…" : "Set new password"}
            </Button>
            <button type="button" data-testid="forgot-resend-button" onClick={() => { setStep("email"); setError(""); }}
              className="w-full text-sm text-slate-400 hover:text-white">Use a different email</button>
          </form>
        )}

        <p className="text-center text-sm text-slate-500 mt-6">
          <Link to="/login" data-testid="forgot-back-to-login" className="text-cyan-400 hover:text-cyan-300">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
