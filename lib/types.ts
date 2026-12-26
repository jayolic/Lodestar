export type StarSystemId = "stanton" | "pyro" | "nyx";

export type GameVersion = {
  code: string;
  channel: string;
  releasedAt: string | null;
};

export type BlueprintRef = {
  uuid: string;
  name: string;
  blueprintUuid: string | null;
};

export type BlueprintPool = {
  poolUuid: string;
  dropChance: number;
  dropChancePercent: number;
  items: BlueprintRef[];
};

export type MissionSummary = {
  uuid: string;
  title: string;
  debugName: string | null;
  giver: string | null;
  faction: string | null;
  systems: string[];
  legality: string | null;
  illegal: boolean;
  rankIndex: number | null;
  standing: string | null;
  rewardScope: string | null;
  rewardMin: number | null;
  rewardMax: number | null;
  reputation: number | null;
  blueprintCount: number;
  blueprintNames: string[];
  released: boolean;
  notForRelease: boolean;
  hiddenInMobiglas: boolean;
  variantCount: number;
};

export type MissionLocation = {
  uuid: string;
  name: string;
  system: string | null;
  type: string | null;
};

export type MissionDetail = MissionSummary & {
  debugName: string | null;
  description: string;
  missionType: string | null;
  timeToCompleteMinutes: number | null;
  onceOnly: boolean;
  shareable: boolean;
  pools: BlueprintPool[];
  locations: MissionLocation[];
  webUrl: string | null;
};

export type BlueprintSummary = {
  uuid: string;
  name: string;
  type: string | null;
  typeLabel: string | null;
  craftTimeLabel: string | null;
  ingredientCount: number;
  missionCount: number;
  defaultOwned: boolean;
};

export type UnlockingMission = {
  title: string;
  debugName: string | null;
  rewardScope: string | null;
  chance: number | null;
  webUrl: string | null;
  systems?: string[];
};

export type BlueprintDetail = BlueprintSummary & {
  ingredients: { name: string; quantityLabel: string }[];
  missions: UnlockingMission[];
  webUrl: string | null;
};

export type MapBody = {
  uuid: string;
  name: string;
  type: string;
  system: StarSystemId;
  parentUuid: string | null;
  x: number;
  y: number;
  z: number;
  jump: boolean;
};

export type MapPlace = {
  uuid: string;
  name: string;
  type: string;
  system: StarSystemId;
  parentUuid: string | null;
  parentName: string | null;
  path: string[];
};

export type MapConnection = {
  entryUuid: string;
  exitUuid: string;
  entrySystem: string;
  exitSystem: string;
  fuelCost: number | null;
};

export type SystemMap = {
  system: StarSystemId;
  bodies: MapBody[];
  places: MapPlace[];
  connections: MapConnection[];
};

export type GalaxySystem = {
  id: StarSystemId;
  name: string;
  x: number;
  y: number;
  affiliation: string | null;
  color: string | null;
  links: StarSystemId[];
};

export type LocationDetail = {
  uuid: string;
  name: string;
  type: string | null;
  system: string | null;
  parent: string | null;
  description: string | null;
  jurisdiction: string | null;
  missionCount: number | null;
  amenities: string[];
};

export type AcceptedContract = {
  id: string;
  title: string;
  acceptedAt: string;
  source: "log" | "manual" | "sample";
  status: "active" | "complete" | "failed";
  missionUuids: string[];
  logMissionId?: string | null;
  duringParty?: boolean;
};

export type OwnedBlueprint = {
  name: string;
  key: string;
  receivedAt: string | null;
  source: "log" | "manual" | "sample";
};

export type LogStatus = {
  mode: "idle" | "watching" | "imported" | "sample" | "unsupported";
  label: string;
  detail: string | null;
};
