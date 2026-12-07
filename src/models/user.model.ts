import { Schema, model } from "mongoose";

type Role = "player" | "organizer";

const starSchema = new Schema(
  {
    repoId: { type: Number, required: true },
    fullName: { type: String, required: true },
  },
  {
    _id: false,
    timestamps: { createdAt: true, updatedAt: false },
  },
);

const userSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true, select: false },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    starred: [starSchema],
  },
  {
    discriminatorKey: "role",
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        const { password, ...rest } = ret;

        return rest;
      },
    },
  },
);

const User = model("User", userSchema);

const Player = User.discriminator(
  "player",
  new Schema({
    githubHandle: { type: String, required: true, trim: true },
  }),
);

const Organizer = User.discriminator(
  "organizer",
  new Schema({
    organization: { type: String, required: true, trim: true },
  }),
);

export type { Role };
export { User, Player, Organizer };
