import { isValidObjectId } from "mongoose";
import { Bot, type BotStatus } from "../models/bot.model.js";
import { Tournament } from "../models/tournament.model.js";
import { countTournamentsFor } from "./tournaments.dao.js";

interface BotFilter {
  repoId?: number;
  repoIds?: number[];
  owner?: string;
  sort?: "newest";
  limit?: number;
}


async function findBots(filter: BotFilter) {
  const query: Record<string, unknown> = {};

  if (filter.repoId !== undefined) {
    query.repoId = filter.repoId;
  }

  if (filter.repoIds) {
    query.repoId = { $in: filter.repoIds };
  }

  if (filter.owner) {
    if (!isValidObjectId(filter.owner)) {
      return [];
    }

    query.owner = filter.owner;
  }

  const bots = await Bot.find(query)
    .sort({ createdAt: -1 })
    .limit(filter.limit ?? 50)
    .lean();
  return withTournamentCounts(bots);
}


async function findBotById(botId: string) {
  if (!isValidObjectId(botId)) {
    return null;
  }

  const bot = await Bot.findById(botId).lean();

  if (!bot) {
    return null;
  }

  const [withCount] = await withTournamentCounts([bot]);
  return withCount;
}


async function createBot(
  owner: string,
  repoId: number,
  fullName: string,
  status: BotStatus,
  failReason: string | null,
) {
  const bot = await Bot.create({
    owner,
    repoId,
    fullName,
    status,
    failReason: failReason ?? undefined,
  });

  return bot.toObject();
}


async function deleteBot(botId: string) {
  if (!isValidObjectId(botId)) {
    return;
  }

  await Tournament.updateMany(
    { entries: botId, status: "open" },
    {
      $pull: { entries: botId },
    },
  );
  await Bot.findByIdAndDelete(botId);
}


// add tournament counts
async function withTournamentCounts<T extends { _id: unknown }>(list: T[]) {
  const ids: unknown[] = [];

  for (const bot of list) {
    ids.push(bot._id);
  }

  const counts = await countTournamentsFor(ids);
  const result: (T & { tournaments: number })[] = [];

  for (const bot of list) {
    result.push({ ...bot, tournaments: counts.get(String(bot._id)) ?? 0 });
  }

  return result;
}

export { findBots, findBotById, createBot, deleteBot };
