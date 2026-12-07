import "express-session";
import type { Role } from "../models/user.model.js";

export interface SessionUser {
  _id: string;
  username: string;
  role: Role;
}

declare module "express-session" {
  interface SessionData {
    user?: SessionUser;
  }
}
