BEGIN;

ALTER TABLE "payments"
ADD COLUMN "provider_payment_method_id" VARCHAR(255);

ALTER TABLE "payments"
DROP COLUMN "pix_code";

ALTER TABLE "payments"
ALTER COLUMN "method" DROP DEFAULT;

CREATE TYPE "PaymentMethod_new" AS ENUM ('card');

ALTER TABLE "payments"
ALTER COLUMN "method" TYPE "PaymentMethod_new"
USING ('card'::"PaymentMethod_new");

DROP TYPE "PaymentMethod";

ALTER TYPE "PaymentMethod_new" RENAME TO "PaymentMethod";

ALTER TABLE "payments"
ALTER COLUMN "method" SET DEFAULT 'card';

COMMIT;