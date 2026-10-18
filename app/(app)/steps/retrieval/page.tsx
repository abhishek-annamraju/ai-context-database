import { redirect } from "next/navigation";
import { MOVED } from "@/lib/steps";

/** This step is now a tab of a merged step; old links land on it. */
export default function Moved() {
  redirect(MOVED["/steps/retrieval"]);
}
