"use server";

import { recoverPassword } from "@/utils/actions";
import { CUSTOMER_PROFILE_PATH } from "@/utils/customer-links";
import { customerName, getCustomerAccountUser, readCustomerAccount } from "@/utils/server/customer-account";

export async function readAccountMenuName() {
  const user = await getCustomerAccountUser();
  if (!user) return null;
  const account = await readCustomerAccount(user.accessToken);
  return account ? customerName(account) || null : null;
}

export async function sendAccountPasswordLink() {
  const user = await getCustomerAccountUser();
  if (!user) return null;
  const account = await readCustomerAccount(user.accessToken, CUSTOMER_PROFILE_PATH);
  const email = account?.email?.trim() || user.email?.trim();
  if (!email) return null;
  const result = await recoverPassword({ email });
  return result.success?.status === true ? email : null;
}
