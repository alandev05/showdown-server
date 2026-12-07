import { isValidObjectId } from "mongoose";
import { Tournament } from "../models/tournament.model.js";

interface TournamentFilter {
  status?: "open" | "complete";
  organizer?: string;
  sort?: "recent";
  limit?: number;
}

interface TournamentInput {
  name: string;
  handsPerMatch?: number;
  prizePool?: number;
}

interface NewMatch {
  botA: string;
  botB: string;
  chipsA: number;
  chipsB: number;
  hands: number;
}

interface Standing {
  place: number;
  bot: { _id: string; repoId: number; fullName: string; owner: string };
  chips: number;
  deleted?: boolean;
}

interface ResultRow {
  bot: unknown;
  repoId: number;
  fullName: string;
  owner?: unknown;
  place: number;
  chips: number;
}

interface EntryBot {
  _id: unknown;
  repoId: number;
  fullName: string;
  owner: unknown;
  status: string;
}

interface Organizer {
  _id: unknown;
  username: string;
  organization: string;
}


// standings from saved results
function standingsFromResults(
  results: ResultRow[],
  entries: EntryBot[],
): Standing[] {
  const stillHere = new Set<string>();

  for (const entry of entries) {
    stillHere.add(String(entry._id));
  }

  const standings: Standing[] = [];

  for (const row of results) {
    const id = String(row.bot);
    standings.push({
      place: row.place,
      bot: {
        _id: id,
        repoId: row.repoId,
        fullName: row.fullName,
        owner: String(row.owner),
      },
      chips: row.chips,
      deleted: !stillHere.has(id),
    });
  }

  return standings;
}


// winner or null on tie
function winnerFromResults(results: ResultRow[]) {
  const first = results.filter(isFirst);

  if (first.length !== 1) {
    return null;
  }

  const { bot, repoId, fullName } = first[0];
  return { _id: String(bot), repoId, fullName };
}


function isFirst(row: { place: number }) {
  return row.place === 1;
}

interface BotResult {
  tournamentId: string;
  tournamentName: string;
  status: "open" | "complete";
  place: number | null;
  sharedPlace: boolean;
  entrants: number;
  completedAt: Date | null;
}


async function findTournaments(filter: TournamentFilter = {}) {
  const query: Record<string, unknown> = {};

  if (filter.status) {
    query.status = filter.status;
  }

  if (filter.organizer) {
    if (!isValidObjectId(filter.organizer)) {
      return [];
    }

    query.organizer = filter.organizer;
  }

  const sort: Record<string, -1> =
    filter.sort === "recent" ? { completedAt: -1 } : { createdAt: -1 };
  const tournaments = await Tournament.find(query)
    .select("-matches")
    .sort(sort)
    .limit(filter.limit ?? 50)
    .lean();
  const listed = [];

  for (const tournament of tournaments) {
    listed.push({
      ...tournament,
      winner: winnerFromResults(tournament.results),
    });
  }

  return listed;
}


// rank bots by chips
function computeStandings(
  entries: EntryBot[],
  matches: NewMatch[],
): Standing[] {
  const standings: Standing[] = [];

  for (const bot of entries) {
    const id = String(bot._id);
    const row: Standing = {
      place: 0,
      bot: {
        _id: id,
        repoId: bot.repoId,
        fullName: bot.fullName,
        owner: String(bot.owner),
      },
      chips: 0,
    };

    for (const match of matches) {
      if (String(match.botA) === id) {
        row.chips += match.chipsA;
      }

      if (String(match.botB) === id) {
        row.chips += match.chipsB;
      }
    }

    standings.push(row);
  }

  standings.sort(compareByChips);

  for (let i = 0; i < standings.length; i++) {
    if (i > 0 && standings[i].chips === standings[i - 1].chips) {
      standings[i].place = standings[i - 1].place;
    } else {
      standings[i].place = i + 1;
    }
  }

  return standings;
}


// results for bot
async function findResultsForBot(botId: string): Promise<BotResult[]> {
  if (!isValidObjectId(botId)) {
    return [];
  }

  const entered = await Tournament.find({ entries: botId })
    .select("-matches")
    .sort({ createdAt: -1 })
    .lean();
  const results: BotResult[] = [];

  for (const tournament of entered) {
    const complete = tournament.status === "complete";
    let place: number | null = null;
    let botsInThatPlace = 0;

    for (const row of tournament.results) {
      if (String(row.bot) === botId) {
        place = row.place;
      }
    }

    for (const row of tournament.results) {
      if (row.place === place) {
        botsInThatPlace += 1;
      }
    }

    results.push({
      tournamentId: String(tournament._id),
      tournamentName: tournament.name,
      status: complete ? "complete" : "open",
      place,
      sharedPlace: botsInThatPlace > 1,
      entrants: complete
        ? tournament.results.length
        : tournament.entries.length,
      completedAt: tournament.completedAt ?? null,
    });
  }

  return results;
}


// tournament count per bot
async function countTournamentsFor(
  botIds: unknown[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();

  if (botIds.length === 0) {
    return counts;
  }

  const rows = await Tournament.aggregate([
    {
      $match: {
        entries: { $in: botIds },
      },
    },
    { $unwind: "$entries" },
    {
      $match: {
        entries: { $in: botIds },
      },
    },
    {
      $group: {
        _id: "$entries",
        count: { $sum: 1 },
      },
    },
  ]);

  for (const row of rows) {
    counts.set(String(row._id), row.count);
  }

  return counts;
}


function compareByChips(a: Standing, b: Standing) {
  return b.chips - a.chips;
}


async function findTournamentById(tournamentId: string) {
  if (!isValidObjectId(tournamentId)) {
    return null;
  }

  const tournament = await Tournament.findById(tournamentId)
    .populate<{ organizer: Organizer }>("organizer", "username organization")
    .populate<{ entries: EntryBot[] }>("entries", "repoId fullName owner status")
    .lean();

  if (!tournament) {
    return null;
  }

  return {
    ...tournament,
    winner: winnerFromResults(tournament.results),
    standings: standingsFromResults(tournament.results, tournament.entries),
  };
}


async function createTournament(organizer: string, input: TournamentInput) {
  const tournament = await Tournament.create({
    organizer,
    name: input.name,
    handsPerMatch: input.handsPerMatch,
    prizePool: input.prizePool,
  });

  return tournament.toObject();
}


async function updateTournament(
  tournamentId: string,
  input: Partial<TournamentInput>,
) {
  const changes: Partial<TournamentInput> = {};

  if (input.name !== undefined) {
    changes.name = input.name;
  }

  if (input.handsPerMatch !== undefined) {
    changes.handsPerMatch = input.handsPerMatch;
  }

  if (input.prizePool !== undefined) {
    changes.prizePool = input.prizePool;
  }

  const tournament = await Tournament.findByIdAndUpdate(tournamentId, changes, {
    returnDocument: "after",
    runValidators: true,
  }).lean();

  return tournament;
}


async function deleteTournament(tournamentId: string) {
  await Tournament.findByIdAndDelete(tournamentId);
}


async function addEntry(tournamentId: string, botId: string) {
  await Tournament.updateOne(
    { _id: tournamentId },
    {
      $addToSet: { entries: botId },
    },
  );
  const tournament = await findTournamentById(tournamentId);
  return tournament;
}


async function removeEntry(tournamentId: string, botId: string) {
  await Tournament.updateOne(
    { _id: tournamentId },
    {
      $pull: { entries: botId },
    },
  );
}


// save results once
async function completeRound(
  tournamentId: string,
  matches: NewMatch[],
  standings: Standing[],
) {
  const results = [];

  for (const row of standings) {
    results.push({
      bot: row.bot._id,
      repoId: row.bot.repoId,
      fullName: row.bot.fullName,
      owner: row.bot.owner,
      place: row.place,
      chips: row.chips,
    });
  }

  const update = {
    $push: {
      matches: { $each: matches },
    },
    $set: { status: "complete", completedAt: new Date(), results },
  };

  const saved = await Tournament.findOneAndUpdate(
    { _id: tournamentId, status: "open" },
    update,
  );

  if (!saved) {
    return null;
  }

  const tournament = await findTournamentById(tournamentId);
  return tournament;
}

export type { NewMatch };
export {
  findTournaments,
  findTournamentById,
  createTournament,
  updateTournament,
  deleteTournament,
  addEntry,
  removeEntry,
  completeRound,
  computeStandings,
  findResultsForBot,
  countTournamentsFor,
};
