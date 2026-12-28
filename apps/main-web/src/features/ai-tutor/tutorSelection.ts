import type { TutorOptions, TutorSelection } from "@ielts/contracts";

type Options = TutorOptions["options"];

// The server only offers a personal option after the learner has opted in.
export function defaultTutorModel(options: Options) {
  return options.find(option => option.source === "PERSONAL") ?? options[0];
}

export function spellieQuota(used?: number, limit?: number) {
  if (limit == null || used == null) return "Khóa hệ thống";
  return "Khóa hệ thống · Còn " + Math.max(0, limit - used) + "/" + limit + " câu · Đặt lại 07:00 (VN)";
}

/** An unavailable explicit provider remains selected until the learner changes it. */
export function availableTutorModel(selection: TutorSelection, options: Options) {
  if (!selection.source) return defaultTutorModel(options);
  const models = options.filter(option => option.source === (selection.source ?? "SYSTEM"));
  if (selection.source === "SYSTEM") return models[0];
  if (selection.provider) {
    return models.find(option => option.provider === selection.provider &&
      (!selection.model || option.model === selection.model));
  }
  return models[0];
}

/** Called with the latest React state, so a delayed options response cannot overwrite a choice. */
export function initializeTutorModel(selection: TutorSelection, options: Options): TutorSelection {
  return availableTutorModel(selection, options) ?? selection;
}

export function selectTutorSource(source: "SYSTEM" | "PERSONAL", options: Options): TutorSelection {
  return options.find(option => option.source === source) ?? { source };
}
