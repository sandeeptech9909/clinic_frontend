import { RegisterFlow } from "@/features/auth/register/register-flow";
import { skeletonClass } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Suspense } from "react";

export const metadata = {
  title: "Register your clinic",
  description:
    "Start a 2-month ClinicTurn Pro trial with no card: clinic details, confirm your email with a code, choose a password, and your desk opens.",
};

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center p-6">
          <div className={cn(skeletonClass, "h-[580px] w-full max-w-lg rounded-3xl")} />
        </div>
      }
    >
      <RegisterFlow />
    </Suspense>
  );
}
