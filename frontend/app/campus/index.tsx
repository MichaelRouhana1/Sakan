import { Redirect } from "expo-router";
import { CAMPUS_MOBILE_DEFAULT_HREF } from "@/constants/mobileNavConfig";

/** Native Campus skips the marketing home hub and lands straight in a tool. */
export default function CampusIndex() {
  return <Redirect href={CAMPUS_MOBILE_DEFAULT_HREF as never} />;
}
