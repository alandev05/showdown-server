import { Router } from "express";
import * as bots from "../daos/bots.dao.js";
import * as tournaments from "../daos/tournaments.dao.js";
import * as users from "../daos/users.dao.js";
import { requireRole, requireSelf, requireSignIn } from "../middleware/auth.js";
import { fetchBotSource, getRepo } from "../services/github.js";
import {
  loadBot,
  randomBot,
  runMatch,
  unloadBot,
} from "../runner/matchRunner.js";

const router = Router();

const TEST_MATCH_HANDS = 100;


// list bots
router.get("/api/bots", async (req, res) => {
  const { repoId, repoIds, owner, sort, limit } = req.query;
  const found = await bots.findBots({
    repoId: repoId ? Number(repoId) : undefined,
    repoIds:
      typeof repoIds === "string"
        ? repoIds.split(",").map(Number).filter(Number.isInteger)
        : undefined,
    owner: owner as string | undefined,
    sort: sort === "newest" ? "newest" : undefined,
    limit: limit ? Number(limit) : undefined,
  });

  res.json(found);
});


// get bot
router.get("/api/bots/:botId", async (req, res) => {
  const bot = await bots.findBotById(req.params.botId);

  if (!bot) {
    return res.status(404).json({ error: "bot does not exist" });
  }

  res.json(bot);
});


// enter bot
router.post(
  "/api/users/:userId/bots",
  requireSelf,
  requireRole("player"),
  async (req, res) => {
    const repoId = Number(req.body?.repoId);

    if (!Number.isInteger(repoId) || repoId <= 0) {
      return res.status(400).json({ error: "repo id must be a number" });
    }

    const existing = await bots.findBots({ repoId });

    if (existing.length > 0) {
      return res
        .status(409)
        .json({ error: "repo already entered" });
    }

    const repo = await getRepo(repoId);

    if (!repo) {
      return res
        .status(404)
        .json({ error: "public repo not found" });
    }

    const source = await fetchBotSource(repoId);

    if (source === null) {
      return res.status(422).json({
        error:
          "no bot.js at repo root",
      });
    }

    let status: "ready" | "failed" = "ready";
    let failReason: string | null = null;

    try {
      const testBot = loadBot(source);
      const result = runMatch(testBot, randomBot, TEST_MATCH_HANDS);
      unloadBot(testBot);

      if (result.faultsA > 0) {
        status = "failed";
        failReason = `faulted in ${result.faultsA} of ${TEST_MATCH_HANDS} test hands`;
      }
    } catch (err) {
      status = "failed";
      failReason = `bot.js failed to load: ${(err as Error).message}`;
    }

    const bot = await bots.createBot(
      req.params.userId as string,
      repoId,
      repo.full_name,
      status,
      failReason,
    );
    res.status(201).json(bot);
  },
);


// delete bot
router.delete("/api/bots/:botId", requireSignIn, async (req, res) => {
  const bot = await bots.findBotById(req.params.botId as string);

  if (!bot) {
    return res.status(404).json({ error: "bot does not exist" });
  }

  if (String(bot.owner) !== req.session.user?._id) {
    return res.status(403).json({ error: "bot access denied" });
  }

  await bots.deleteBot(req.params.botId as string);
  res.sendStatus(204);
});


// bot results
router.get("/api/bots/:botId/results", async (req, res) => {
  const results = await tournaments.findResultsForBot(req.params.botId);

  res.json(results);
});


// users who starred repo
router.get("/api/repos/:repoId/stars", async (req, res) => {
  const starredBy = await users.findUsersWhoStarred(Number(req.params.repoId));

  res.json(starredBy);
});

export default router;
