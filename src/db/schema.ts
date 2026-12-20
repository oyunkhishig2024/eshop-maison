// Мөнгө бүхэл төгрөг (*Mnt). Нийлбэрийг SQL-д bigint-ээр тооцно.
// scripts/seed.ts энэ файлыг цэвэр Node-оор ажиллуулдаг тул "@/" alias хэрэглэхгүй.
import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** Neon Auth энэ хүснэгтийг эзэмшинэ. Зөвхөн reference хийхийн тулд зарлав; migration зөвхөн public schema-д. */
export const authUsers = pgSchema("neon_auth").table("user", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role"),
});

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export const ORDER_STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "cancelled", "refunded", "partially_refunded"] as const;
export const PAYMENT_STATUSES = ["creating", "open", "paid", "expired", "create_failed", "amount_mismatch", "paid_needs_refund"] as const;
export const EBARIMT_STATUSES = ["pending", "issued", "result_unknown", "failed", "returned"] as const;
export const EMAIL_KINDS = ["confirmation", "shipped", "delivered", "refunded", "low_stock", "refund_needed", "amount_mismatch", "invoice_failed"] as const;
export const EMAIL_STATUSES = ["pending", "sending", "sent", "failed", "skipped"] as const;
export const PAYMENT_EVENT_SOURCES = ["callback", "poll", "cron"] as const;
export const SHIPPING_METHODS = ["standard", "express"] as const;

export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type EbarimtStatus = (typeof EBARIMT_STATUSES)[number];
export type EmailKind = (typeof EMAIL_KINDS)[number];
export type EmailStatus = (typeof EMAIL_STATUSES)[number];
export type PaymentEventSource = (typeof PAYMENT_EVENT_SOURCES)[number];
export type ShippingMethod = (typeof SHIPPING_METHODS)[number];

export type Color = { name: string; hex: string; image?: string };
export type Address = { name: string; phone: string; city: string; district: string; khoroo: string; detail: string };
export type EbarimtRecipient = { type: "citizen"; consumerNo?: string } | { type: "organization"; customerRegNo: string };
export type BankLink = { name: string; logo: string; link: string };

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();
const updatedAt = () => at("updated_at").notNull().defaultNow();
const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
/** `column in ('a', 'b')`: утгууд нь дээрх тогтмолууд тул шууд бичнэ. */
const oneOf = (column: unknown, values: readonly string[]) => sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;

/* ---------- Каталог ---------- */

export const categories = pgTable("categories", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull(),
  position: integer("position").notNull().default(0),
});

export const products = pgTable(
  "products",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    highlights: text("highlights").array().notNull().default(sql`'{}'`),
    categoryId: integer("category_id").notNull().references(() => categories.id),
    brand: text("brand").notNull().default(""),
    tags: text("tags").array().notNull().default(sql`'{}'`),
    specs: jsonb("specs").$type<[string, string][]>().notNull().default([]),
    colors: jsonb("colors").$type<Color[]>().notNull().default([]),
    status: text("status").$type<ProductStatus>().notNull().default("draft"),
    position: integer("position").notNull().default(0),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    // 'simple': монгол үгэнд stemming байхгүй тул үг хэвээр нь индекслэж, ойролцоо таарцыг pg_trgm хийнэ.
    searchTsv: tsvector("search_tsv")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`setweight(to_tsvector('simple', ${products.name}), 'A') || setweight(to_tsvector('simple', ${products.description}), 'B') || setweight(to_tsvector('simple', ${products.brand}), 'C')`,
      ),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_search_idx").using("gin", t.searchTsv),
    index("products_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
    index("products_category_idx").on(t.categoryId),
    check("products_status_check", oneOf(t.status, PRODUCT_STATUSES)),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: id(),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull().unique(),
    color: text("color"),
    size: text("size"),
    priceMnt: integer("price_mnt").notNull(),
    compareAtMnt: integer("compare_at_mnt"),
    stock: integer("stock").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    unique("variants_option_unique").on(t.productId, t.color, t.size).nullsNotDistinct(),
    check("variants_stock_check", sql`${t.stock} >= 0`),
    check("variants_price_check", sql`${t.priceMnt} >= 0`),
  ],
);

export const productMedia = pgTable(
  "product_media",
  {
    id: id(),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    type: text("type").$type<"image" | "video">().notNull().default("image"),
    url: text("url").notNull(),
    alt: text("alt").notNull().default(""),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("media_product_idx").on(t.productId), check("media_type_check", oneOf(t.type, ["image", "video"]))],
);

/* ---------- Сагс, wishlist ---------- */

// Зочны сагсанд хэрэглэгч байхгүй; httpOnly cart_id cookie-оор олно.
export const carts = pgTable("carts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").unique().references(() => authUsers.id, { onDelete: "cascade" }),
  updatedAt: updatedAt(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    cartId: uuid("cart_id").notNull().references(() => carts.id, { onDelete: "cascade" }),
    variantId: integer("variant_id").notNull().references(() => productVariants.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.cartId, t.variantId] }), check("cart_items_qty_check", sql`${t.qty} > 0`)],
);

export const wishlistItems = pgTable(
  "wishlist_items",
  {
    userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

/* ---------- Захиалга ---------- */

// Харуулах дугаар ORD-<id>; id 1001-ээс.
export const orders = pgTable(
  "orders",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity({ startWith: 1001 }),
    userId: uuid("user_id").references(() => authUsers.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    status: text("status").$type<OrderStatus>().notNull().default("pending"),
    subtotalMnt: integer("subtotal_mnt").notNull(),
    shippingMnt: integer("shipping_mnt").notNull().default(0),
    taxMnt: integer("tax_mnt").notNull().default(0),
    discountMnt: integer("discount_mnt").notNull().default(0),
    totalMnt: integer("total_mnt").notNull(),
    refundedMnt: integer("refunded_mnt").notNull().default(0),
    currency: text("currency").notNull().default("mnt"),
    shippingMethod: text("shipping_method").$type<ShippingMethod>().notNull().default("standard"),
    shippingAddress: jsonb("shipping_address").$type<Address>().notNull(),
    paymentMethod: text("payment_method"),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    cartHash: text("cart_hash"),
    holdExpiresAt: at("hold_expires_at"),
    ebarimtRecipient: jsonb("ebarimt_recipient").$type<EbarimtRecipient>(),
    /** Ашиглагдахаа больсон (email_log-оор солигдсон). Хуучин код ажиллаж байхад устгахгүйн тулд дараагийн migration-д хасна. */
    confirmationSentAt: at("confirmation_sent_at"),
    /** Админы 100₮-ийн бодит туршилт: тайланд орохгүй. */
    isTest: boolean("is_test").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("orders_user_created_idx").on(t.userId, t.createdAt),
    index("orders_created_idx").on(t.createdAt),
    // Нэг хэрэглэгчид нэгэн зэрэг нэг л төлөгдөөгүй захиалга: давхар захиалгаас DB түвшний хамгаалалт.
    uniqueIndex("orders_one_pending_per_user").on(t.userId).where(sql`${t.status} = 'pending'`),
    index("orders_hold_idx").on(t.holdExpiresAt).where(sql`${t.status} = 'pending'`),
    check("orders_status_check", oneOf(t.status, ORDER_STATUSES)),
    check("orders_shipping_method_check", oneOf(t.shippingMethod, SHIPPING_METHODS)),
    check("orders_amounts_check", sql`${t.totalMnt} >= 0 and ${t.refundedMnt} >= 0 and ${t.refundedMnt} <= ${t.totalMnt}`),
  ],
);

// Худалдан авсан үеийн snapshot: бараа дараа нь засагдсан ч түүх өөрчлөгдөхгүй.
export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    sku: text("sku").notNull(),
    options: text("options"),
    imageUrl: text("image_url").notNull(),
    unitPriceMnt: integer("unit_price_mnt").notNull(),
    qty: integer("qty").notNull(),
    /** Буцаалтаар нөөцөд хэдийг нь буцаасан: нэг мөрийг хоёр удаа сэргээхгүй. */
    restockedQty: integer("restocked_qty").notNull().default(0),
  },
  (t) => [
    index("order_items_order_idx").on(t.orderId),
    index("order_items_product_idx").on(t.productId),
    check("order_items_qty_check", sql`${t.qty} > 0 and ${t.restockedQty} between 0 and ${t.qty}`),
  ],
);

export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").$type<OrderStatus>().notNull(),
    note: text("note"),
    actor: text("actor").notNull().default("Систем"),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId), check("order_events_status_check", oneOf(t.status, ORDER_STATUSES))],
);

/* ---------- И-мэйл (outbox) ---------- */

/**
 * Илгээх и-мэйл бүр эхлээд бизнесийн өөрчлөлттэй нэг transaction-д `pending` мөр болж бичигдэнэ,
 * дараа нь илгээгч (after, cron) нэг удаа илгээж төлөвийг нь тэмдэглэнэ. (kind, ref) давтагдахгүй тул
 * ижил захиалгад ижил и-мэйл хоёр удаа үүсэхгүй. `sent` нь бодитоор илгээгдсэн гэсэн үг.
 */
export const emailLog = pgTable(
  "email_log",
  {
    id: id(),
    kind: text("kind").$type<EmailKind>().notNull(),
    /** Давхардлаас сэргийлэх түлхүүр: захиалгын дугаар, буцаалтын дугаар, төлбөрийн дугаар гэх мэт. */
    ref: text("ref").notNull(),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }),
    /** Илгээх үед тодорхойлогдоно (захиалагчийн имэйл эсвэл ADMIN_ALERT_EMAIL). */
    toEmail: text("to_email"),
    status: text("status").$type<EmailStatus>().notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    providerId: text("provider_id"),
    claimedAt: at("claimed_at"),
    sentAt: at("sent_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("email_log_kind_ref_unique").on(t.kind, t.ref),
    index("email_log_status_idx").on(t.status),
    index("email_log_order_idx").on(t.orderId),
    check("email_log_kind_check", oneOf(t.kind, EMAIL_KINDS)),
    check("email_log_status_check", oneOf(t.status, EMAIL_STATUSES)),
  ],
);

/* ---------- Төлбөр ---------- */

export const payments = pgTable(
  "payments",
  {
    id: id(),
    orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    invoiceId: text("invoice_id").unique(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    /** Verify.MN руу илгээсэн JSON яг тэр чигээр: ижил key-гээр давтахад байт нэг бүр ижил байх ёстой. */
    requestBody: text("request_body").notNull(),
    amountMnt: integer("amount_mnt").notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("creating"),
    qrText: text("qr_text"),
    qrImage: text("qr_image"),
    urls: jsonb("urls").$type<BankLink[]>(),
    expiresAt: at("expires_at"),
    paidAt: at("paid_at"),
    lastCheckedAt: at("last_checked_at"),
    error: text("error"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("payments_one_live_per_order").on(t.orderId).where(sql`${t.status} in ('creating', 'open')`),
    index("payments_order_idx").on(t.orderId),
    index("payments_status_idx").on(t.status),
    check("payments_status_check", oneOf(t.status, PAYMENT_STATUSES)),
  ],
);

export const paymentEvents = pgTable(
  "payment_events",
  {
    id: id(),
    invoiceId: text("invoice_id"),
    source: text("source").$type<PaymentEventSource>().notNull(),
    type: text("type").notNull(),
    processedAt: at("processed_at").notNull().defaultNow(),
    error: text("error"),
  },
  (t) => [index("payment_events_invoice_idx").on(t.invoiceId), check("payment_events_source_check", oneOf(t.source, PAYMENT_EVENT_SOURCES))],
);

// Мөнгийг админ банкаар өөрөө шилжүүлнэ; энэ бол зөвхөн бүртгэл.
export const refunds = pgTable(
  "refunds",
  {
    id: id(),
    orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    amountMnt: integer("amount_mnt").notNull(),
    reason: text("reason").notNull(),
    method: text("method").notNull(),
    bankReference: text("bank_reference").notNull().unique(),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("refunds_order_idx").on(t.orderId), check("refunds_amount_check", sql`${t.amountMnt} > 0`)],
);

export const ebarimtReceipts = pgTable(
  "ebarimt_receipts",
  {
    id: id(),
    orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    requestBody: text("request_body").notNull(),
    ddtd: text("ddtd").unique(),
    status: text("status").$type<EbarimtStatus>().notNull().default("pending"),
    amountMnt: integer("amount_mnt").notNull(),
    /** eBarimt НӨАТ-ыг мөнгөний нарийвчлалтай буцаадаг (жиш. 16363.64). */
    vatMnt: numeric("vat_mnt", { precision: 14, scale: 2 }),
    // Сугалаа, QR өгөгдлийг Verify.MN-ийн журмаар хадгалахгүй: хэрэглэгчид нэг удаа харуулна.
    issuedAt: at("issued_at"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("ebarimt_one_active_per_order").on(t.orderId).where(sql`${t.status} in ('pending', 'issued', 'result_unknown')`),
    check("ebarimt_status_check", oneOf(t.status, EBARIMT_STATUSES)),
  ],
);

/* ---------- Review, хязгаар ---------- */

// authorName бол харуулах snapshot; seed review-д userId байхгүй.
export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => authUsers.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("reviews_user_product_unique").on(t.userId, t.productId),
    index("reviews_product_idx").on(t.productId),
    check("reviews_rating_check", sql`${t.rating} between 1 and 5`),
  ],
);

export const aiUsage = pgTable(
  "ai_usage",
  {
    visitorId: text("visitor_id").notNull(),
    feature: text("feature").notNull(),
    day: date("day").notNull().defaultNow(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.visitorId, t.feature, t.day] })],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: at("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);
