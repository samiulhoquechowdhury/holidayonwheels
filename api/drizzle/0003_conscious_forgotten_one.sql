CREATE TABLE "vehicles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"blurb" text NOT NULL,
	"seats" integer NOT NULL,
	"surcharge" integer DEFAULT 0 NOT NULL,
	"hero_alt" text NOT NULL,
	"image" text,
	"status" "publish_state" DEFAULT 'published' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicles_slug_unique" UNIQUE("slug"),
	CONSTRAINT "vehicles_seats_positive" CHECK ("vehicles"."seats" > 0),
	CONSTRAINT "vehicles_surcharge_nonneg" CHECK ("vehicles"."surcharge" >= 0)
);
--> statement-breakpoint
CREATE INDEX "vehicles_status_idx" ON "vehicles" USING btree ("status","sort_order");--> statement-breakpoint
CREATE INDEX "vehicles_seats_idx" ON "vehicles" USING btree ("seats");