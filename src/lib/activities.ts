// What happens when the player chooses an activity in a zone.
import { useStore } from '../store'
import { doAction, player, walkTo } from './player'
import { zoneById, type ActionId, type ZoneId } from './zones'
import { npcPositions, npcTalk, type NpcId } from './npcs'
import { ringBell } from './audio'
import { duckMusic } from './music'
import { sendEvent } from '../net/connection'
import { MAIN_BUDDHA, PROSTRATION_BELLS, PROSTRATION_END, yawTowards } from './prostration'

/** Walk to the zone's standing spot (if any), then run `then`. */
function goToSpot(zone: ZoneId, then: () => void) {
  const spot = zoneById(zone).spot
  if (!spot) return then()
  // face the spot's direction (an action started by `then` stops the turn: it is turned again afterwards)
  const arrive = () => {
    then()
    if (!player.target && player.arriveYaw === null) player.arriveYaw = spot.yaw
  }
  const close = Math.hypot(player.pos.x - spot.x, player.pos.z - spot.z) < 0.12
  if (close) arrive()
  else walkTo(spot.x, spot.z, { yaw: spot.yaw, onArrive: arrive })
}

/**
 * Three prostrations before the Buddha (src/lib/prostration.ts): facing the main statue exactly, kneel on the
 * cushion and touch the forehead to it three times, the small bell struck before each.
 */
function bowThreeTimes() {
  doAction('bow', PROSTRATION_END)
  // turn to the statue from wherever the visitor stands (smoothly, in Player.tsx; doAction stops any turn)
  player.arriveYaw = yawTowards(player.pos.x, player.pos.z, MAIN_BUDDHA.x, MAIN_BUDDHA.z)
  const start = player.actionStart
  sendEvent('bow', { p: 1 })
  duckMusic(0.3, PROSTRATION_END)
  // the bell rings only while this prostration goes on (not after the visitor walked off)
  for (const at of PROSTRATION_BELLS)
    setTimeout(() => {
      if (player.action === 'bow' && player.actionStart === start) ringBell(0.4)
    }, at * 1000)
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
