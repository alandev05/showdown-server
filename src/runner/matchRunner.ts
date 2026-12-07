import ivm from "isolated-vm";
import {
  legalActions,
  pickRandom,
  playHand,
  type Action,
  type BotFn,
  type BotState,
} from "../game/kuhn.js";

const LOAD_TIMEOUT_MS = 1000;
const MOVE_TIMEOUT_MS = 50;
const MEMORY_LIMIT_MB = 32;

const SETUP_SCRIPT = "var module = { exports: {} }; var exports = module.exports;";

const FIND_ACT_SCRIPT = `
  var __act = typeof module.exports === "function" ? module.exports : module.exports && module.exports.act;
  if (typeof __act !== "function" && typeof act === "function") { __act = act; }
  typeof __act === "function";
`;

const CALL_ACT_SCRIPT = "__act(JSON.parse(__stateJson))";

const isolates = new WeakMap<BotFn, ivm.Isolate>();

interface MatchResult {
  chipsA: number;
  chipsB: number;
  hands: number;
  faultsA: number;
  faultsB: number;
}


// load bot in sandbox
function loadBot(source: string): BotFn {
  const script = source.replace(/^\s*export\s+(default\s+)?/gm, "");
  const isolate = new ivm.Isolate({ memoryLimit: MEMORY_LIMIT_MB });

  try {
    const context = isolate.createContextSync();
    context.evalSync(SETUP_SCRIPT);
    isolate
      .compileScriptSync(script, { filename: "bot.js" })
      .runSync(context, { timeout: LOAD_TIMEOUT_MS });

    if (!context.evalSync(FIND_ACT_SCRIPT, { timeout: LOAD_TIMEOUT_MS })) {
      throw new Error("bot.js has no act(state) function");
    }

    const callAct = isolate.compileScriptSync(CALL_ACT_SCRIPT);

    // json only to keep the bot sandboxed
    function bot(state: BotState): Action {
      context.global.setSync("__stateJson", JSON.stringify(state));
      return callAct.runSync(context, { timeout: MOVE_TIMEOUT_MS });
    }

    isolates.set(bot, isolate);
    return bot;
  } catch (err) {
    isolate.dispose();
    throw err;
  }
}


// free bot memory
function unloadBot(bot: BotFn) {
  const isolate = isolates.get(bot);

  if (isolate && !isolate.isDisposed) {
    isolate.dispose();
  }

  isolates.delete(bot);
}


function runMatch(botA: BotFn, botB: BotFn, hands: number): MatchResult {
  let chipsA = 0;
  let faultsA = 0;
  let faultsB = 0;

  for (let handNumber = 0; handNumber < hands; handNumber++) {
    const result = playHand(botA, botB, handNumber, Math.random);
    chipsA += result.chipsA;

    if (result.faultA) {
      faultsA += 1;
    }

    if (result.faultB) {
      faultsB += 1;
    }
  }

  return { chipsA, chipsB: -chipsA, hands, faultsA, faultsB };
}


function randomBot(state: BotState): Action {
  return pickRandom(legalActions(state.history));
}


// bot that faults every move
function brokenBot(): Action {
  throw new Error("bot failed to load");
}

export { loadBot, unloadBot, runMatch, randomBot, brokenBot };
