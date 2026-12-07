import type { Request, Response, NextFunction } from "express";
import type { Role } from "../models/user.model.js";


function requireSignIn(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user) {
    return res.status(401).json({ error: "sign in required" });
  }

  next();
}


function requireRole(role: Role) {
  function checkRole(req: Request, res: Response, next: NextFunction) {
    const user = req.session.user;

    if (!user) {
      return res.status(401).json({ error: "sign in required" });
    }

    if (user.role !== role) {
      return res.status(403).json({ error: `${role} role required` });
    }

    next();
  }

  return checkRole;
}


function requireSelf(req: Request, res: Response, next: NextFunction) {
  const user = req.session.user;

  if (!user) {
    return res.status(401).json({ error: "sign in required" });
  }

  if (user._id !== req.params.userId) {
    return res.status(403).json({ error: "account access denied" });
  }

  next();
}

export { requireSignIn, requireRole, requireSelf };
