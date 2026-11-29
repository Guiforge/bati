import { QuestEditor } from "@/app/(tabs)/quests/edit";

/** The quest form for the adventure editor's picker: a root route, so no tab is switched. */
export default function QuestNew() {
  return <QuestEditor returnOnSave />;
}
