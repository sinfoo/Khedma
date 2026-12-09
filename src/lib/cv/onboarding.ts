import type { Profile } from "@/lib/types";
import { getProfileExtra } from "./profile-extra";

/**
 * True when the welcome wizard should open instead of the dashboard: it is not finished or skipped, and either the
 * user has set up nothing yet (no name, no CV) or left the wizard part-way (step past the first), so it resumes
 * where it stopped. Someone who filled the profile by hand without ever opening the wizard stays on step 1 and is
 * not sent there.
 */
export function needsOnboarding(profile: Pick<Profile, "name" | "cv_md">, state = getProfileExtra().onboarding): boolean {
  return !state.done && (state.step > 1 || (!profile.name.trim() && !profile.cv_md.trim()));
}
