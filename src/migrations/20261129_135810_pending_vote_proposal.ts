import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pending_votes" ADD COLUMN "proposal_name" varchar;
  ALTER TABLE "pending_votes" ADD COLUMN "proposal_url" varchar;
  ALTER TABLE "pending_votes" ADD COLUMN "proposal_location_note" varchar;
  ALTER TABLE "pending_votes" ADD COLUMN "proposal_description" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pending_votes" DROP COLUMN "proposal_name";
  ALTER TABLE "pending_votes" DROP COLUMN "proposal_url";
  ALTER TABLE "pending_votes" DROP COLUMN "proposal_location_note";
  ALTER TABLE "pending_votes" DROP COLUMN "proposal_description";`)
}
