import { clock } from '../../../features/calendar/calendarDates'
import css from './sky.module.css'

export function AstralSky({ minutes, name = 'Khánh' }: { minutes: number; name?: string }) {
  const period = minutes < 360 ? 'đêm' : minutes < 720 ? 'sáng' : minutes < 1080 ? 'chiều' : 'tối'
  const x = 16 + (223 * minutes) / 1440
  return (
    <header className={css.sky} data-period={period}>
      <svg aria-hidden viewBox="0 0 256 152" preserveAspectRatio="none">
        <defs>
          <radialGradient id="halo">
            <stop stopColor="var(--bg-calendar)" offset="0" />
            <stop stopColor="var(--sky-glow)" offset="1" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="mist" x2="0" y2="1">
            <stop stopColor="var(--bg-calendar)" stopOpacity=".55" />
            <stop offset="1" stopColor="var(--bg-sidebar)" />
          </linearGradient>
        </defs>
        <ellipse cx="196" cy="46" rx="90" ry="62" fill="url(#halo)" />
        <g fill="none" stroke="var(--color-orbit)" opacity=".2" strokeWidth=".6">
          <circle cx="196" cy="46" r="46" />
          <circle cx="196" cy="46" r="28" strokeDasharray="2 4" />
        </g>
        <circle cx="195" cy="46" r="15" fill="white" opacity=".9" />
        {period !== 'sáng' && <circle cx="200" cy="43" r="12" fill="var(--sky)" opacity=".9" />}
        <path d="M0 100 Q30 89 65 99 T130 100 T198 96 T256 96V152H0Z" fill="url(#mist)" />
        <path d="M0 116 Q35 107 72 116 T152 117 T256 116V152H0Z" fill="url(#mist)" />
        <g fill="var(--color-orbit)" opacity=".68" textAnchor="middle">
          <text x="44" y="58">
            ✦
          </text>
          <text x="138" y="36" fontSize="8">
            ✦
          </text>
          <text x="226" y="75" fontSize="7">
            ✦
          </text>
        </g>
        <path
          d="M16 112 Q128 66 239 112"
          fill="none"
          stroke="var(--color-orbit)"
          opacity=".56"
          strokeDasharray="3 3"
        />
        <path
          d="M16 112 Q128 66 239 112"
          pathLength={1440}
          strokeDasharray={minutes + ' 1440'}
          fill="none"
          stroke="var(--color-orbit)"
        />
        <circle
          cx={x}
          cy={89 + 23 * ((x - 128) / 112) ** 2}
          r="4"
          fill="var(--color-orbit)"
          opacity=".24"
        />
        <circle cx={x} cy={89 + 23 * ((x - 128) / 112) ** 2} r="2" fill="var(--color-orbit)" />
      </svg>
      <div className={css.brand}>
        <span>✦</span>Astral
      </div>
      <p>
        <time>{clock(minutes)}</time> · Buổi {period}
      </p>
      <strong>
        Chào buổi {period}, {name}
      </strong>
    </header>
  )
}
