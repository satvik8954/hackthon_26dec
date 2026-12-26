import type { ActionType } from "../domain/types";

/**
 * SIMULATED connectors. Nothing here contacts a real system: each function
 * waits briefly and returns a message. A real deployment would implement the
 * same Connector type against an identity provider, cloud IAM or chat API.
 */

export interface ConnectorRequest {
  /** Stable per action, so a real provider could ignore a duplicate call. */
  idempotencyKey: string;
  identifier: string;
  serviceName: string;
  serviceHost: string | null;
  attempt: number;
}

export interface ConnectorResult {
  ok: boolean;
  message: string;
}

export type Connector = (request: ConnectorRequest) => Promise<ConnectorResult>;

const LATENCY_MS = process.env.NODE_ENV === "test" ? 0 : 250;

const respond = async (ok: boolean, message: string): Promise<ConnectorResult> => {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  return { ok, message: `Simulated: ${message}` };
};

export const connectors: Record<ActionType, Connector> = {
  rotate_credential: ({ serviceName }) =>
    respond(true, `old credential revoked on ${serviceName} and a new one issued`),

  invalidate_sessions: ({ serviceHost, serviceName, attempt }) =>
    // Deliberate, repeatable fault so the failure and retry path can be shown.
    serviceHost === "vpn.acme.example" && attempt === 1
      ? respond(false, `${serviceName} timed out before confirming sessions were closed`)
      : respond(true, `active sessions on ${serviceName} closed`),

  enforce_mfa: ({ identifier }) => respond(true, `MFA required for ${identifier} at next sign-in`),

  notify_owner: ({ identifier }) => respond(true, `message queued for the owner of ${identifier}`),
};
