-- Separate recommendations from explicitly reported results. Dependencies
-- remain in investigation_sources and are revalidated on read/write.
ALTER TABLE investigations ADD COLUMN progress jsonb
 CHECK (progress IS NULL OR jsonb_typeof(progress)='object');
