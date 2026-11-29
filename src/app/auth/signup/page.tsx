import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function SignupPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-nexus-bg px-4">
      <div className="w-full max-w-md rounded-2xl border border-nexus-border bg-nexus-card p-8">
        <div className="flex justify-center mb-6">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-nexus-primary to-nexus-secondary flex items-center justify-center">
            <Sparkles className="h-6 w-6 text-white" />
          </div>
        </div>
        <h1 className="text-2xl font-bold text-center">Create account</h1>
        <p className="mt-2 text-center text-sm text-nexus-muted">Full signup after Supabase · try the product now</p>
        <div className="mt-8 space-y-3">
          <Link href="/dashboard"><Button className="w-full">Open dashboard</Button></Link>
          <Link href="/auth/login" className="block text-center text-sm text-nexus-primary">Sign in</Link>
        </div>
      </div>
    </div>
  );
}
