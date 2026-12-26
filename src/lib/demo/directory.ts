import type { AssetKind, Criticality, Privilege } from "../domain/types";

/** Reference data for the fictional company the demo protects. */

export const DEMO_ASSETS: { kind: AssetKind; value: string }[] = [
  { kind: "domain", value: "acme.example" },
  { kind: "domain", value: "acmepay.example" },
  { kind: "email_pattern", value: "*@contractors.partner.example" },
  { kind: "service_identifier", value: "github:acme-org" },
];

export const DEMO_SERVICES: { name: string; host: string; criticality: Criticality }[] = [
  { name: "Cloud production", host: "cloud.acme.example", criticality: "critical" },
  { name: "Customer database", host: "db.acme.example", criticality: "critical" },
  { name: "Payments gateway", host: "gateway.acmepay.example", criticality: "critical" },
  { name: "Remote access VPN", host: "vpn.acme.example", criticality: "high" },
  { name: "Source control", host: "git.acme.example", criticality: "high" },
  { name: "Email", host: "mail.acme.example", criticality: "high" },
  { name: "CRM", host: "crm.acme.example", criticality: "medium" },
  { name: "HR portal", host: "people.acme.example", criticality: "medium" },
  { name: "Team wiki", host: "wiki.acme.example", criticality: "low" },
  { name: "Build dashboard", host: "builds.acme.example", criticality: "low" },
];

export interface DemoIdentity {
  email: string;
  externalId?: string;
  role: string;
  privilege: Privilege;
  mfaEnabled: boolean;
  /** Days before "now" that the password or key was last changed. */
  changedDaysAgo: number;
  access: string[];
}

export const DEMO_IDENTITIES: DemoIdentity[] = [
  {
    email: "deploy-admin@acme.example",
    role: "Cloud deployment admin",
    privilege: "admin",
    mfaEnabled: false,
    changedDaysAgo: 410,
    access: ["cloud.acme.example", "db.acme.example", "gateway.acmepay.example", "git.acme.example", "builds.acme.example"],
  },
  {
    email: "nadia.okafor@acme.example",
    role: "IT administrator",
    privilege: "admin",
    mfaEnabled: true,
    changedDaysAgo: 1,
    access: ["vpn.acme.example", "mail.acme.example", "people.acme.example", "wiki.acme.example"],
  },
  {
    email: "teo.lindqvist@acme.example",
    role: "Database engineer",
    privilege: "privileged",
    mfaEnabled: false,
    changedDaysAgo: 190,
    access: ["db.acme.example", "vpn.acme.example", "git.acme.example"],
  },
  {
    email: "ci-runner@acme.example",
    externalId: "github:acme-org/ci-runner",
    role: "Build automation",
    privilege: "privileged",
    mfaEnabled: true,
    changedDaysAgo: 2,
    access: ["git.acme.example", "builds.acme.example"],
  },
  {
    email: "ren.aoki@acmepay.example",
    role: "Payments operations lead",
    privilege: "privileged",
    mfaEnabled: true,
    changedDaysAgo: 45,
    access: ["gateway.acmepay.example", "crm.acme.example"],
  },
  {
    email: "sam.whitfield@acme.example",
    role: "Field engineer",
    privilege: "standard",
    mfaEnabled: false,
    changedDaysAgo: 230,
    access: ["vpn.acme.example", "wiki.acme.example"],
  },
  {
    email: "ivy.marchetti@acme.example",
    role: "Account manager",
    privilege: "standard",
    mfaEnabled: true,
    changedDaysAgo: 300,
    access: ["crm.acme.example", "mail.acme.example"],
  },
  {
    email: "omar.haddad@acme.example",
    role: "Marketing manager",
    privilege: "standard",
    mfaEnabled: false,
    changedDaysAgo: 120,
    access: ["mail.acme.example", "crm.acme.example", "wiki.acme.example"],
  },
  {
    email: "lena.brandt@contractors.partner.example",
    role: "Contract technical writer",
    privilege: "standard",
    mfaEnabled: true,
    changedDaysAgo: 1,
    access: ["wiki.acme.example"],
  },
  {
    email: "june.castellano@acme.example",
    role: "Recruiter",
    privilege: "standard",
    mfaEnabled: true,
    changedDaysAgo: 60,
    access: ["people.acme.example", "mail.acme.example"],
  },
  {
    email: "victor.sorensen@acme.example",
    role: "Office coordinator",
    privilege: "standard",
    mfaEnabled: true,
    changedDaysAgo: 90,
    access: ["wiki.acme.example", "mail.acme.example"],
  },
];
