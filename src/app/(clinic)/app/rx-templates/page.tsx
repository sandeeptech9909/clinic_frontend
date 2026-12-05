import { redirect } from "next/navigation";

/** The templates page became "Medicines & diagnoses". */
export default function RxTemplatesPage() {
  redirect("/app/rx-library");
}
