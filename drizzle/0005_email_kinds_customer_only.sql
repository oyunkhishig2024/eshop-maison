-- Админы анхааруулга имэйлээр явахаа больсон (Verify.MN имэйл зөвхөн бэлэн загвартай; админд самбар харуулна).
-- Тэдгээр мөрүүд хэзээ ч бодитоор илгээгдээгүй (Resend тохируулаагүй байсан) тул устгана.
DELETE FROM "email_log" WHERE "kind" IN ('low_stock', 'refund_needed', 'amount_mismatch', 'invoice_failed');--> statement-breakpoint
ALTER TABLE "email_log" DROP CONSTRAINT "email_log_kind_check";--> statement-breakpoint
ALTER TABLE "email_log" ADD CONSTRAINT "email_log_kind_check" CHECK ("email_log"."kind" in ('confirmation', 'shipped', 'delivered', 'refunded'));