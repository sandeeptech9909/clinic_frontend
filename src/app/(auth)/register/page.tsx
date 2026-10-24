import { RegisterForm } from "@/features/auth/register-form";
import { Suspense } from "react";

export const metadata = {
  title: "Register Your Practice — 30-Day Free Trial | ClinicTurn",
  description: "Start your 30-day free trial on ClinicTurn. Eliminate waiting room chaos with smart WhatsApp patient queues and TV lobby calling.",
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
