type Card = "J" | "Q" | "K";
type Action = "check" | "bet" | "call" | "fold";
type Player = "A" | "B";

interface BotState {
  card: Card;
  history: Action[];
  position: 0 | 1;
}

type BotFn = (state: BotState) => Action;

interface HandResult {
  chipsA: number;
  history: Action[];
  faultA: boolean;
  faultB: boolean;
}

const DECK: Card[] = ["J", "Q", "K"];
const RANK: Record<Card, number> = { J: 0, Q: 1, K: 2 };


function isEven(n: number): boolean {
  return n % 2 === 0;
}


function pickRandom<T>(items: T[], rng: () => number = Math.random): T {
  return items[Math.floor(rng() * items.length)];
}


function otherPlayer(player: Player): Player {
  return player === "A" ? "B" : "A";
}


function legalActions(history: Action[]): Action[] {
  const last = history.at(-1);

  if (last === "bet") {
    return ["call", "fold"];
  }

  return ["check", "bet"];
}


// hand over check
function isHandOver(history: Action[]): boolean {
  const last = history.at(-1);

  if (last === "fold" || last === "call") {
    return true;
  }

  return (
    history.length === 2 && history[0] === "check" && history[1] === "check"
  );
}


// position to act
function positionToAct(history: Action[]): 0 | 1 {
  return isEven(history.length) ? 0 : 1;
}


// bot move or fold on fault
function askBot(
  bot: BotFn,
  state: BotState,
): { action: Action; fault: boolean } {
  const legal = legalActions(state.history);

  try {
    const action = bot(state);

    if (legal.includes(action)) {
      return { action, fault: false };
    }

    return { action: "fold", fault: true };
  } catch {
    return { action: "fold", fault: true };
  }
}


// deal two cards
function deal(rng: () => number): Record<Player, Card> {
  const cardA = pickRandom(DECK, rng);

  function isNotCardA(card: Card) {
    return card !== cardA;
  }

  const cardB = pickRandom(DECK.filter(isNotCardA), rng);
  return { A: cardA, B: cardB };
}


function showdownLoser(cards: Record<Player, Card>): Player {
  return RANK[cards.A] > RANK[cards.B] ? "B" : "A";
}


// chips won by A
function chipsWonByA(loser: Player, putIn: Record<Player, number>): number {
  return loser === "A" ? -putIn.A : putIn.B;
}


// play one hand
function playHand(
  botA: BotFn,
  botB: BotFn,
  handNumber: number,
  rng: () => number,
): HandResult {
  const bots: Record<Player, BotFn> = { A: botA, B: botB };
  const cards = deal(rng);
  const firstPlayer: Player = isEven(handNumber) ? "A" : "B";
  const history: Action[] = [];
  const putIn: Record<Player, number> = { A: 1, B: 1 };
  const faults: Record<Player, boolean> = { A: false, B: false };

  function result(loser: Player): HandResult {
    return {
      chipsA: chipsWonByA(loser, putIn),
      history,
      faultA: faults.A,
      faultB: faults.B,
    };
  }

  while (!isHandOver(history)) {
    const position = positionToAct(history);
    const player = position === 0 ? firstPlayer : otherPlayer(firstPlayer);
    const { action, fault } = askBot(bots[player], {
      card: cards[player],
      history: [...history],
      position,
    });

    if (fault) {
      faults[player] = true;
    }

    history.push(action);

    if (action === "bet" || action === "call") {
      putIn[player] += 1;
    }

    if (action === "fold") {
      return result(player);
    }
  }

  return result(showdownLoser(cards));
}

export type { Card, Action, BotState, BotFn };
export { legalActions, playHand, pickRandom };
