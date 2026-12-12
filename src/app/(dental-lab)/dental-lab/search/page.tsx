import { redirect } from "next/navigation";

/** Search lives on the Orders screen now; old links land there. */
export default function Page() {
  redirect("/dental-lab/cases?view=all");
}
