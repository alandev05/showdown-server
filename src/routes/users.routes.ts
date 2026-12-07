import { Router } from "express";
import bcrypt from "bcryptjs";
import * as users from "../daos/users.dao.js";
import { requireSignIn, requireSelf } from "../middleware/auth.js";
import {
  hasErrors,
  validateProfile,
  validateRegistration,
} from "../validation.js";
import type { SessionUser } from "../types/session.js";

const router = Router();


function toSessionUser(user: any): SessionUser {
  return { _id: String(user._id), username: user.username, role: user.role };
}


// register
router.post("/api/users", async (req, res) => {
  const body = req.body ?? {};
  const fields = validateRegistration(body);

  if (hasErrors(fields)) {
    return res
      .status(400)
      .json({ error: "invalid fields", fields });
  }

  const username = body.username.trim();

  if (await users.isUsernameTaken(username)) {
    return res.status(409).json({
      error: "username taken",
      fields: { username: "username taken" },
    });
  }

  const user = await users.createUser({
    username,
    password: body.password,
    firstName: body.firstName,
    lastName: body.lastName,
    email: body.email,
    phone: body.phone || undefined,
    role: body.role,
    githubHandle: body.role === "player" ? body.githubHandle : undefined,
    organization: body.role === "organizer" ? body.organization : undefined,
  });

  req.session.user = toSessionUser(user);
  res.status(201).json(user);
});


// sign in
router.post("/api/session", async (req, res) => {
  const { username, password } = req.body ?? {};

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    !username ||
    !password
  ) {
    return res.status(400).json({ error: "username and password required" });
  }

  const user = await users.findUserByUsernameWithPassword(username.trim());
  const passwordMatches = user
    ? await bcrypt.compare(password, user.password)
    : false;

  if (!passwordMatches) {
    return res.status(401).json({ error: "invalid username or password" });
  }

  req.session.user = toSessionUser(user);
  res.json(req.session.user);
});


// get session user
router.get("/api/session", (req, res) => {
  if (!req.session.user) {
    return res.sendStatus(401);
  }

  res.json(req.session.user);
});


// sign out
router.delete("/api/session", requireSignIn, (req, res) => {
  req.session.destroy(() => {
    res.sendStatus(204);
  });
});


// get profile
router.get("/api/users/:userId", async (req, res) => {
  const user = await users.findUserById(req.params.userId);

  if (!user) {
    return res.status(404).json({ error: "user does not exist" });
  }

  const isOwner = req.session.user?._id === String(user._id);

  if (isOwner) {
    return res.json(user);
  }

  const { email, phone, ...publicUser } = user;
  res.json(publicUser);
});


// edit profile
router.put("/api/users/:userId", requireSelf, async (req, res) => {
  const { username, role, password, ...changes } = req.body ?? {};
  const fields = validateProfile(changes, req.session.user?.role, true);

  if (hasErrors(fields)) {
    return res
      .status(400)
      .json({ error: "invalid fields", fields });
  }

  const user = await users.updateUser(req.params.userId as string, changes);

  if (!user) {
    return res.status(404).json({ error: "user does not exist" });
  }

  res.json(user);
});


// star a repo
router.put(
  "/api/users/:userId/stars/:repoId",
  requireSelf,
  async (req, res) => {
    const repoId = Number(req.params.repoId);
    const fullName = req.body?.fullName;

    if (
      !Number.isInteger(repoId) ||
      typeof fullName !== "string" ||
      !fullName
    ) {
      return res
        .status(400)
        .json({ error: "repo id and full name required" });
    }

    const user = await users.addStar(
      req.params.userId as string,
      repoId,
      fullName,
    );
    res.json(user);
  },
);


// unstar a repo
router.delete(
  "/api/users/:userId/stars/:repoId",
  requireSelf,
  async (req, res) => {
    await users.removeStar(
      req.params.userId as string,
      Number(req.params.repoId),
    );
    res.sendStatus(204);
  },
);

export default router;
