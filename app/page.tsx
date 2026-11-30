import { redirect } from "next/navigation";

// Temporary: Milestone 3 turns this into the dashboard.
export default function Home() {
  redirect("/plans");
}
