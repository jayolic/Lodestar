/** A short pretend session so the overlay can be tried without Star Citizen running. */
export const SAMPLE_PARTY_LOG = `
<2026-12-25T18:00:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "New Member Joined" [4] to queue. New queue size: 1, MissionId: [00000000-0000-0000-0000-000000000000], ObjectiveId: []
<2026-12-25T18:00:00.100Z> NovaRider has joined the party.
<2026-12-25T18:01:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  Carefully Clear Site: " [12] to queue. New queue size: 1, MissionId: [33333333-3333-3333-3333-333333333333], ObjectiveId: []
<2026-12-25T18:02:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "New Member Joined" [5] to queue. New queue size: 1, MissionId: [00000000-0000-0000-0000-000000000000], ObjectiveId: []
<2026-12-25T18:02:00.100Z> 200184422991 has joined the party.
`.trim();

export const SAMPLE_GAME_LOG = `
<2026-12-24T18:04:11.120Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  Carefully Clear Site: " [12] to queue. New queue size: 1, MissionId: [11111111-1111-1111-1111-111111111111], ObjectiveId: []
<2026-12-24T18:06:02.440Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  Additional Resources For Research: " [13] to queue. New queue size: 1, MissionId: [22222222-2222-2222-2222-222222222222], ObjectiveId: []
<2026-12-24T18:22:48.901Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Complete:  Carefully Clear Site: " [18] to queue. New queue size: 1, MissionId: [11111111-1111-1111-1111-111111111111], ObjectiveId: []
<2026-12-24T18:22:49.220Z> [Notice] <SHUDEvent_OnNotification> Added notification "Received Blueprint: Arclight Pistol: " [19] to queue. New queue size: 2, MissionId: [00000000-0000-0000-0000-000000000000], ObjectiveId: []
`.trim();
