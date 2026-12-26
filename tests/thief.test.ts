import { describe, expect, it } from "vitest";
import { describeAttempt, readAttempt, thiefGotIn, tryAsThief } from "@/lib/domain/thief";

const rotate = (status: "recommended" | "succeeded" | "failed") => ({ type: "rotate_credential", status }) as const;
const sessions = (status: "recommended" | "succeeded" | "failed") => ({ type: "invalidate_sessions", status }) as const;

describe("tryAsThief", () => {
  it("only counts steps that succeeded", () => {
    const attempt = tryAsThief({ credentialType: "password", stillWorks: true, actions: [rotate("failed"), sessions("recommended")] });
    expect(attempt).toEqual({ credentialWorks: true, sessionWorks: true });
  });

  it("leaves the open session usable when only the password was replaced", () => {
    const attempt = tryAsThief({ credentialType: "password", stillWorks: true, actions: [rotate("succeeded"), sessions("failed")] });
    expect(attempt).toEqual({ credentialWorks: false, sessionWorks: true });
    expect(thiefGotIn(attempt)).toBe(true);
  });

  it("refuses a copy that was changed after the leak", () => {
    expect(tryAsThief({ credentialType: "api_key", stillWorks: false, actions: [rotate("recommended")] })).toEqual({ credentialWorks: false, sessionWorks: null });
  });

  it("treats a stolen session token as the session itself", () => {
    const actions = [rotate("recommended"), sessions("succeeded")];
    expect(tryAsThief({ credentialType: "session_token", stillWorks: true, actions })).toEqual({ credentialWorks: false, sessionWorks: null });
  });

  it("reads back exactly what it wrote, and nothing else", () => {
    for (const credentialWorks of [true, false]) {
      for (const sessionWorks of [true, false, null]) {
        expect(readAttempt(describeAttempt({ credentialWorks, sessionWorks }))).toEqual({ credentialWorks, sessionWorks });
      }
    }
    expect(readAttempt("Something else")).toBeNull();
    expect(readAttempt(null)).toBeNull();
  });
});
