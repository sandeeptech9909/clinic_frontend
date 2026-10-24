import { LoginForm } from "@/features/auth/login-form";
import { Suspense } from "react";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center p-6">
          <div className="skeleton h-72 w-full max-w-[400px] rounded-xl" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
