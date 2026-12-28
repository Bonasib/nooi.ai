-- v387: a sign of life for a running render (a worker that died is noticed) and the caller's key (the same request twice = one render)
ALTER TABLE "RenderJob" ADD COLUMN "beatAt" TIMESTAMP(3);
ALTER TABLE "RenderJob" ADD COLUMN "reqKey" TEXT;
CREATE UNIQUE INDEX "RenderJob_owner_reqKey_key" ON "RenderJob"("owner", "reqKey");
