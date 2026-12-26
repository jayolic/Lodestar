export type ToolCategory = "Ships" | "Trade" | "Shopping" | "Missions" | "Reference";

export type CommunityTool = {
  id: string;
  name: string;
  category: ToolCategory;
  summary: string;
  href: string;
};

export const COMMUNITY_TOOLS: CommunityTool[] = [
  {
    id: "erkul",
    name: "Erkul",
    category: "Ships",
    summary: "Ship loadouts, DPS, and where to buy each component.",
    href: "https://erkul.games/",
  },
  {
    id: "hardpoint",
    name: "Hardpoint",
    category: "Ships",
    summary: "Side-by-side loadout comparison and component stats.",
    href: "https://hardpoint.io/",
  },
  {
    id: "spviewer",
    name: "SPViewer",
    category: "Ships",
    summary: "Raw ship performance: speed, fuel, quantum range, shields.",
    href: "https://www.spviewer.eu/",
  },
  {
    id: "fleetyards",
    name: "FleetYards",
    category: "Ships",
    summary: "Ship database and a place to track your hangar.",
    href: "https://fleetyards.net/",
  },
  {
    id: "atlas",
    name: "ATLAS ship maps",
    category: "Ships",
    summary: "Deck plans for large ships, turrets, and components.",
    href: "https://maps.adi.sc/",
  },
  {
    id: "uex",
    name: "UEX Corp",
    category: "Trade",
    summary: "Commodity prices, trade routes, mining, and refinery data.",
    href: "https://uexcorp.space/",
  },
  {
    id: "sctrade",
    name: "SC Trade Tools",
    category: "Trade",
    summary: "Route planner for cargo capacity, best buyers, and loops.",
    href: "https://sc-trade.tools/",
  },
  {
    id: "cstone",
    name: "CStone Item Finder",
    category: "Shopping",
    summary: "Where to buy an item in game, and the reported price.",
    href: "https://finder.cstone.space/",
  },
  {
    id: "redmonster",
    name: "Red Monster mining",
    category: "Shopping",
    summary: "Mining cheat sheets for rocks, gadgets, and minerals.",
    href: "https://redmonstergaming.com/",
  },
  {
    id: "scmdb",
    name: "SCMDB",
    category: "Missions",
    summary: "Mission database with blueprint rewards and reputation.",
    href: "https://scmdb.net/",
  },
  {
    id: "wiki",
    name: "Star Citizen Wiki",
    category: "Reference",
    summary: "Community reference for ships, items, locations, and lore.",
    href: "https://starcitizen.tools/",
  },
  {
    id: "verseguide",
    name: "VerseGuide",
    category: "Reference",
    summary: "Travel notes for planets, stations, and outposts.",
    href: "https://verseguide.com/",
  },
  {
    id: "ccugame",
    name: "CCU Game",
    category: "Reference",
    summary: "Pledge upgrade chains and current warbond discounts.",
    href: "https://ccugame.app/",
  },
  {
    id: "hangarlink",
    name: "Hangar.link",
    category: "Reference",
    summary: "Visual fleet boards you can share.",
    href: "https://hangar.link/",
  },
  {
    id: "rsi",
    name: "RSI",
    category: "Reference",
    summary: "Official RSI site for the pledge store, patch notes, and account pages.",
    href: "https://robertsspaceindustries.com/",
  },
  {
    id: "spectrum",
    name: "Spectrum",
    category: "Reference",
    summary: "for when you want to cry about something",
    href: "https://robertsspaceindustries.com/spectrum/community/SC",
  },
  {
    id: "issue-council",
    name: "RSI Issue Council",
    category: "Reference",
    summary: "Report Star Citizen bugs and vote on issues other players filed.",
    href: "https://issue-council.robertsspaceindustries.com/",
  },
];

export function toolSearchUrl(tool: "cstone" | "scmdb" | "wiki", query: string): string {
  const encoded = encodeURIComponent(query);
  if (tool === "cstone") return `https://finder.cstone.space/?search=${encoded}`;
  if (tool === "scmdb") return `https://scmdb.net/?search=${encoded}`;
  return `https://starcitizen.tools/${encoded}`;
}
