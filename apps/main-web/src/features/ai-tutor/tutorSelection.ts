import type { TutorOptions, TutorSelection } from "@ielts/contracts";

type Options = TutorOptions["options"];

/** An unavailable explicit source/model remains selected until the learner changes it. */
export function availableTutorModel(selection: TutorSelection, options: Options) {
  const models = options.filter(option => option.source === (selection.source ?? "SYSTEM"));
  if (selection.provider && selection.model) {
    return models.find(option => option.provider === selection.provider && option.model === selection.model);
  }
  return models[0];
}

/** Called with the latest React state, so a delayed options response cannot overwrite a choice. */
export function initializeTutorModel(selection: TutorSelection, options: Options): TutorSelection {
  if (selection.provider && selection.model) return selection;
  return availableTutorModel(selection, options) ?? selection;
}

export function selectTutorSource(source: "SYSTEM" | "PERSONAL", options: Options): TutorSelection {
  return options.find(option => option.source === source) ?? { source };
}
