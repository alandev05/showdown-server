import { Schema, model } from "mongoose";

type BotStatus = "pending" | "ready" | "failed";

const botSchema = new Schema(
  {
    repoId: { type: Number, required: true, unique: true },
    fullName: { type: String, required: true },
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "ready", "failed"],
      default: "pending",
    },
    failReason: String,
  },
  { timestamps: true },
);

const Bot = model("Bot", botSchema);

export type { BotStatus };
export { Bot };
