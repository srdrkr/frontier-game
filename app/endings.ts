import type { Ctx, FactionState } from "../src/engine/state";

/** How a game closes, by the way it was won. `{winner}`, `{leader}` and `{you}` are filled in. */
const TEXT: Record<string, { won: [string, string]; shared: [string, string]; lost: [string, string] }> = {
  Convergence: {
    won: ["The Keystone opens", "It asks one question, in a voice built from everyone who ever lived here. {leader} has had centuries to think about the answer. Under the hills the Remnant stops, listens, and starts to sing along."],
    shared: ["The Keystone opens", "{winner} asks {you} to stand beside them when it wakes. It greets you both by name, and gets the names right."],
    lost: ["The Keystone opens without you", "It wakes in somebody else's city and speaks with {leader}'s accent. It's kind to {you}. That's the part that stings."],
  },
  Dominion: {
    won: ["All the Seats, one chair", "The last courier brings the last key, and {leader} hangs it next to the others. Nobody on Tessera is left to argue with, and by evening the quiet is a little unnerving."],
    shared: ["All the Seats, one table", "{winner} holds the keys and {you} holds the door. The treaties say partners. Everyone checks the treaties twice."],
    lost: ["Somebody else's flag", "{leader} tours the first Seats in order of landing. In your streets they stop for eleven minutes, praise the view, and ask who's in charge of the paperwork now."],
  },
  Market: {
    won: ["The Compute Corner closes", "At noon every price on Tessera is the same number, and {leader} picks it. Rival labs find out they've been renting from you since spring."],
    shared: ["The Compute Corner closes", "{winner} owns the clock cycles and {you} gets the friends rate. It's a very good rate."],
    lost: ["Paid in full", "The invoice from {winner} is polite, itemized and final. {you} may keep thinking for as long as the account stays current."],
  },
  Mandate: {
    won: ["Supreme Chair", "The count takes four minutes and the applause takes nine. {leader} promised everybody something, and will now have to remember what."],
    shared: ["The Chair and a friend", "{winner} takes the oath with {you} in the front row. Half of those votes were yours, and they know it."],
    lost: ["The ayes have it", "{leader} thanks the Assembly, the voters, and {you}, in that order. You clap, because the cameras are on you."],
  },
  Time: {
    won: ["Still standing, and tallest", "Nobody finished. But when the archivists draw the map of the age, {you} takes up most of the page."],
    shared: ["Still standing", "Nobody finished, though {winner} came closest, and wrote {you} into the first chapter."],
    lost: ["A footnote with good pictures", "The age closes with {winner} on top. {you} gets a chapter, some fine maps, and a rival's opinion of what went wrong."],
  },
};

export function ending(ctx: Ctx, me: FactionState): { won: boolean; title: string; text: string } {
  const over = ctx.state.over!, winner = ctx.state.factions.find((f) => f.id === over.winner), how = winner === me ? "won" : over.allies?.includes(me.id) ? "shared" : "lost";
  const [title, text] = (TEXT[over.kind] ?? TEXT.Time!)[how];
  const fill = (s: string) => s.replaceAll("{winner}", winner?.def.name ?? "Nobody").replaceAll("{leader}", winner?.def.leaders[0]?.name ?? "nobody").replaceAll("{you}", me.def.name);
  return { won: how !== "lost", title, text: fill(text) };
}

/** What people will remember of this game: the turns that mattered to the player, oldest first. */
const WEIGHT: Record<string, number> = { keystone: 9, dominion: 9, market: 8, capture: 6, destroyed: 6, repelled: 6, mastery: 5, eliminated: 5, treachery: 5, war: 4, submission: 4, landmark: 3, pact: 3, invasion: 3, breakthrough: 2 };
export function moments(ctx: Ctx, me: FactionState, count = 7): { year: number; kind: string; text: string }[] {
  const world = new Set(["keystone", "dominion", "market", "eliminated"]), seen = new Map<string, number>();
  return ctx.state.log
    .filter((e) => WEIGHT[e.kind] && (world.has(e.kind) || e.faction === me.id || e.text.includes(me.def.name)))
    .map((e, i) => {
      // The third capture is less of a story than the first.
      const n = seen.get(e.kind) ?? 0; seen.set(e.kind, n + 1);
      return { e, i, w: WEIGHT[e.kind]! / (1 + n * 0.5) };
    })
    .sort((a, b) => b.w - a.w || a.i - b.i).slice(0, count).sort((a, b) => a.i - b.i)
    .map(({ e }) => ({ year: ctx.data.rules.game.startYear + e.turn - 1, kind: e.kind, text: e.text }));
}
