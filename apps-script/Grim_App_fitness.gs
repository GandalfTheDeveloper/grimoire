// Grimoire backend, Fitness handler.
//
// 0.5.0: Super Shrexy's data is now ordinary Grimoire records (Id, UpdatedAt, SyncedAt, Deleted, SchemaVersion)
// in the tabs fitness_daily, fitness_exercise, fitness_run, fitness_notes and fitness_plan, synced by the generic
// engine in Grim_Core.gs (newest edit wins, only changes travel, deletes are flags). Nothing here interprets them.
function grimApp_fitness_() {
  return {
    tabs: ["daily", "exercise", "run", "notes", "plan"],
    files: false,
  };
}

// 0.8.1 (Phase 3): the old-format code that read and wrote old Shrexy's tabs (DailyLog, ExerciseLog, RunLog,
// CalendarNotes) through fitness_getAll / fitness_logBatch was removed. Nothing in Grimoire reads or writes,
// or can re-create, those tabs any more, so they can be deleted from the Sheet when Isaac decides.
