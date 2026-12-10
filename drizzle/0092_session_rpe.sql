-- Session RPE (0092): the effort of a session, 1-10, given on the victory screen next to the
-- easy / good / hard feeling.
--
-- `rpe`: null on every row saved before this file, and on a session the hero never rated: the
-- rating is a question, not a requirement. The writer (`updateSessionRpe`) refuses anything
-- outside 1-10, so a stored value is always a rating.
--
-- `rpeEditedAt`: the stamp a post-save rating carries, the same rule as `feedbackEditedAt`
-- (`0072`): `nextEditStamp` grows it on every edit, and `mergePeer` takes the later one, so a
-- rating tapped on one phone reaches the other. Only inserts: no row moves, no
-- `-- destructive-ok:` is needed, and this is the only migration in the release, so no
-- `-- multi-migration-ok:` is needed either.
ALTER TABLE `completed_sessions` ADD `rpe` integer;
--> statement-breakpoint
ALTER TABLE `completed_sessions` ADD `rpeEditedAt` integer;
