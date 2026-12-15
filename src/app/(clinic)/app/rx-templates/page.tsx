import { redirect } from "next/navigation";

/** Old /rx-templates URL: presets now live under Medicines & diagnoses → My prescriptions. */
export default function RxTemplatesPage() {
  redirect("/app/rx-library");
}
