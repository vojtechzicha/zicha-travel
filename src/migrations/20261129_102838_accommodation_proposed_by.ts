import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "trip_accommodation_options" ADD COLUMN "proposed_by_id" integer;
  ALTER TABLE "trip_accommodation_options" ADD CONSTRAINT "trip_accommodation_options_proposed_by_id_participants_id_fk" FOREIGN KEY ("proposed_by_id") REFERENCES "public"."participants"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "trip_accommodation_options_proposed_by_idx" ON "trip_accommodation_options" USING btree ("proposed_by_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "trip_accommodation_options" DROP CONSTRAINT "trip_accommodation_options_proposed_by_id_participants_id_fk";
  
  DROP INDEX "trip_accommodation_options_proposed_by_idx";
  ALTER TABLE "trip_accommodation_options" DROP COLUMN "proposed_by_id";`)
}
