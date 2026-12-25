import { balancePower, halfPower, maxPower, pipCount, setShare, type PowerSystem } from '../../../shared/power'
import type { CopilotState } from '../../../shared/types'

export function PowerModule({ state }: { state: CopilotState }) {
  const power = state.power
  if (!power) return <p className="empty">Power telemetry appears while you are in a ship seat.</p>
  const allocation = power.allocation

  const apply = (next: { weapons: number; shields: number; engines: number }) => {
    void window.graves.setPower(next)
  }

  return (
    <div className="power-board">
      <div className="rocker-bank">
        <Rocker label="SHIP POWER" on={power.powerplants} onClick={() => void window.graves.trigger('v_power_toggle')} />
        <Rocker label="FLIGHT READY" on={Boolean(power.powerplants && power.engines)} onClick={() => void window.graves.trigger('v_power_toggle')} />
        <Rocker label="ENGINES" on={power.engines} onClick={() => void window.graves.trigger('v_power_toggle_thrusters')} />
        <Rocker label="SHIELDS" on={power.shields} onClick={() => void window.graves.trigger('v_power_toggle_shields')} />
        <Rocker label="WEAPONS" on={power.weapons} onClick={() => void window.graves.trigger('v_power_toggle_weapons')} />
      </div>
      {(['weapons', 'shields', 'engines'] as PowerSystem[]).map((system) => (
        <div key={system} className="pip-row">
          <label>{system.toUpperCase()}</label>
          <div className="pips">
            {Array.from({ length: 10 }, (_, index) => (
              <button
                key={index}
                className={index < pipCount(allocation[system]) ? 'lit' : ''}
                onClick={() => apply(setShare(allocation, system, (index + 1) * 10))}
              />
            ))}
          </div>
          <b>{allocation[system]}%</b>
        </div>
      ))}
      <div className="preset-row">
        <button onClick={() => apply(maxPower('weapons'))}>MAX WPN</button>
        <button onClick={() => apply(maxPower('shields'))}>MAX SHLD</button>
        <button onClick={() => apply(maxPower('engines'))}>MAX ENG</button>
        <button onClick={() => apply(halfPower('shields'))}>50% SHLD</button>
        <button onClick={() => apply(balancePower())}>BALANCE</button>
      </div>
      {!power.allocationLive && (
        <p className="help">Star Citizen 5.0 telemetry reports power on/off, not pip percentages. Allocation stays local unless the game lists a matching power action.</p>
      )}
    </div>
  )
}

function Rocker({ label, on, onClick }: { label: string; on: boolean | null; onClick: () => void }) {
  return (
    <button className={`rocker ${on ? 'on' : 'off'}`} onClick={onClick}>
      <i />
      <span>{label}</span>
      <b>{on ? 'ON' : 'OFF'}</b>
    </button>
  )
}
