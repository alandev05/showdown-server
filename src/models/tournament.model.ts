import { Schema, model } from "mongoose";

const matchSchema = new Schema(
  {
    botA: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    botB: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    chipsA: { type: Number, required: true },
    chipsB: { type: Number, required: true },
    hands: { type: Number, required: true },
    playedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const resultSchema = new Schema(
  {
    bot: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    repoId: { type: Number, required: true },
    fullName: { type: String, required: true },
    owner: { type: Schema.Types.ObjectId, ref: "User" },
    place: { type: Number, required: true },
    chips: { type: Number, required: true },
  },
  { _id: false },
);

const tournamentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    organizer: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    handsPerMatch: { type: Number, default: 1000, min: 1 },
    prizePool: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["open", "complete"], default: "open" },
    entries: [{ type: Schema.Types.ObjectId, ref: "Bot" }],
    matches: [matchSchema],
    results: [resultSchema],
    completedAt: Date,
  },
  { timestamps: true },
);

tournamentSchema.index({ status: 1, completedAt: -1 });
tournamentSchema.index({ entries: 1 });

const Tournament = model("Tournament", tournamentSchema);

export { Tournament };
