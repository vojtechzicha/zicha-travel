import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "trip_accommodation_options" ADD COLUMN "lat" numeric;
  ALTER TABLE "trip_accommodation_options" ADD COLUMN "lng" numeric;
  ALTER TABLE "trip_accommodation_options_rels" ADD COLUMN "media_id" integer;
  ALTER TABLE "trip_accommodation_options_rels" ADD CONSTRAINT "trip_accommodation_options_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "trip_accommodation_options_rels_media_id_idx" ON "trip_accommodation_options_rels" USING btree ("media_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "trip_accommodation_options_rels" DROP CONSTRAINT "trip_accommodation_options_rels_media_fk";
  
  DROP INDEX "trip_accommodation_options_rels_media_id_idx";
  ALTER TABLE "trip_accommodation_options" DROP COLUMN "lat";
  ALTER TABLE "trip_accommodation_options" DROP COLUMN "lng";
  ALTER TABLE "trip_accommodation_options_rels" DROP COLUMN "media_id";`)
}
