CREATE TYPE "public"."repeat_answer" AS ENUM('normal', 'waiting', 'refunded');--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "repeat" "repeat_answer";