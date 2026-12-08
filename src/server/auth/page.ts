import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { pageDb } from "../page-data";
import { COOKIE_NAME } from "./policy";
import { getStaffBySession, type Staff } from "./staff";

/** The signed-in staff member for this request, looked up once per render (at request time, since sessions expire). */
const currentStaff = cache(async (): Promise<Staff | null> => {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  return getStaffBySession(await pageDb(), token);
});

/**
 * The signed-in staff member for an admin page. Without a valid session it sends the visitor to
 * sign in and back; an account on a temporary password is sent to change it first.
 */
export const requireStaffPage = cache(async (opts: { allowPasswordChange?: boolean } = {}): Promise<Staff> => {
  const staff = await currentStaff();
  if (!staff) {
    const path = (await headers()).get("x-pathname") || "/admin";
    redirect(`/admin/login?next=${encodeURIComponent(path)}`);
  }
  if (staff.mustChangePassword && !opts.allowPasswordChange) redirect("/admin/password");
  return staff;
});
