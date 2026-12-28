import type { CSSProperties } from 'react';
import type { Graduation } from '../game/graduation';
import { useI18n } from '../i18n/react';

export function commencementDate(g: Graduation, locale: string): string {
  const [y, m, d] = g.date;
  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(y, m - 1, d));
}

function Seal({ g }: { g: Graduation }) {
  const { tr } = useI18n();
  const inst = g.institution;
  const ring = `${tr(inst.name)} · ${inst.founded} ·`;
  return (
    <svg className="diploma-seal" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <path id="seal-ring" d="M60,60 m-41,0 a41,41 0 1,1 82,0 a41,41 0 1,1 -82,0" />
      </defs>
      <polygon
        points={Array.from({ length: 48 }, (_, i) => {
          const r = i % 2 ? 54 : 59;
          const a = (i / 48) * Math.PI * 2;
          return `${60 + r * Math.cos(a)},${60 + r * Math.sin(a)}`;
        }).join(' ')}
        fill="var(--seal)"
      />
      <circle cx="60" cy="60" r="50" fill="none" stroke="#f6e7b8" strokeWidth="1.2" />
      <circle cx="60" cy="60" r="33" fill="none" stroke="#f6e7b8" strokeWidth="1.2" />
      <text fill="#fbf1d0" fontSize="9" letterSpacing="1">
        <textPath href="#seal-ring" textLength="250" lengthAdjust="spacing">{ring}</textPath>
      </text>
      <path d="M44 70 L60 40 L76 70 Z" fill="none" stroke="#fbf1d0" strokeWidth="2" />
      <path d="M40 74 H80 M46 79 H74" stroke="#fbf1d0" strokeWidth="2" />
      <circle cx="60" cy="60" r="4" fill="#fbf1d0" />
    </svg>
  );
}

/** A formal diploma drawn from the finished life's own data. */
export function Diploma({ g }: { g: Graduation }) {
  const { tr, ui, num, locale } = useI18n();
  const inst = g.institution;
  const style = { '--ink-u': inst.diploma.color, '--seal': inst.diploma.accent } as CSSProperties;
  const long = g.name.length > 22;
  return (
    <div className="diploma" style={style} role="document" aria-label={ui('diploma.label', { name: g.name })}>
      <div className="diploma-frame">
        <p className="diploma-uni">{tr(inst.name)}</p>
        <p className="diploma-place">{tr(inst.town)} · {ui('diploma.founded', { year: String(inst.founded) })}</p>
        <p className="diploma-line">{ui('diploma.preamble')}</p>
        <p className={`diploma-name${long ? ' long' : ''}`}>{g.name}</p>
        <p className="diploma-line">{ui('diploma.confers')}</p>
        <p className="diploma-degree">{tr(g.degree)}</p>
        <p className="diploma-major">{ui('diploma.major', { major: tr(g.major) })}</p>
        {g.honors && <p className="diploma-honors">{tr(g.honors.name)}</p>}
        <p className="diploma-line small">{ui('diploma.rights')}</p>
        <p className="diploma-date">
          {ui('diploma.given', { town: tr(inst.town), date: commencementDate(g, locale) })}
          {g.gpa !== null && <> · {ui('diploma.gpa', { gpa: num(g.gpa, 2) })}</>}
        </p>
        <div className="diploma-foot">
          <div className="diploma-sign">
            <span className="signature">{inst.diploma.president}</span>
            <span>{ui('diploma.president')}</span>
          </div>
          <Seal g={g} />
          <div className="diploma-sign">
            <span className="signature alt">{inst.diploma.registrar}</span>
            <span>{ui('diploma.registrar')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
