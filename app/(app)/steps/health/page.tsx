import { redirect } from "next/navigation";
import { MOVED } from "@/lib/steps";

/** The health check is now a tab of Step 5; old links land on it. */
export default function Moved() {
  redirect(MOVED["/steps/health"]);
}
