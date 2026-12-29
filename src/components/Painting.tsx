import { useEffect, useState } from 'react';
import { assetUrl } from '../assetUrl';
import { LOCATION_NAMES } from '../game/locations';
import { pickBackdrop, type Backdrop, type BackdropContext } from '../game/scenes';
import type { LocationId, Season, Weather } from '../game/types';

/** Remembers recent paintings so the next scene can differ without ping-ponging. */
const shown = { key: '', current: '', recent: [] as string[] };

function artSrc(path: string): string {
  if (/^(data:|blob:|https?:)/.test(path)) return path;
  return assetUrl(path);
}

function choose(c: BackdropContext): Backdrop {
  const key = `${c.location}:${c.seed}:${c.event ?? ''}:${c.moment ?? ''}`;
  if (shown.key !== key) {
    if (shown.current) shown.recent = [...shown.recent, shown.current].slice(-4);
    shown.key = key;
  }
  const b = pickBackdrop(c, shown.recent);
  shown.current = b.id;
  return b;
}

function Rain() {
  const drops = [];
  for (let i = 0; i < 48; i += 1) {
    drops.push(
      <line
        key={i}
        x1={16 + (i * 37) % 1280}
        y1={20 + (i * 19) % 640}
        x2={6 + (i * 37) % 1280}
        y2={48 + (i * 19) % 640}
        stroke="#f7fbff"
        strokeWidth="1.3"
        opacity="0.35"
      />,
    );
  }
  return <g>{drops}</g>;
}

function Snow() {
  const flakes = [];
  for (let i = 0; i < 36; i += 1) {
    flakes.push(
      <circle key={i} cx={(i * 97) % 1280} cy={24 + (i * 53) % 660} r={1.4 + (i % 3)} fill="#fff" opacity="0.75" />,
    );
  }
  return <g>{flakes}</g>;
}

export function Painting({
  location,
  season,
  weather,
  year,
  slogan,
  image,
  scene,
  context,
}: {
  location: LocationId;
  season: Season;
  weather: Weather;
  year: number;
  slogan?: string | null;
  /** Final project: an event-specific painting; falls back to the location painting if it fails to load. */
  image?: string;
  /** A named moment in the background registry. */
  scene?: string;
  context?: BackdropContext;
}) {
  const backdrop = choose(context ?? { location, season, weather, moment: scene, seed: year });
  const place = artSrc(backdrop.src);
  const fallback = artSrc(`/art/places/${location}.jpg`);
  const [failed, setFailed] = useState<string | null>(null);
  const [placeFailed, setPlaceFailed] = useState(false);
  const eventImage = image && failed !== image ? artSrc(image) : null;
  const paintingSrc = eventImage ?? (placeFailed ? fallback : place);
  useEffect(() => setPlaceFailed(false), [backdrop.id]);
  const outdoor = Boolean(backdrop.outdoor) && !eventImage;
  const night = weather === 'night' && !backdrop.night && !eventImage;
  const label = LOCATION_NAMES[location];
  return (
    <div
      className={`painting-wrap${eventImage ? ' event-art' : ` season-${season} weather-${weather}`}${night ? ' dim-night' : ''} year-${year}`}
      role="img"
      aria-label={label}
    >
      <img
        key={paintingSrc}
        className="painting"
        src={paintingSrc}
        alt=""
        onError={() => {
          if (image && failed !== image) setFailed(image);
          else setPlaceFailed(true);
        }}
      />
      {!eventImage && location === 'apartment' && slogan && <p className="slogan-plaque">{slogan}</p>}
      {outdoor && (weather === 'rain' || weather === 'snow' || (season === 'winter' && weather !== 'night')) && (
        <svg className="weather-veil" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {weather === 'rain' && <Rain />}
          {(weather === 'snow' || season === 'winter') && weather !== 'rain' && <Snow />}
        </svg>
      )}
    </div>
  );
}
