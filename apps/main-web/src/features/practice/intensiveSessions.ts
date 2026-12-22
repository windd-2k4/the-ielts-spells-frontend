import type { StudentPracticeCatalogItem } from "@ielts/contracts";

const earlyReadingSessions: Record<string, number> = {
  "The Impact of the Potato": 1,
  "A Survivor’s Story": 1,
  "The Tuatara of New Zealand": 1,
  "The history of the guitar": 1,
  "A Brief History of Humans and Food": 2,
  "Fishbourne Roman Palace": 2,
  "Ahead of Its Time": 2,
  "Carnivorous plant": 2,
};

const earlyListeningSessions: Record<string, number> = {
  "Vacuum cleaner": 1,
  "Rivermead School: facilities open to the public": 1,
  "A tour guide from Travel-lite Travel Agency": 1,
  "Presentation on Foot Injuries among Sports Players": 1,
  "Summer Sports Camp: talk to job applicants": 1,
  "Queensland Festival": 1,
  "The scholarships offered by the hospitality industry in Scotland": 1,
  "Bibliostack": 2,
  "Sports Information for Parents": 2,
  "Forest Lake Campsite": 2,
  "Starting work at Hollies supermarket": 2,
  "Bankside Cultural Complex": 2,
  "Linwood Apartment Complex": 2,
  "Information for Volunteers at Clifton Bird Park": 2,
  "Plan of Community Centre": 2,
  "Information Day: Training courses for workers in the hospitality industry": 2,
};

export function intensiveSessionNumber(item: StudentPracticeCatalogItem): number | null {
  const match = /^([RL])(\d+)(?:_T\d+)?_/.exec(item.title);
  if (match && ((match[1] === "R" && item.skill === "READING")
    || (match[1] === "L" && item.skill === "LISTENING"))) {
    return Number(match[2]);
  }
  return item.skill === "READING"
    ? earlyReadingSessions[item.title] ?? null
    : item.skill === "LISTENING" ? earlyListeningSessions[item.title] ?? null : null;
}
