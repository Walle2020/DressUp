-- Cut-outs made before each one was checked for being a whole garment. The owner's browser makes them again.
UPDATE "garment" SET "cutout" = NULL WHERE "cutout" LIKE 'data:%';
