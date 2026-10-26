import { RegisterForm } from "@/features/auth/register-form";
import { Suspense } from "react";

export const metadata = {
  title: "Register Your Practice — 30-Day Pro Trial | ClinicTurn",
  description: "Start a 30-day Pro trial on ClinicTurn. WhatsApp booking, live queues, and the clinic desk in one workspace.",
};

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center p-6">
          <div className="skeleton h-[580px] w-full max-w-lg rounded-3xl" />
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
