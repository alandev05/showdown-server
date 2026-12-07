import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import session from "express-session";
import MongoStore from "connect-mongo";
import mongoose from "mongoose";
import { config } from "./config.js";
import usersRoutes from "./routes/users.routes.js";
import botsRoutes from "./routes/bots.routes.js";
import tournamentsRoutes from "./routes/tournaments.routes.js";

const app = express();

if (config.isProduction) {
  app.set("trust proxy", 1);
}

app.use(cors({ origin: config.clientUrl, credentials: true }));
app.use(express.json());
app.use(
  session({
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: config.mongoUri }),
    cookie: {
      httpOnly: true,
      sameSite: config.isProduction ? "none" : "lax",
      secure: config.isProduction,
    },
  }),
);


// health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    db: mongoose.connection.readyState === 1 ? "connected" : "not connected",
  });
});

app.use(usersRoutes);
app.use(botsRoutes);
app.use(tournamentsRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "endpoint does not exist" });
});


// error response for thrown errors
const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  let status = 500;
  let errorMessage = "something went wrong";

  if (typeof err.status === "number") {
    status = err.status;
    errorMessage = err.message;
  } else if (err.name === "ValidationError" || err.name === "CastError") {
    status = 400;
    errorMessage = err.message;
  } else if (err.code === 11000) {
    status = 409;
    errorMessage = "already taken";
  }

  if (status >= 500) {
    console.error(err);
  }

  res.status(status).json({ error: errorMessage });
};

app.use(onError);

await mongoose.connect(config.mongoUri);
app.listen(config.port, () => {
  console.log(`server listening on port ${config.port}`);
});
