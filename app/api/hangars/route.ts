import {
  CONTESTED_GUIDE,
  FALLBACK_ANCHOR,
  HANGAR_BOARDS,
  HANGAR_GUIDE,
  HANGAR_SHIPS,
  HANGAR_STATUS_PAGE,
  HANGAR_STATUS_SCRIPT,
  hangarStatusAt,
  parseTrackerAnchor,
  unknownHangarStatus,
} from "@/lib/hangars";
import { contestedZones } from "@/lib/verse";

export async function GET() {
  let status = unknownHangarStatus("The community hangar timer could not be read. Check the five lights in the hangar.");
  try {
    const response = await fetch(HANGAR_STATUS_SCRIPT, {
      headers: { "user-agent": "Lodestar" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      const script = await response.text();
      const anchor = parseTrackerAnchor(script) ?? FALLBACK_ANCHOR;
      status = hangarStatusAt(
        Date.now(),
        anchor,
        `${HANGAR_STATUS_PAGE} updated for Star Citizen 5.0.0-LIVE`,
      );
    }
  } catch {
    status = hangarStatusAt(
      Date.now(),
      FALLBACK_ANCHOR,
      `${HANGAR_STATUS_PAGE} last published anchor, live script unread`,
    );
  }

  return Response.json({
    status,
    ships: HANGAR_SHIPS,
    boards: HANGAR_BOARDS,
    contested: contestedZones(),
    oddsNote:
      "Roberts Space Industries has not published the reward odds. Current Alpha 5.0 community lists agree that the chance differs by ship: Guardian MX and Meteor are 18.18% each, and the other seven ships are 9.09% each. Odds for the military or stealth build are not confirmed.",
    guides: [
      { label: "Executive hangars guide", href: HANGAR_GUIDE },
      { label: "Contested zones guide", href: CONTESTED_GUIDE },
    ],
  });
}
