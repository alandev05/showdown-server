import { User, Player, Organizer, type Role } from "../models/user.model.js";
import bcrypt from "bcryptjs";
import { isValidObjectId } from "mongoose";

interface NewUser {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  role: Role;
  githubHandle?: string;
  organization?: string;
}


async function createUser(data: NewUser) {
  const hash = await bcrypt.hash(data.password, 10);

  const created =
    data.role === "player"
      ? await Player.create({ ...data, password: hash })
      : await Organizer.create({ ...data, password: hash });
  const { password, ...user } = created.toObject();
  return user;
}


async function isUsernameTaken(username: string) {
  const user = await User.exists({ username });
  return user !== null;
}


async function findUserByUsernameWithPassword(username: string) {
  return User.findOne({ username }).select("+password").lean();
}


async function findUserById(userId: string) {
  if (!isValidObjectId(userId)) {
    return null;
  }

  const user = await User.findById(userId).lean();
  return user;
}


// update user with validators
async function updateUser(userId: string, changes: Partial<NewUser>) {
  if (!isValidObjectId(userId)) {
    return null;
  }

  const user = await User.findById(userId);

  if (!user) {
    return null;
  }

  user.set(changes);
  await user.save();
  return user.toObject();
}


// star repo once
async function addStar(userId: string, repoId: number, fullName: string) {
  const filter = {
    _id: userId,
    "starred.repoId": { $ne: repoId },
  };
  const update = {
    $push: {
      starred: { repoId, fullName },
    },
  };

  await User.updateOne(filter, update);
  const user = await findUserById(userId);
  return user;
}


async function removeStar(userId: string, repoId: number) {
  const update = {
    $pull: {
      starred: { repoId },
    },
  };

  await User.updateOne({ _id: userId }, update);
}


async function findUsersWhoStarred(repoId: number) {
  const users = await User.find({ "starred.repoId": repoId })
    .select("username firstName lastName role")
    .lean();

  return users;
}

export {
  createUser,
  isUsernameTaken,
  findUserByUsernameWithPassword,
  findUserById,
  updateUser,
  addStar,
  removeStar,
  findUsersWhoStarred,
};
