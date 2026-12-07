import { Router, type Request, type Response } from "express";
import * as tournaments from "../daos/tournaments.dao.js";
import * as bots from "../daos/bots.dao.js";
import { requireRole, requireSelf, requireSignIn } from "../middleware/auth.js";
import { hasErrors, validateTournament } from "../validation.js";
import { fetchBotSource } from "../services/github.js";
import {
  brokenBot,
  loadBot,
  runMatch,
  unloadBot,
} from "../runner/matchRunner.js";
import type { BotFn } from "../game/kuhn.js";

const router = Router();


async function loadOwnTournament(req: Request, res: Response) {
  const tournament = await tournaments.findTournamentById(
    req.params.tournamentId as string,
  );

  if (!tournament) {
    res.status(404).json({ error: "tournament does not exist" });
    return null;
  }

  if (String(tournament.organizer._id) !== req.session.user?._id) {
    res
      .status(403)
      .json({ error: "tournament access denied" });
    return null;
  }

  return tournament;
}


async function loadOpenTournament(req: Request, res: Response) {
  const tournament = await tournaments.findTournamentById(
    req.params.tournamentId as string,
  );

  if (!tournament) {
    res.status(404).json({ error: "tournament does not exist" });
    return null;
  }

  if (tournament.status !== "open") {
    res.status(409).json({ error: "tournament already played" });
    return null;
  }

  return tournament;
}


function toTournamentInput(body: any) {
  return {
    name: typeof body.name === "string" ? body.name.trim() : undefined,
    handsPerMatch:
      body.handsPerMatch === undefined ? undefined : Number(body.handsPerMatch),
    prizePool:
      body.prizePool === undefined ? undefined : Number(body.prizePool),
  };
}


async function loadOwnBot(req: Request, res: Response) {
  const bot = await bots.findBotById(req.params.botId as string);

  if (!bot) {
    res.status(404).json({ error: "bot does not exist" });
    return null;
  }

  if (String(bot.owner) !== req.session.user?._id) {
    res.status(403).json({ error: "bot access denied" });
    return null;
  }

  return bot;
}


// list tournaments
router.get("/api/tournaments", async (req, res) => {
  const { status, organizer, sort, limit } = req.query;
  const found = await tournaments.findTournaments({
    status: status === "open" || status === "complete" ? status : undefined,
    organizer: organizer as string | undefined,
    sort: sort === "recent" ? "recent" : undefined,
    limit: limit ? Number(limit) : undefined,
  });

  res.json(found);
});


// get tournament
router.get("/api/tournaments/:tournamentId", async (req, res) => {
  const tournament = await tournaments.findTournamentById(
    req.params.tournamentId,
  );

  if (!tournament) {
    return res.status(404).json({ error: "tournament does not exist" });
  }

  res.json(tournament);
});


// create tournament
router.post(
  "/api/users/:userId/tournaments",
  requireSelf,
  requireRole("organizer"),
  async (req, res) => {
    const body = req.body ?? {};
    const fields = validateTournament(body, false);

    if (hasErrors(fields)) {
      return res
        .status(400)
        .json({ error: "invalid fields", fields });
    }

    const tournament = await tournaments.createTournament(
      req.params.userId as string,
      toTournamentInput(body),
    );
    res.status(201).json(tournament);
  },
);


// edit tournament
router.put(
  "/api/tournaments/:tournamentId",
  requireRole("organizer"),
  async (req, res) => {
    const tournament = await loadOwnTournament(req, res);

    if (!tournament) {
      return;
    }

    const body = req.body ?? {};
    const fields = validateTournament(body, true);

    if (hasErrors(fields)) {
      return res
        .status(400)
        .json({ error: "invalid fields", fields });
    }

    const updated = await tournaments.updateTournament(
      req.params.tournamentId as string,
      toTournamentInput(body),
    );
    res.json(updated);
  },
);


// delete tournament
router.delete(
  "/api/tournaments/:tournamentId",
  requireRole("organizer"),
  async (req, res) => {
    const tournament = await loadOwnTournament(req, res);

    if (!tournament) {
      return;
    }

    await tournaments.deleteTournament(req.params.tournamentId as string);
    res.sendStatus(204);
  },
);


// enter bot in tournament
router.put(
  "/api/tournaments/:tournamentId/entries/:botId",
  requireRole("player"),
  async (req, res) => {
    const bot = await loadOwnBot(req, res);

    if (!bot) {
      return;
    }

    if (bot.status !== "ready") {
      return res
        .status(409)
        .json({ error: "bot did not pass test match" });
    }

    if (!(await loadOpenTournament(req, res))) {
      return;
    }

    const updated = await tournaments.addEntry(
      req.params.tournamentId as string,
      req.params.botId as string,
    );
    res.json(updated);
  },
);


// withdraw bot from tournament
router.delete(
  "/api/tournaments/:tournamentId/entries/:botId",
  requireSignIn,
  async (req, res) => {
    const bot = await loadOwnBot(req, res);

    if (!bot) {
      return;
    }

    if (!(await loadOpenTournament(req, res))) {
      return;
    }

    await tournaments.removeEntry(
      req.params.tournamentId as string,
      req.params.botId as string,
    );
    res.sendStatus(204);
  },
);


async function loadEntryBot(repoId: number): Promise<BotFn> {
  // github errors stop the round
  const source = await fetchBotSource(repoId);

  if (source === null) {
    return brokenBot;
  }

  try {
    return loadBot(source);
  } catch {
    return brokenBot;
  }
}


// run tournament
router.post(
  "/api/tournaments/:tournamentId/rounds",
  requireRole("organizer"),
  async (req, res) => {
    const tournament = await loadOwnTournament(req, res);

    if (!tournament) {
      return;
    }

    if (tournament.status !== "open") {
      return res
        .status(409)
        .json({ error: "tournament already played" });
    }

    const entries = tournament.entries;

    if (entries.length < 2) {
      return res.status(409).json({
        error: "at least 2 bots required",
      });
    }

    const loaded: { id: string; fn: BotFn }[] = [];
    const matches: tournaments.NewMatch[] = [];

    // free bots even on error
    try {
      for (const entry of entries) {
        const fn = await loadEntryBot(entry.repoId);
        loaded.push({ id: String(entry._id), fn });
      }

      for (let i = 0; i < loaded.length; i++) {
        for (let j = i + 1; j < loaded.length; j++) {
          const a = loaded[i];
          const b = loaded[j];
          const result = runMatch(a.fn, b.fn, tournament.handsPerMatch);
          matches.push({
            botA: a.id,
            botB: b.id,
            chipsA: result.chipsA,
            chipsB: result.chipsB,
            hands: result.hands,
          });
        }
      }
    } finally {
      for (const bot of loaded) {
        unloadBot(bot.fn);
      }
    }

    const completed = await tournaments.completeRound(
      req.params.tournamentId as string,
      matches,
      tournaments.computeStandings(entries, matches),
    );

    if (!completed) {
      return res
        .status(409)
        .json({ error: "tournament already played" });
    }

    res.json(completed);
  },
);

export default router;
