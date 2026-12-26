CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"detail" text,
	"incident_id" integer,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "containment_actions" (
	"id" serial PRIMARY KEY NOT NULL,
	"incident_id" integer NOT NULL,
	"type" text NOT NULL,
	"status" text DEFAULT 'recommended' NOT NULL,
	"requested_by" text,
	"approved_by" text,
	"result" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "containment_actions_type_valid" CHECK ("containment_actions"."type" in ('rotate_credential', 'invalidate_sessions', 'enforce_mfa', 'notify_owner')),
	CONSTRAINT "containment_actions_status_valid" CHECK ("containment_actions"."status" in ('recommended', 'pending_approval', 'executing', 'succeeded', 'failed')),
	CONSTRAINT "containment_actions_approved_before_running" CHECK ("containment_actions"."status" in ('recommended', 'pending_approval') or "containment_actions"."approved_by" is not null),
	CONSTRAINT "containment_actions_four_eyes" CHECK ("containment_actions"."approved_by" is null or "containment_actions"."approved_by" <> coalesce("containment_actions"."requested_by", ''))
);
--> statement-breakpoint
CREATE TABLE "identities" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"external_id" text,
	"role" text NOT NULL,
	"privilege" text NOT NULL,
	"mfa_enabled" boolean NOT NULL,
	"last_password_change" timestamp with time zone NOT NULL,
	CONSTRAINT "identities_email_unique" UNIQUE("email"),
	CONSTRAINT "identities_external_id_unique" UNIQUE("external_id"),
	CONSTRAINT "identities_privilege_valid" CHECK ("identities"."privilege" in ('admin', 'privileged', 'standard'))
);
--> statement-breakpoint
CREATE TABLE "identity_access" (
	"identity_id" integer NOT NULL,
	"service_id" integer NOT NULL,
	CONSTRAINT "identity_access_identity_id_service_id_pk" PRIMARY KEY("identity_id","service_id")
);
--> statement-breakpoint
CREATE TABLE "incident_exposures" (
	"incident_id" integer NOT NULL,
	"raw_exposure_id" integer PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "incidents" (
	"id" serial PRIMARY KEY NOT NULL,
	"dedup_key" text NOT NULL,
	"identifier" text NOT NULL,
	"identity_id" integer,
	"service_id" integer,
	"service_host" text,
	"credential_type" text NOT NULL,
	"score" integer NOT NULL,
	"severity" text NOT NULL,
	"score_breakdown" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"first_seen" timestamp with time zone NOT NULL,
	"last_seen" timestamp with time zone NOT NULL,
	"source_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "incidents_dedup_key_unique" UNIQUE("dedup_key"),
	CONSTRAINT "incidents_score_range" CHECK ("incidents"."score" between 0 and 100),
	CONSTRAINT "incidents_severity_valid" CHECK ("incidents"."severity" in ('critical', 'high', 'medium', 'low')),
	CONSTRAINT "incidents_status_valid" CHECK ("incidents"."status" in ('open', 'investigating', 'contained', 'dismissed'))
);
--> statement-breakpoint
CREATE TABLE "monitored_assets" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "monitored_assets_kind_valid" CHECK ("monitored_assets"."kind" in ('domain', 'email_pattern', 'service_identifier'))
);
--> statement-breakpoint
CREATE TABLE "raw_exposures" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"source_record_id" text NOT NULL,
	"outcome" text NOT NULL,
	"reject_reason" text,
	"identifier" text,
	"credential_type" text,
	"masked_secret" text,
	"fingerprint" text,
	"service_host" text,
	"matched_asset_id" integer,
	"leaked_at" timestamp with time zone,
	"ingested_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "raw_exposures_complete" CHECK ("raw_exposures"."outcome" = 'rejected' or ("raw_exposures"."identifier" is not null and "raw_exposures"."credential_type" is not null and "raw_exposures"."masked_secret" is not null and "raw_exposures"."fingerprint" is not null and "raw_exposures"."leaked_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"host" text NOT NULL,
	"criticality" text NOT NULL,
	CONSTRAINT "services_host_unique" UNIQUE("host"),
	CONSTRAINT "services_criticality_valid" CHECK ("services"."criticality" in ('critical', 'high', 'medium', 'low'))
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"auto_contain" boolean DEFAULT false NOT NULL,
	CONSTRAINT "settings_single_row" CHECK ("settings"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "containment_actions" ADD CONSTRAINT "containment_actions_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity_access" ADD CONSTRAINT "identity_access_identity_id_identities_id_fk" FOREIGN KEY ("identity_id") REFERENCES "public"."identities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity_access" ADD CONSTRAINT "identity_access_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_exposures" ADD CONSTRAINT "incident_exposures_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_exposures" ADD CONSTRAINT "incident_exposures_raw_exposure_id_raw_exposures_id_fk" FOREIGN KEY ("raw_exposure_id") REFERENCES "public"."raw_exposures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_identity_id_identities_id_fk" FOREIGN KEY ("identity_id") REFERENCES "public"."identities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_exposures" ADD CONSTRAINT "raw_exposures_matched_asset_id_monitored_assets_id_fk" FOREIGN KEY ("matched_asset_id") REFERENCES "public"."monitored_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_incident" ON "audit_log" USING btree ("incident_id");--> statement-breakpoint
CREATE UNIQUE INDEX "containment_actions_incident_type" ON "containment_actions" USING btree ("incident_id","type");--> statement-breakpoint
CREATE INDEX "identity_access_service" ON "identity_access" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "incident_exposures_incident" ON "incident_exposures" USING btree ("incident_id");--> statement-breakpoint
CREATE INDEX "incidents_status_score" ON "incidents" USING btree ("status","score");--> statement-breakpoint
CREATE INDEX "incidents_identity" ON "incidents" USING btree ("identity_id");--> statement-breakpoint
CREATE INDEX "incidents_service" ON "incidents" USING btree ("service_id");--> statement-breakpoint
CREATE UNIQUE INDEX "monitored_assets_kind_value" ON "monitored_assets" USING btree ("kind","value");--> statement-breakpoint
CREATE UNIQUE INDEX "raw_exposures_source_record" ON "raw_exposures" USING btree ("source","source_record_id");--> statement-breakpoint
CREATE INDEX "raw_exposures_outcome" ON "raw_exposures" USING btree ("outcome");--> statement-breakpoint
CREATE INDEX "raw_exposures_asset" ON "raw_exposures" USING btree ("matched_asset_id");