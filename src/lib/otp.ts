import { sha256 } from "./password";

export type CodePurpose = "REGISTER" | "RESET";

/**
 * Until mail is set up, the admin can let students through with any six digits (like the egovernance preview).
 * Never for staff or the administrator: anyone could then reset their password from the sign-in page.
 */
export const anyCodeApplies = (anyStudentCode: boolean, purpose: CodePurpose, kind: "STUDENT" | "STAFF") =>
  anyStudentCode && (purpose === "REGISTER" || kind === "STUDENT");

export const codeAccepted = (codeHash: string, code: string, anyCode: boolean) =>
  anyCode ? /^\d{6}$/.test(code.trim()) : codeHash === sha256(code.trim());
