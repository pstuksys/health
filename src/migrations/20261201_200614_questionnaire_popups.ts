import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-vercel-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_questionnaire_block_display" AS ENUM('inline', 'modal');
  CREATE TYPE "public"."enum__questionnaire_block_v_display" AS ENUM('inline', 'modal');
  CREATE TYPE "public"."enum_questionnaires_cta_link_type" AS ENUM('internal', 'external');
  ALTER TYPE "public"."enum_pages_hero_c_t_a_button_link_type" ADD VALUE 'questionnaire';
  ALTER TYPE "public"."enum_pages_hero_secondary_c_t_a_link_type" ADD VALUE 'questionnaire';
  ALTER TYPE "public"."enum__pages_v_version_hero_c_t_a_button_link_type" ADD VALUE 'questionnaire';
  ALTER TYPE "public"."enum__pages_v_version_hero_secondary_c_t_a_link_type" ADD VALUE 'questionnaire';
  CREATE TABLE "questionnaires_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pages_id" integer,
  	"blogs_id" integer
  );
  
  ALTER TABLE "questionnaire_block" ADD COLUMN "display" "enum_questionnaire_block_display" DEFAULT 'inline';
  ALTER TABLE "questionnaire_block" ADD COLUMN "button_label" varchar DEFAULT 'Start the free screener';
  ALTER TABLE "pages" ADD COLUMN "hero_c_t_a_button_questionnaire_id" integer;
  ALTER TABLE "pages" ADD COLUMN "hero_secondary_c_t_a_questionnaire_id" integer;
  ALTER TABLE "_questionnaire_block_v" ADD COLUMN "display" "enum__questionnaire_block_v_display" DEFAULT 'inline';
  ALTER TABLE "_questionnaire_block_v" ADD COLUMN "button_label" varchar DEFAULT 'Start the free screener';
  ALTER TABLE "_pages_v" ADD COLUMN "version_hero_c_t_a_button_questionnaire_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_hero_secondary_c_t_a_questionnaire_id" integer;
  ALTER TABLE "questionnaires" ADD COLUMN "title" varchar DEFAULT 'Free sleep screener';
  ALTER TABLE "questionnaires" ADD COLUMN "description" varchar DEFAULT 'Answer a few quick questions to find out whether your symptoms may be linked to a sleep disorder. It takes less than a minute.';
  ALTER TABLE "questionnaires" ADD COLUMN "cta_label" varchar DEFAULT 'Book a call with our doctor';
  ALTER TABLE "questionnaires" ADD COLUMN "cta_link_type" "enum_questionnaires_cta_link_type" DEFAULT 'external';
  ALTER TABLE "questionnaires" ADD COLUMN "cta_external_href" varchar DEFAULT '#book-video-consultation';
  ALTER TABLE "questionnaires" ADD COLUMN "disclaimer" varchar DEFAULT 'This screener is not a diagnosis. Your answers stay in your browser and are not stored or sent anywhere.';
  ALTER TABLE "questionnaires_rels" ADD CONSTRAINT "questionnaires_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."questionnaires"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "questionnaires_rels" ADD CONSTRAINT "questionnaires_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "questionnaires_rels" ADD CONSTRAINT "questionnaires_rels_blogs_fk" FOREIGN KEY ("blogs_id") REFERENCES "public"."blogs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "questionnaires_rels_order_idx" ON "questionnaires_rels" USING btree ("order");
  CREATE INDEX "questionnaires_rels_parent_idx" ON "questionnaires_rels" USING btree ("parent_id");
  CREATE INDEX "questionnaires_rels_path_idx" ON "questionnaires_rels" USING btree ("path");
  CREATE INDEX "questionnaires_rels_pages_id_idx" ON "questionnaires_rels" USING btree ("pages_id");
  CREATE INDEX "questionnaires_rels_blogs_id_idx" ON "questionnaires_rels" USING btree ("blogs_id");
  ALTER TABLE "pages" ADD CONSTRAINT "pages_hero_c_t_a_button_questionnaire_id_questionnaires_id_fk" FOREIGN KEY ("hero_c_t_a_button_questionnaire_id") REFERENCES "public"."questionnaires"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_hero_secondary_c_t_a_questionnaire_id_questionnaires_id_fk" FOREIGN KEY ("hero_secondary_c_t_a_questionnaire_id") REFERENCES "public"."questionnaires"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_hero_c_t_a_button_questionnaire_id_questionnaires_id_fk" FOREIGN KEY ("version_hero_c_t_a_button_questionnaire_id") REFERENCES "public"."questionnaires"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_hero_secondary_c_t_a_questionnaire_id_questionnaires_id_fk" FOREIGN KEY ("version_hero_secondary_c_t_a_questionnaire_id") REFERENCES "public"."questionnaires"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "pages_hero_c_t_a_button_hero_c_t_a_button_questionnaire_idx" ON "pages" USING btree ("hero_c_t_a_button_questionnaire_id");
  CREATE INDEX "pages_hero_secondary_c_t_a_hero_secondary_c_t_a_question_idx" ON "pages" USING btree ("hero_secondary_c_t_a_questionnaire_id");
  CREATE INDEX "_pages_v_version_hero_c_t_a_button_version_hero_c_t_a_bu_idx" ON "_pages_v" USING btree ("version_hero_c_t_a_button_questionnaire_id");
  CREATE INDEX "_pages_v_version_hero_secondary_c_t_a_version_hero_secon_idx" ON "_pages_v" USING btree ("version_hero_secondary_c_t_a_questionnaire_id");`)

  // The heading, intro, result button and small print move from the Questionnaire block to the
  // questionnaire itself. Copy each questionnaire's wording from a published block that uses it
  // (the first one found, if several do) before the block columns are dropped.
  await db.execute(sql`
  WITH source AS (
    SELECT DISTINCT ON (qb.questionnaire_id) qb.*
    FROM "questionnaire_block" qb
    WHERE qb.questionnaire_id IS NOT NULL
    ORDER BY qb.questionnaire_id, qb._parent_id, qb._order
  )
  UPDATE "questionnaires" q SET
    "title" = s.title,
    "description" = s.description,
    "cta_label" = s.cta_label,
    "cta_link_type" = s.cta_link_type::text::"enum_questionnaires_cta_link_type",
    "cta_external_href" = s.cta_external_href,
    "disclaimer" = s.disclaimer
  FROM source s
  WHERE q.id = s.questionnaire_id;

  -- The button's page link lives in pages_rels under the block's position (0-based) in the page
  INSERT INTO "questionnaires_rels" ("order", "parent_id", "path", "pages_id", "blogs_id")
  SELECT pr."order", s.questionnaire_id, 'cta.internal.relation', pr.pages_id, pr.blogs_id
  FROM (
    SELECT DISTINCT ON (qb.questionnaire_id) qb.questionnaire_id, qb._parent_id, qb._order
    FROM "questionnaire_block" qb
    WHERE qb.questionnaire_id IS NOT NULL
    ORDER BY qb.questionnaire_id, qb._parent_id, qb._order
  ) s
  JOIN "pages_rels" pr
    ON pr.parent_id = s._parent_id
   AND pr.path = 'blocks.' || (s._order - 1) || '.cta.internal.relation';

  -- Those block links are no longer used once the block's button fields are gone
  DELETE FROM "pages_rels" pr
  USING "questionnaire_block" qb
  WHERE pr.parent_id = qb._parent_id
    AND pr.path = 'blocks.' || (qb._order - 1) || '.cta.internal.relation';`)

  await db.execute(sql`
  ALTER TABLE "questionnaire_block" DROP COLUMN "title";
  ALTER TABLE "questionnaire_block" DROP COLUMN "description";
  ALTER TABLE "questionnaire_block" DROP COLUMN "cta_label";
  ALTER TABLE "questionnaire_block" DROP COLUMN "cta_link_type";
  ALTER TABLE "questionnaire_block" DROP COLUMN "cta_external_href";
  ALTER TABLE "questionnaire_block" DROP COLUMN "disclaimer";
  ALTER TABLE "_questionnaire_block_v" DROP COLUMN "title";
  ALTER TABLE "_questionnaire_block_v" DROP COLUMN "description";
  ALTER TABLE "_questionnaire_block_v" DROP COLUMN "cta_label";
  ALTER TABLE "_questionnaire_block_v" DROP COLUMN "cta_link_type";
  ALTER TABLE "_questionnaire_block_v" DROP COLUMN "cta_external_href";
  ALTER TABLE "_questionnaire_block_v" DROP COLUMN "disclaimer";
  DROP TYPE "public"."enum_questionnaire_block_cta_link_type";
  DROP TYPE "public"."enum__questionnaire_block_v_cta_link_type";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  // Hero buttons set to open a questionnaire can't keep that value once the option is removed
  await db.execute(sql`
  UPDATE "pages" SET "hero_c_t_a_button_link_type" = 'internal' WHERE "hero_c_t_a_button_link_type" = 'questionnaire';
  UPDATE "pages" SET "hero_secondary_c_t_a_link_type" = 'internal' WHERE "hero_secondary_c_t_a_link_type" = 'questionnaire';
  UPDATE "_pages_v" SET "version_hero_c_t_a_button_link_type" = 'internal' WHERE "version_hero_c_t_a_button_link_type" = 'questionnaire';
  UPDATE "_pages_v" SET "version_hero_secondary_c_t_a_link_type" = 'internal' WHERE "version_hero_secondary_c_t_a_link_type" = 'questionnaire';`)

  await db.execute(sql`
   CREATE TYPE "public"."enum_questionnaire_block_cta_link_type" AS ENUM('internal', 'external');
  CREATE TYPE "public"."enum__questionnaire_block_v_cta_link_type" AS ENUM('internal', 'external');
  ALTER TABLE "questionnaires_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "questionnaires_rels" CASCADE;
  ALTER TABLE "pages" DROP CONSTRAINT "pages_hero_c_t_a_button_questionnaire_id_questionnaires_id_fk";
  
  ALTER TABLE "pages" DROP CONSTRAINT "pages_hero_secondary_c_t_a_questionnaire_id_questionnaires_id_fk";
  
  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_hero_c_t_a_button_questionnaire_id_questionnaires_id_fk";
  
  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_hero_secondary_c_t_a_questionnaire_id_questionnaires_id_fk";
  
  ALTER TABLE "pages" ALTER COLUMN "hero_c_t_a_button_link_type" SET DATA TYPE text;
  ALTER TABLE "pages" ALTER COLUMN "hero_c_t_a_button_link_type" SET DEFAULT 'internal'::text;
  DROP TYPE "public"."enum_pages_hero_c_t_a_button_link_type";
  CREATE TYPE "public"."enum_pages_hero_c_t_a_button_link_type" AS ENUM('internal', 'external');
  ALTER TABLE "pages" ALTER COLUMN "hero_c_t_a_button_link_type" SET DEFAULT 'internal'::"public"."enum_pages_hero_c_t_a_button_link_type";
  ALTER TABLE "pages" ALTER COLUMN "hero_c_t_a_button_link_type" SET DATA TYPE "public"."enum_pages_hero_c_t_a_button_link_type" USING "hero_c_t_a_button_link_type"::"public"."enum_pages_hero_c_t_a_button_link_type";
  ALTER TABLE "pages" ALTER COLUMN "hero_secondary_c_t_a_link_type" SET DATA TYPE text;
  ALTER TABLE "pages" ALTER COLUMN "hero_secondary_c_t_a_link_type" SET DEFAULT 'internal'::text;
  DROP TYPE "public"."enum_pages_hero_secondary_c_t_a_link_type";
  CREATE TYPE "public"."enum_pages_hero_secondary_c_t_a_link_type" AS ENUM('internal', 'external');
  ALTER TABLE "pages" ALTER COLUMN "hero_secondary_c_t_a_link_type" SET DEFAULT 'internal'::"public"."enum_pages_hero_secondary_c_t_a_link_type";
  ALTER TABLE "pages" ALTER COLUMN "hero_secondary_c_t_a_link_type" SET DATA TYPE "public"."enum_pages_hero_secondary_c_t_a_link_type" USING "hero_secondary_c_t_a_link_type"::"public"."enum_pages_hero_secondary_c_t_a_link_type";
  ALTER TABLE "_pages_v" ALTER COLUMN "version_hero_c_t_a_button_link_type" SET DATA TYPE text;
  ALTER TABLE "_pages_v" ALTER COLUMN "version_hero_c_t_a_button_link_type" SET DEFAULT 'internal'::text;
  DROP TYPE "public"."enum__pages_v_version_hero_c_t_a_button_link_type";
  CREATE TYPE "public"."enum__pages_v_version_hero_c_t_a_button_link_type" AS ENUM('internal', 'external');
  ALTER TABLE "_pages_v" ALTER COLUMN "version_hero_c_t_a_button_link_type" SET DEFAULT 'internal'::"public"."enum__pages_v_version_hero_c_t_a_button_link_type";
  ALTER TABLE "_pages_v" ALTER COLUMN "version_hero_c_t_a_button_link_type" SET DATA TYPE "public"."enum__pages_v_version_hero_c_t_a_button_link_type" USING "version_hero_c_t_a_button_link_type"::"public"."enum__pages_v_version_hero_c_t_a_button_link_type";
  ALTER TABLE "_pages_v" ALTER COLUMN "version_hero_secondary_c_t_a_link_type" SET DATA TYPE text;
  ALTER TABLE "_pages_v" ALTER COLUMN "version_hero_secondary_c_t_a_link_type" SET DEFAULT 'internal'::text;
  DROP TYPE "public"."enum__pages_v_version_hero_secondary_c_t_a_link_type";
  CREATE TYPE "public"."enum__pages_v_version_hero_secondary_c_t_a_link_type" AS ENUM('internal', 'external');
  ALTER TABLE "_pages_v" ALTER COLUMN "version_hero_secondary_c_t_a_link_type" SET DEFAULT 'internal'::"public"."enum__pages_v_version_hero_secondary_c_t_a_link_type";
  ALTER TABLE "_pages_v" ALTER COLUMN "version_hero_secondary_c_t_a_link_type" SET DATA TYPE "public"."enum__pages_v_version_hero_secondary_c_t_a_link_type" USING "version_hero_secondary_c_t_a_link_type"::"public"."enum__pages_v_version_hero_secondary_c_t_a_link_type";
  DROP INDEX "pages_hero_c_t_a_button_hero_c_t_a_button_questionnaire_idx";
  DROP INDEX "pages_hero_secondary_c_t_a_hero_secondary_c_t_a_question_idx";
  DROP INDEX "_pages_v_version_hero_c_t_a_button_version_hero_c_t_a_bu_idx";
  DROP INDEX "_pages_v_version_hero_secondary_c_t_a_version_hero_secon_idx";
  ALTER TABLE "questionnaire_block" ADD COLUMN "title" varchar DEFAULT 'Free sleep screener';
  ALTER TABLE "questionnaire_block" ADD COLUMN "description" varchar DEFAULT 'Answer a few quick questions to find out whether your symptoms may be linked to a sleep disorder. It takes less than a minute.';
  ALTER TABLE "questionnaire_block" ADD COLUMN "cta_label" varchar DEFAULT 'Book a call with our doctor';
  ALTER TABLE "questionnaire_block" ADD COLUMN "cta_link_type" "enum_questionnaire_block_cta_link_type" DEFAULT 'external';
  ALTER TABLE "questionnaire_block" ADD COLUMN "cta_external_href" varchar DEFAULT '#book-video-consultation';
  ALTER TABLE "questionnaire_block" ADD COLUMN "disclaimer" varchar DEFAULT 'This screener is not a diagnosis. Your answers stay in your browser and are not stored or sent anywhere.';
  ALTER TABLE "_questionnaire_block_v" ADD COLUMN "title" varchar DEFAULT 'Free sleep screener';
  ALTER TABLE "_questionnaire_block_v" ADD COLUMN "description" varchar DEFAULT 'Answer a few quick questions to find out whether your symptoms may be linked to a sleep disorder. It takes less than a minute.';
  ALTER TABLE "_questionnaire_block_v" ADD COLUMN "cta_label" varchar DEFAULT 'Book a call with our doctor';
  ALTER TABLE "_questionnaire_block_v" ADD COLUMN "cta_link_type" "enum__questionnaire_block_v_cta_link_type" DEFAULT 'external';
  ALTER TABLE "_questionnaire_block_v" ADD COLUMN "cta_external_href" varchar DEFAULT '#book-video-consultation';
  ALTER TABLE "_questionnaire_block_v" ADD COLUMN "disclaimer" varchar DEFAULT 'This screener is not a diagnosis. Your answers stay in your browser and are not stored or sent anywhere.';`)

  // Put each questionnaire's wording back on the blocks that use it before it's dropped
  await db.execute(sql`
  UPDATE "questionnaire_block" qb SET
    "title" = q.title,
    "description" = q.description,
    "cta_label" = q.cta_label,
    "cta_link_type" = q.cta_link_type::text::"enum_questionnaire_block_cta_link_type",
    "cta_external_href" = q.cta_external_href,
    "disclaimer" = q.disclaimer
  FROM "questionnaires" q
  WHERE qb.questionnaire_id = q.id;`)

  await db.execute(sql`
  ALTER TABLE "questionnaire_block" DROP COLUMN "display";
  ALTER TABLE "questionnaire_block" DROP COLUMN "button_label";
  ALTER TABLE "pages" DROP COLUMN "hero_c_t_a_button_questionnaire_id";
  ALTER TABLE "pages" DROP COLUMN "hero_secondary_c_t_a_questionnaire_id";
  ALTER TABLE "_questionnaire_block_v" DROP COLUMN "display";
  ALTER TABLE "_questionnaire_block_v" DROP COLUMN "button_label";
  ALTER TABLE "_pages_v" DROP COLUMN "version_hero_c_t_a_button_questionnaire_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_hero_secondary_c_t_a_questionnaire_id";
  ALTER TABLE "questionnaires" DROP COLUMN "title";
  ALTER TABLE "questionnaires" DROP COLUMN "description";
  ALTER TABLE "questionnaires" DROP COLUMN "cta_label";
  ALTER TABLE "questionnaires" DROP COLUMN "cta_link_type";
  ALTER TABLE "questionnaires" DROP COLUMN "cta_external_href";
  ALTER TABLE "questionnaires" DROP COLUMN "disclaimer";
  DROP TYPE "public"."enum_questionnaire_block_display";
  DROP TYPE "public"."enum__questionnaire_block_v_display";
  DROP TYPE "public"."enum_questionnaires_cta_link_type";`)
}
