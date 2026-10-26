import { RegisterForm } from "@/features/auth/register-form";
import { Suspense } from "react";

export const metadata = {
  title: "Register your clinic | ClinicTurn",
  description: "Create a ClinicTurn clinic with the clinic email. Verify that email, choose a plan, then add doctors from inside the desk.",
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
