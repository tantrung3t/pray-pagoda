// What happens when the player chooses an activity in a zone.
import { useStore } from '../store'
import { doAction, player, walkTo } from './player'
import { zoneById, type ActionId, type ZoneId } from './zones'
import { npcPositions, npcTalk, type NpcId } from './npcs'
import { knockMo, ringBell } from './audio'
import { duckMusic } from './music'
import { sendEvent } from '../net/connection'

/** Walk to the zone's standing spot (if any), then run `then`. */
function goToSpot(zone: ZoneId, then: () => void) {
  const spot = zoneById(zone).spot
  if (!spot) return then()
  const close = Math.hypot(player.pos.x - spot.x, player.pos.z - spot.z) < 0.12
  if (close) {
    player.arriveYaw = spot.yaw
    then()
  } else walkTo(spot.x, spot.z, { yaw: spot.yaw, onArrive: then })
}

/** Three prostrations before the Buddha, with bell and wooden fish. */
function bowThreeTimes() {
  doAction('bow', 9)
  sendEvent('bow', {})
  ringBell(0.5)
  duckMusic(0.3, 9)
  for (let i = 0; i < 3; i++) setTimeout(() => knockMo(true), 1500 + i * 3000)
}

export function runAction(zone: ZoneId, action: ActionId) {
  const st = useStore.getState()
  switch (action) {
    case 'incense':
      return goToSpot(zone, () => st.setPanel('incense'))
    case 'chant':
      return goToSpot(zone, () => {
        doAction('sit', Infinity)
        st.setPanel('sutra')
      })
    case 'bow':
      return goToSpot(zone, bowThreeTimes)
    case 'ring':
      return goToSpot(zone, () => {
        doAction('ring', 1.6)
        st.ringBell()
        sendEvent('bell', {})
      })
    case 'wish':
      return goToSpot(zone, () => st.setPanel('wish'))
    case 'lantern':
      return goToSpot(zone, () => st.setPanel('lantern'))
    case 'sit':
      return goToSpot(zone, () => doAction('sit', Infinity))
    case 'talk': {
      const id = zone as NpcId
      const p = npcPositions[id]
      player.arriveYaw = Math.atan2(p.x - player.pos.x, p.z - player.pos.z)
      npcTalk[id]?.()
      return
    }
  }
}
